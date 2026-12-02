import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/profile";
import { currentMonthName, plural, toIsoDate, zonedToday } from "@/lib/dates";

// ---------------------------------------------------------------------------
// Stats (each one streams independently; counts default to 0)
// ---------------------------------------------------------------------------

async function GoalsStat() {
  await connection();
  const { supabase, userId } = await getViewer();
  const { data } = await supabase.from("goals").select("progress").eq("user_id", userId);
  const goals = data ?? [];
  if (goals.length === 0) return <>{plural(0, "objectif", "objectifs")}</>;
  const avg = Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length);
  return (
    <>
      {plural(goals.length, "objectif", "objectifs")} · {avg} %{" "}
      {avg <= 1 ? "atteint" : "atteints"}
    </>
  );
}

async function MonthStat() {
  await connection();
  const { timezone } = await getViewer();
  const { year } = zonedToday(timezone);
  if (year < 2027) return <>Commence en janvier</>;
  if (year > 2027) return <>Ton année en revue</>;
  return <>{currentMonthName(timezone)} en cours</>;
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
  const { supabase, userId } = await getViewer();
  const { count } = await supabase
    .from("reminders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_active", true);
  const n = count ?? 0;
  return <>{plural(n, "rappel actif", "rappels actifs")}</>;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

type CardTone = "clay" | "white" | "sand";

const tones: Record<CardTone, { card: string; muted: string }> = {
  clay: { card: "bg-clay text-white border-clay", muted: "text-white/85" },
  white: { card: "bg-white text-ink border-line", muted: "text-stone" },
  sand: { card: "bg-sand text-ink border-sand", muted: "text-stone" },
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
      <NavCard href="/vision" tone="clay" eyebrow="Ma boussole" title="Vision board" stat={<GoalsStat />} />
      <NavCard href="/calendrier" tone="white" eyebrow="12 mois" title="Calendrier" stat={<MonthStat />} />
      <NavCard href="/semaine" tone="white" eyebrow="52 semaines" title="Ma semaine" stat={<TodayTasksStat />} />
      <NavCard href="/rappels" tone="sand" eyebrow="Notifications · e-mail" title="Rappels" stat={<ActiveRemindersStat />} />
    </nav>
  );
}
