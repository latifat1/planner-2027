import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/profile";
import { getGoalProgress, percentOf } from "@/lib/goal-progress";
import { getActiveReminderCount } from "@/lib/reminders";
import { currentMonthName, plural, toIsoDate, zonedToday } from "@/lib/dates";

// ---------------------------------------------------------------------------
// Stats (each one streams independently; counts default to 0)
// ---------------------------------------------------------------------------

async function GoalsStat() {
  await connection();
  const { supabase, userId } = await getViewer();
  const [{ data }, progress] = await Promise.all([
    supabase.from("goals").select("id").eq("user_id", userId),
    getGoalProgress(),
  ]);
  const goals = data ?? [];
  if (goals.length === 0) return <>{plural(0, "objectif", "objectifs")}</>;
  // Automatic progress (linked tasks), averaged over the goals.
  const avg = Math.round(
    goals.reduce((sum, g) => sum + percentOf(progress[g.id] ?? { total: 0, done: 0 }), 0) / goals.length,
  );
  return (
    <>
      {plural(goals.length, "objectif", "objectifs")} · {avg} %{" "}
      {avg <= 1 ? "atteint" : "atteints"}
    </>
  );
}

async function MonthStat() {
  await connection();
  const { supabase, userId, timezone } = await getViewer();
  const today = zonedToday(timezone);
  const from = toIsoDate({ ...today, day: 1 });
  const lastDay = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
  const to = toIsoDate({ ...today, day: lastDay });
  const { count, error } = await supabase
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("date", from)
    .lte("date", to);
  const month = currentMonthName(timezone);
  // Before the calendar migration (no events table): keep a neutral label.
  if (error) return <>{month} en cours</>;
  return <>{month} · {plural(count ?? 0, "date importante", "dates importantes")}</>;
}

async function TodayTasksStat() {
  await connection();
  const { supabase, userId, timezone } = await getViewer();
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_done", false)
    .eq("due_date", toIsoDate(zonedToday(timezone)));
  return <>{plural(count ?? 0, "tâche", "tâches")} aujourd&apos;hui</>;
}

async function ActiveRemindersStat() {
  await connection();
  const n = await getActiveReminderCount();
  return <>{plural(n, "rappel actif", "rappels actifs")}</>;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

type CardTone = "accent" | "surface" | "muted";

const tones: Record<CardTone, { card: string; muted: string }> = {
  accent: { card: "bg-accent text-on-accent border-accent", muted: "text-on-accent/85" },
  surface: { card: "bg-surface text-text border-border", muted: "text-text-muted" },
  muted: { card: "bg-surface-muted text-text border-surface-muted", muted: "text-text-muted" },
};

type NavCardProps = {
  href: string;
  eyebrow: string;
  title: string;
  tone: CardTone;
  stat: ReactNode;
};

function NavCard({ href, eyebrow, title, tone, stat }: NavCardProps) {
  const t = tones[tone];
  return (
    <Link
      href={href}
      className={`group flex min-h-44 flex-col justify-between rounded-card border p-6 transition hover:-translate-y-0.5 hover:shadow-md sm:min-h-56 lg:min-h-44 lg:p-5 xl:min-h-56 xl:p-7 ${t.card}`}
    >
      <p className={`text-sm ${t.muted}`}>{eyebrow}</p>
      <h2 className="my-6 text-3xl font-semibold lg:my-4 lg:text-2xl xl:my-6 xl:text-3xl">{title}</h2>
      <p className={`text-sm ${t.muted}`}>
        <Suspense fallback={<span className="inline-block h-4 w-32 animate-pulse rounded-full bg-current opacity-20" />}>
          {stat}
        </Suspense>
      </p>
    </Link>
  );
}

export function NavCards() {
  return (
    <nav aria-label="Sections du planner" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:gap-5">
      <NavCard href="/vision" tone="accent" eyebrow="Ma boussole" title="Vision board" stat={<GoalsStat />} />
      <NavCard href="/calendrier" tone="surface" eyebrow="12 mois" title="Calendrier" stat={<MonthStat />} />
      <NavCard href="/semaine" tone="surface" eyebrow="52 semaines" title="Ma semaine" stat={<TodayTasksStat />} />
      <NavCard href="/rappels" tone="muted" eyebrow="Notifications · e-mail" title="Rappels" stat={<ActiveRemindersStat />} />
    </nav>
  );
}
