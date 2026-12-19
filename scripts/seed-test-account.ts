/**
 * Seeds the TEST account with sample goals, tasks, reminders and vision items.
 *
 *   npm run seed:test                     → resets everything
 *   npm run seed:test -- --garder-vision  → keeps the vision board AND the goals
 *     (vision items can be linked to goals: deleting goals would unlink them);
 *     only missing demo goals are added.
 *
 * - Credentials: e2e.local.json at the project root ({ "email", "password" }),
 *   git-ignored. Supabase URL/key: .env.local.
 * - Signs in as the test user with the public anon key, so RLS applies:
 *   the script can only ever touch that account's rows.
 * - Idempotent: deletes the test account's goals, tasks, reminders, vision items
 *   and its files in the "vision" bucket, then recreates them.
 * - Demo images are plain gradient PNGs generated here (no dependency).
 * - Requires the vision_items.color migration (20261203000000).
 * - Dates are relative to "today" in the profile timezone (Africa/Abidjan = UTC).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import type { Database, ReminderSchedule } from "../src/types/database";
// .ts extension: this file runs directly with Node (type stripping).
import { mosaicLayout } from "../src/lib/vision-layout.ts";
import { nextRunAt } from "../src/lib/reminder-schedule.ts";

process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY manquantes dans .env.local");

const creds = JSON.parse(readFileSync("e2e.local.json", "utf8")) as {
  email: string;
  password: string;
};

const supabase = createClient<Database>(url, key, { auth: { persistSession: false } });

const { data: auth, error: authError } = await supabase.auth.signInWithPassword(creds);
if (authError || !auth.user) {
  throw new Error(`Connexion du compte de test impossible : ${authError?.message}`);
}
const userId = auth.user.id;
const keepVision = process.argv.includes("--garder-vision");
console.log(`Connecté au compte de test.${keepVision ? " (--garder-vision : vision board et objectifs conservés)" : ""}`);

// --- Date helpers (UTC = Africa/Abidjan) -----------------------------------
const DAY = 86_400_000;
const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(today.getTime() + n * DAY);

// --- Reset ------------------------------------------------------------------
if (!keepVision) {
  const { data: files } = await supabase.storage.from("vision").list(userId, { limit: 1000 });
  if (files?.length) {
    await supabase.storage.from("vision").remove(files.map((f) => `${userId}/${f.name}`));
  }
}
const resetTables = keepVision
  ? (["reminders", "tasks"] as const)
  : (["vision_items", "reminders", "tasks", "goals"] as const);
for (const table of resetTables) {
  const { error } = await supabase.from(table).delete().eq("user_id", userId);
  if (error) throw new Error(`Suppression ${table} : ${error.message}`);
}

// --- Profile ----------------------------------------------------------------
{
  const { error } = await supabase
    .from("profiles")
    .update({
      first_name: "Test",
      word_of_year: "Audace",
      intention: "En 2027, je construis ce que j'ai toujours voulu créer.",
      phone: null,
    })
    .eq("id", userId);
  if (error) throw new Error(`Profil : ${error.message}`);
}

// Test account (fake address): flagged so that the sending job never e-mails it
// (status "skipped", reason "adresse de test"). Needs migration 20261211000000.
{
  const { error } = await supabase.from("profiles").update({ is_test_account: true }).eq("id", userId);
  if (error) console.warn(`Compte de test non marqué (migration reminder_sending non exécutée ?) : ${error.message}`);
}

// --- Goals --------------------------------------------------------------------
// No "progress": it is computed from linked tasks (goal_progress view).
const goalRows = [
  { area: "Travail", title: "Lancer mon planner" },
  { area: "Argent", title: "Épargner 1 mois de salaire" },
  { area: "Sport", title: "Sport 3×/semaine" },
  { area: "Développement perso", title: "Lire 24 livres" },
  { area: "Spiritualité", title: "Prier chaque matin" },
].map((g) => ({ ...g, user_id: userId, target_date: "2027-12-31" }));

// --garder-vision: keep existing goals, add only the missing demo ones.
const { data: existingGoals } = await supabase.from("goals").select("id, title").eq("user_id", userId);
const missingGoals = goalRows.filter((g) => !existingGoals?.some((e) => e.title === g.title));
const { data: insertedGoals, error: goalsError } = missingGoals.length
  ? await supabase.from("goals").insert(missingGoals).select("id, title")
  : { data: [], error: null };
if (goalsError || !insertedGoals) throw new Error(`Objectifs : ${goalsError?.message}`);
const goals = [...(existingGoals ?? []), ...insertedGoals];
const goalId = (title: string) => goals.find((g) => g.title === title)?.id ?? null;

// --- Tasks --------------------------------------------------------------------
const taskRows = [
  { title: "Coder la page profil", category: "work", due_date: isoDate(plusDays(0)), goal_id: goalId("Lancer mon planner") },
  { title: "Publier un post sur ma page", category: "work", due_date: isoDate(plusDays(0)) },
  { title: "Lire 15 pages", category: "personal", due_date: isoDate(plusDays(1)), goal_id: goalId("Lire 24 livres") },
  { title: "Virer 10 % sur l'épargne", category: "personal", due_date: isoDate(plusDays(2)), goal_id: goalId("Épargner 1 mois de salaire") },
  { title: "Préparer la réunion de jeudi", category: "work", due_date: isoDate(plusDays(3)) },
  { title: "Ranger le bureau", category: "personal", due_date: null },
  { title: "Faire le point du mois", category: "work", due_date: isoDate(plusDays(-1)), is_done: true },
  // Past tasks linked to goals, some done → realistic automatic progress:
  //   Lancer mon planner 3/7 · Épargner 2/4 · Sport 3/6 · Lire 24 livres 1/4 · Prier 4/5
  { title: "Maquettes validées", category: "work", due_date: isoDate(plusDays(-20)), goal_id: goalId("Lancer mon planner"), is_done: true },
  { title: "Base de données en ligne", category: "work", due_date: isoDate(plusDays(-12)), goal_id: goalId("Lancer mon planner"), is_done: true },
  { title: "Page d'accueil terminée", category: "work", due_date: isoDate(plusDays(-5)), goal_id: goalId("Lancer mon planner"), is_done: true },
  { title: "Tester sur téléphone", category: "work", due_date: isoDate(plusDays(5)), goal_id: goalId("Lancer mon planner") },
  { title: "Ouvrir un livret d'épargne", category: "personal", due_date: isoDate(plusDays(-15)), goal_id: goalId("Épargner 1 mois de salaire"), is_done: true },
  { title: "Faire mon budget mensuel", category: "personal", due_date: isoDate(plusDays(-8)), goal_id: goalId("Épargner 1 mois de salaire"), is_done: true },
  { title: "Résilier un abonnement inutile", category: "personal", due_date: isoDate(plusDays(4)), goal_id: goalId("Épargner 1 mois de salaire") },
  { title: "Séance de sport (lundi dernier)", category: "personal", due_date: isoDate(plusDays(-7)), goal_id: goalId("Sport 3×/semaine"), is_done: true },
  { title: "Séance de sport (mercredi dernier)", category: "personal", due_date: isoDate(plusDays(-5)), goal_id: goalId("Sport 3×/semaine"), is_done: true },
  { title: "Séance de sport (vendredi dernier)", category: "personal", due_date: isoDate(plusDays(-3)), goal_id: goalId("Sport 3×/semaine"), is_done: true },
  { title: "Séance de sport", category: "personal", due_date: isoDate(plusDays(3)), goal_id: goalId("Sport 3×/semaine") },
  { title: "Finir « Atomic Habits »", category: "personal", due_date: isoDate(plusDays(-10)), goal_id: goalId("Lire 24 livres"), is_done: true },
  { title: "Choisir le prochain livre", category: "personal", due_date: isoDate(plusDays(6)), goal_id: goalId("Lire 24 livres") },
  { title: "Prière du matin (lun.)", category: "personal", due_date: isoDate(plusDays(-4)), goal_id: goalId("Prier chaque matin"), is_done: true },
  { title: "Prière du matin (mar.)", category: "personal", due_date: isoDate(plusDays(-3)), goal_id: goalId("Prier chaque matin"), is_done: true },
  { title: "Prière du matin (mer.)", category: "personal", due_date: isoDate(plusDays(-2)), goal_id: goalId("Prier chaque matin"), is_done: true },
  { title: "Prière du matin (jeu.)", category: "personal", due_date: isoDate(plusDays(-1)), goal_id: goalId("Prier chaque matin"), is_done: true },
  { title: "Prière du matin", category: "personal", due_date: isoDate(plusDays(0)), goal_id: goalId("Prier chaque matin") },
] as const;

{
  const { error } = await supabase
    .from("tasks")
    .insert(
      // Bulk insert: missing keys become NULL (not the column default), so set them all.
      taskRows.map((t) => ({ goal_id: null, is_done: false, ...t, user_id: userId })),
    );
  if (error) throw new Error(`Tâches : ${error.message}`);
}

// --- Reminders ----------------------------------------------------------------
// 5 reminders: 2 insistent, 1 linked to a task, 1 linked to a goal, 1 inactive.
// next_run_at comes from the same function as the app (profile timezone).
type ReminderInsert = Database["public"]["Tables"]["reminders"]["Insert"];
const { data: tz } = await supabase.from("profiles").select("*").eq("id", userId).single();
const timezone = tz?.timezone ?? "Africa/Abidjan";
// Settings + color + monthly schedules need migration 20261208000000_reminders.
const remindersReady = !!tz && "insistent_enabled" in tz;
const { data: meetingTask } = await supabase
  .from("tasks")
  .select("id")
  .eq("user_id", userId)
  .eq("title", "Préparer la réunion de jeudi")
  .maybeSingle();

const reminderBase: (Omit<ReminderInsert, "next_run_at"> & { schedule: ReminderSchedule })[] = [
  {
    title: "Revue de la semaine",
    schedule: { type: "weekly", time: "18:00", days: [7] },
    channels: ["push", "email"],
    color: "clay",
    is_insistent: true,
  },
  {
    title: "Relire mon vision board",
    schedule: { type: "monthly", time: "09:00", day: 1 },
    channels: ["email"],
    color: "umber",
    goal_id: goalId("Lancer mon planner"),
  },
  {
    title: "Bilan de fin de mois",
    schedule: { type: "monthly", time: "20:00", day: "last" },
    channels: ["email"],
    color: "sage",
    is_active: false,
  },
  {
    title: "Séance de sport",
    schedule: { type: "weekly", time: "06:30", days: [1, 3, 5] },
    channels: ["email"],
    color: "ocean",
    is_insistent: true,
    goal_id: goalId("Sport 3×/semaine"),
  },
  {
    title: "Préparer la réunion de jeudi",
    schedule: { type: "once", at: `${isoDate(plusDays(2))}T18:00` },
    channels: ["push", "email"],
    color: "slate",
    task_id: meetingTask?.id ?? null,
  },
];
// Bulk insert: missing keys become NULL (not the column default), so set them all.
const reminderRows = reminderBase
  .filter((r) => remindersReady || r.schedule.type !== "monthly")
  .map(({ color, ...r }) => {
    const row = {
      channels: ["email"] as ReminderInsert["channels"],
      is_insistent: false,
      is_active: true,
      goal_id: null,
      task_id: null,
      ...r,
      user_id: userId,
    };
    return {
      ...row,
      ...(remindersReady ? { color } : {}),
      next_run_at: row.is_active ? nextRunAt(r.schedule, timezone) : null,
    };
  });

{
  const { error } = await supabase.from("reminders").insert(reminderRows);
  if (error) throw new Error(`Rappels : ${error.message}`);
  if (remindersReady) {
    const { error: settingsError } = await supabase
      .from("profiles")
      .update({
        insistent_enabled: true,
        sms_delay_min: 10,
        call_delay_min: 30,
        quiet_start: "22:00",
        quiet_end: "07:00",
        max_calls_per_day: 2,
      })
      .eq("id", userId);
    if (settingsError) throw new Error(`Réglages des rappels : ${settingsError.message}`);
  } else {
    console.log("Rappels mensuels et réglages ignorés (migration reminders non exécutée).");
  }
}

// --- Calendar (events, month goals, review) — needs the calendar migration ------
async function seedCalendar(): Promise<string> {
  const probe = await supabase.from("events").select("id").limit(1);
  if (probe.error) return "calendrier ignoré (migration calendar non exécutée)";

  for (const table of ["events", "month_goals", "month_reviews"] as const) {
    const { error } = await supabase.from(table).delete().eq("user_id", userId);
    if (error) throw new Error(`Suppression ${table} : ${error.message}`);
  }

  // A few extra tasks spread over December 2026 and January 2027.
  type TaskInsert = Database["public"]["Tables"]["tasks"]["Insert"];
  type EventInsert = Database["public"]["Tables"]["events"]["Insert"];
  const extraTasks: TaskInsert[] = [
    { title: "Acheter les cadeaux de Noël", category: "personal", due_date: "2026-12-18" },
    { title: "Bilan de l'année 2026", category: "personal", due_date: "2026-12-30" },
    { title: "Planifier le lancement", category: "work", due_date: "2027-01-04" },
    { title: "Rendez-vous banque", category: "personal", due_date: "2027-01-12" },
    { title: "Écrire mes 12 intentions", category: "personal", due_date: "2027-01-01" },
    { title: "Point mensuel équipe", category: "work", due_date: "2027-01-29" },
  ].map((t) => ({ ...t, category: t.category as TaskInsert["category"], goal_id: null, is_done: false, user_id: userId }));
  {
    const { error } = await supabase.from("tasks").insert(extraTasks);
    if (error) throw new Error(`Tâches du calendrier : ${error.message}`);
  }

  // Bulk insert: missing keys become NULL (not the column default), so set them all.
  const events: EventInsert[] = [
    { title: "Anniversaire de maman", date: "2026-12-14", time: null, color: "clay", note: "Réserver le restaurant" },
    { title: "Dentiste", date: "2026-12-09", time: "09:30", color: "ocean", note: null },
    { title: "Réveillon", date: "2026-12-31", time: "20:00", color: "umber", note: null },
    { title: "Lancement Planner 2027", date: "2027-01-15", time: "10:00", color: "sage", note: "Première version en ligne" },
    { title: "Échéance impôts", date: "2027-01-31", time: null, color: "slate", note: null },
  ].map((e) => ({ ...e, color: e.color as EventInsert["color"], user_id: userId }));
  {
    const { error } = await supabase.from("events").insert(events);
    if (error) throw new Error(`Dates importantes : ${error.message}`);
  }

  const monthGoals = [
    { month: "2026-12-01", title: "Clore l'année sereinement", is_done: false, position: 0 },
    { month: "2026-12-01", title: "Finir la page calendrier", is_done: true, position: 1 },
    { month: "2026-12-01", title: "Lire 2 livres", is_done: false, position: 2 },
    { month: "2027-01-01", title: "Lancer Planner 2027", is_done: false, position: 0 },
    { month: "2027-01-01", title: "3 séances de sport par semaine", is_done: false, position: 1 },
  ].map((g) => ({ ...g, user_id: userId }));
  {
    const { error } = await supabase.from("month_goals").insert(monthGoals);
    if (error) throw new Error(`Objectifs du mois : ${error.message}`);
  }

  {
    const { error } = await supabase.from("month_reviews").insert({
      user_id: userId,
      month: "2026-12-01",
      best_win: "La page d'accueil et le vision board sont en ligne.",
      adjustment: "Me coucher plus tôt pendant les semaines de lancement.",
    });
    if (error) throw new Error(`Bilan : ${error.message}`);
  }

  return `${extraTasks.length} tâches de plus, ${events.length} dates importantes, ${monthGoals.length} objectifs du mois, 1 bilan`;
}

const calendarSummary = await seedCalendar();

// --- Week (unscheduled tasks, Top 3, habits) — needs the week migration -----------
async function seedWeek(): Promise<string> {
  const monday = plusDays(-(((today.getUTCDay() + 6) % 7)));
  const weekDay = (i: number) => isoDate(new Date(monday.getTime() + i * DAY));

  // Tasks spread over the current week + 2 unscheduled ("À planifier").
  type TaskInsert = Database["public"]["Tables"]["tasks"]["Insert"];
  const weekTasks: TaskInsert[] = [
    { title: "Préparer la démo", category: "work", due_date: weekDay(0), goal_id: goalId("Lancer mon planner") },
    { title: "Courir 30 min", category: "personal", due_date: weekDay(1), goal_id: goalId("Sport 3×/semaine") },
    { title: "Revue de code", category: "work", due_date: weekDay(2) },
    { title: "Appeler grand-mère", category: "personal", due_date: weekDay(3) },
    { title: "Écrire le post LinkedIn", category: "work", due_date: weekDay(4) },
    { title: "Marché du samedi", category: "personal", due_date: weekDay(5) },
    { title: "Trier mes photos", category: "personal", due_date: null },
    { title: "Mettre à jour mon CV", category: "work", due_date: null },
  ].map((x) => ({ goal_id: null, is_done: false, ...x, category: x.category as TaskInsert["category"], user_id: userId }));
  {
    const { error } = await supabase.from("tasks").insert(weekTasks);
    if (error) throw new Error(`Tâches de la semaine : ${error.message}`);
  }

  const probe = await supabase.from("habits").select("id").limit(1);
  if (probe.error) return `${weekTasks.length} tâches de semaine (Top 3 et habitudes ignorés : migration week non exécutée)`;

  for (const table of ["habit_logs", "habits", "week_priorities"] as const) {
    const { error } = await supabase.from(table).delete().eq("user_id", userId);
    if (error) throw new Error(`Suppression ${table} : ${error.message}`);
  }

  {
    const { error } = await supabase.from("week_priorities").insert([
      { week_start: weekDay(0), position: 1, title: "Finir la page semaine", is_done: false, user_id: userId },
      { week_start: weekDay(0), position: 2, title: "3 séances de sport", is_done: false, user_id: userId },
      { week_start: weekDay(0), position: 3, title: "Appeler ma mère", is_done: true, user_id: userId },
    ]);
    if (error) throw new Error(`Top 3 : ${error.message}`);
  }

  const { data: habits, error: habitsError } = await supabase
    .from("habits")
    .insert([
      { title: "Sport", color: "ocean", position: 0, is_active: true, user_id: userId },
      { title: "Lecture", color: "sage", position: 1, is_active: true, user_id: userId },
      { title: "Coder 1h", color: "umber", position: 2, is_active: true, user_id: userId },
    ])
    .select("id, title");
  if (habitsError || !habits) throw new Error(`Habitudes : ${habitsError?.message}`);
  const habit = (title: string) => habits.find((h) => h.title === title)!.id;
  const logs = [
    [habit("Sport"), [0, 2]],
    [habit("Lecture"), [0, 1, 2, 3]],
    [habit("Coder 1h"), [1, 3]],
  ] as const;
  {
    const { error } = await supabase.from("habit_logs").insert(
      logs.flatMap(([id, ds]) => ds.map((d) => ({ habit_id: id, date: weekDay(d), user_id: userId }))),
    );
    if (error) throw new Error(`Suivi des habitudes : ${error.message}`);
  }
  return `${weekTasks.length} tâches de semaine, Top 3, 3 habitudes`;
}

const weekSummary = await seedWeek();

// --- Day labels (calendar) — needs the day_labels migration ---------------------------
async function seedDayLabels(): Promise<string> {
  const probe = await supabase.from("day_marks").select("date").limit(1);
  if (probe.error) return "étiquettes ignorées (migration day_labels non exécutée)";

  // Default labels (once per account), then only the marks are reset: renamed or
  // custom labels are kept.
  await supabase.rpc("ensure_default_day_labels");
  const { data: labels } = await supabase.from("day_labels").select("id, name").eq("user_id", userId);
  const labelId = (name: string) => labels?.find((l) => l.name === name)?.id;

  {
    const { error } = await supabase.from("day_marks").delete().eq("user_id", userId);
    if (error) throw new Error(`Suppression day_marks : ${error.message}`);
  }

  const monday = plusDays(-(((today.getUTCDay() + 6) % 7)));
  const weekDay = (i: number) => isoDate(new Date(monday.getTime() + i * DAY));
  const wanted: [string, string][] = [
    // Current week first (visible on /semaine and the home week strip).
    [weekDay(0), "Important"],
    [weekDay(4), "Urgent"],
    [weekDay(6), "Repos"],
    ["2026-12-09", "Rendez-vous"],
    ["2026-12-14", "Perso"],
    ["2026-12-18", "À préparer"],
    ["2026-12-24", "Repos"],
    ["2026-12-31", "Perso"],
    ["2027-01-01", "Repos"],
    ["2027-01-04", "Important"],
    ["2027-01-12", "Rendez-vous"],
    ["2027-01-15", "Urgent"],
    ["2027-01-22", "À préparer"],
    ["2027-01-31", "Important"],
  ];
  const byDate = new Map<string, string>();
  for (const [date, name] of wanted) {
    const id = labelId(name);
    if (id && !byDate.has(date)) byDate.set(date, id);
  }
  const rows = [...byDate].map(([date, label_id]) => ({ date, label_id, user_id: userId }));
  const { error } = await supabase.from("day_marks").insert(rows);
  if (error) throw new Error(`Jours marqués : ${error.message}`);
  return `${rows.length} jours marqués`;
}

const labelsSummary = await seedDayLabels();

// --- Vision board ----------------------------------------------------------------

/** Minimal PNG encoder: vertical gradient between two RGB colors. */
function gradientPng(width: number, height: number, from: number[], to: number[]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const t = y / (height - 1);
    const rgb = from.map((f, i) => Math.round(f + (to[i] - f) * t));
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) raw.set(rgb, row + 1 + x * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function uploadDemoImage(from: number[], to: number[]): Promise<string> {
  const path = `${userId}/${randomUUID()}.png`;
  const { error } = await supabase.storage
    .from("vision")
    .upload(path, gradientPng(800, 600, from, to), { contentType: "image/png" });
  if (error) throw new Error(`Image de démo : ${error.message}`);
  return path;
}

/** Recreates the demo vision board. Returns the number of items. */
async function seedVision(): Promise<number> {
  type VisionInsert = Database["public"]["Tables"]["vision_items"]["Insert"];
  const visionBase: Omit<VisionInsert, "user_id" | "z_index">[] = [
    {
      type: "image",
      content: "Détermination",
      media_url: await uploadDemoImage([58, 68, 72], [31, 42, 46]),
      goal_id: goalId("Lancer mon planner"),
      target_date: "2027-01-15",
    },
    {
      type: "note",
      content: "Travail",
      color: "umber",
      goal_id: goalId("Lancer mon planner"),
    },
    {
      type: "video",
      content: "Inspiration",
      media_url: "https://www.youtube.com/watch?v=jNQXAC9IVRw", // "Me at the zoo"
    },
    {
      type: "note",
      content: "Sport",
      color: "ink",
      goal_id: goalId("Sport 3×/semaine"),
      target_date: "2027-03-01",
    },
    {
      type: "image",
      content: "Argent",
      media_url: await uploadDemoImage([74, 99, 85], [47, 107, 90]),
      goal_id: goalId("Épargner 1 mois de salaire"),
      target_date: "2027-12-01",
    },
    {
      type: "link",
      content: "Mon inspiration",
      media_url: "https://www.wikipedia.org/",
      color: "ocean",
    },
    {
      type: "note",
      content: "En 2027, je construis ce que j'ai toujours voulu créer.",
      color: "clay",
    },
  ];

  // Bulk insert: missing keys become NULL (not the column default), so set them all.
  // Positions: the "Modèle mosaïque" layout, in % of the 16:9 canvas.
  const layout = mosaicLayout(visionBase.length);
  const visionRows: VisionInsert[] = visionBase.map((v, i) => ({
    pos_x: layout[i].x,
    pos_y: layout[i].y,
    width: layout[i].w,
    height: layout[i].h,
    content: null,
    media_url: null,
    color: null,
    goal_id: null,
    target_date: null,
    ...v,
    user_id: userId,
    z_index: i + 1,
  }));

  {
    const { error } = await supabase.from("vision_items").insert(visionRows);
    if (error) throw new Error(`Vision board : ${error.message}`);
  }
  return visionRows.length;
}

const visionCount = keepVision ? 0 : await seedVision();

await supabase.auth.signOut();
console.log(
  `OK : ${goals.length} objectifs, ${taskRows.length} tâches, ${reminderRows.length} rappels, ` +
    (keepVision ? "vision board conservé" : `${visionCount} éléments de vision board`) +
    `, ${calendarSummary}, ${weekSummary}, ${labelsSummary}.`,
);
