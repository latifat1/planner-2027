/**
 * Seeds the TEST account with sample goals, tasks, reminders and vision items.
 *
 *   npm run seed:test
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
import type { Database } from "../src/types/database";
// .ts extension: this file runs directly with Node (type stripping).
import { mosaicLayout } from "../src/lib/vision-layout.ts";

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
{
  const { data: files } = await supabase.storage.from("vision").list(userId, { limit: 1000 });
  if (files?.length) {
    await supabase.storage.from("vision").remove(files.map((f) => `${userId}/${f.name}`));
  }
}
for (const table of ["vision_items", "reminders", "tasks", "goals"] as const) {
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
  { area: "Travail", title: "Lancer mon planner", progress: 18 },
  { area: "Argent", title: "Épargner 1 mois de salaire", progress: 30 },
  { area: "Sport", title: "Sport 3×/semaine", progress: 5 },
  { area: "Développement perso", title: "Lire 24 livres", progress: 12 },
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
// Positions: the "Modèle mosaïque" layout, in % of the 16:10 canvas.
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

await supabase.auth.signOut();
console.log(
  `OK : ${goalRows.length} objectifs, ${taskRows.length} tâches, ${reminderRows.length} rappels, ` +
    `${visionRows.length} éléments de vision board.`,
);
