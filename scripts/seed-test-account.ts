/**
 * Seeds the TEST account with sample goals, tasks and reminders.
 *
 *   npm run seed:test
 *
 * - Credentials: e2e.local.json at the project root ({ "email", "password" }),
 *   git-ignored. Supabase URL/key: .env.local.
 * - Signs in as the test user with the public anon key, so RLS applies:
 *   the script can only ever touch that account's rows.
 * - Idempotent: deletes the test account's goals, tasks and reminders,
 *   then recreates them. Vision items are left empty (default mosaic).
 * - Dates are relative to "today" in the profile timezone (Africa/Abidjan = UTC).
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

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
console.log("Connecté au compte de test.");

// --- Date helpers (UTC = Africa/Abidjan) -----------------------------------
const DAY = 86_400_000;
const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(today.getTime() + n * DAY);
const at = (d: Date, h: number, m = 0) =>
  new Date(d.getTime() + (h * 60 + m) * 60_000).toISOString();
const nextIsoWeekday = (isoDay: number) => {
  const current = ((today.getUTCDay() + 6) % 7) + 1;
  return plusDays(((isoDay - current + 7) % 7) || 7);
};

// --- Reset ------------------------------------------------------------------
for (const table of ["reminders", "tasks", "goals"] as const) {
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
    })
    .eq("id", userId);
  if (error) throw new Error(`Profil : ${error.message}`);
}

// --- Goals --------------------------------------------------------------------
const goalRows = [
  { area: "Carrière", title: "Lancer mon planner", progress: 18 },
  { area: "Finances", title: "Épargner 1 mois de salaire", progress: 30 },
  { area: "Santé", title: "Sport 3×/semaine", progress: 5 },
  { area: "Lecture", title: "Lire 24 livres", progress: 12 },
  { area: "Spiritualité", title: "Prier chaque matin", progress: 40 },
].map((g) => ({ ...g, user_id: userId, target_date: "2027-12-31" }));

const { data: goals, error: goalsError } = await supabase
  .from("goals")
  .insert(goalRows)
  .select("id, title");
if (goalsError || !goals) throw new Error(`Objectifs : ${goalsError?.message}`);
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
type ReminderInsert = Database["public"]["Tables"]["reminders"]["Insert"];
const reminderBase: ReminderInsert[] = [
  {
    title: "Séance de sport",
    schedule: { type: "weekly", time: "06:30", days: [1, 3, 5] },
    channels: ["push", "sms"],
    is_insistent: true,
    next_run_at: at(plusDays(1), 6, 30),
    goal_id: goalId("Sport 3×/semaine"),
  },
  {
    title: "Revue de la semaine",
    schedule: { type: "weekly", time: "18:00", days: [7] },
    channels: ["push", "whatsapp"],
    is_insistent: true,
    next_run_at: at(nextIsoWeekday(7), 18),
  },
  {
    title: "Relire mon vision board",
    schedule: { type: "once", at: "2027-01-01T09:00" },
    channels: ["email"],
    next_run_at: "2027-01-01T09:00:00Z",
  },
  {
    title: "Ancien rappel désactivé",
    schedule: { type: "daily", time: "07:00" },
    is_active: false,
    next_run_at: null,
  },
];
// Bulk insert: missing keys become NULL (not the column default), so set them all.
const reminderRows = reminderBase.map((r) => ({
  channels: ["push"] as ReminderInsert["channels"],
  is_insistent: false,
  is_active: true,
  goal_id: null,
  task_id: null,
  ...r,
  user_id: userId,
}));

{
  const { error } = await supabase.from("reminders").insert(reminderRows);
  if (error) throw new Error(`Rappels : ${error.message}`);
}

await supabase.auth.signOut();
console.log(
  `OK : ${goalRows.length} objectifs, ${taskRows.length} tâches, ${reminderRows.length} rappels.`,
);
