import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getViewer } from "@/lib/profile";
import { toIsoDate, zonedToday } from "@/lib/dates";
import {
  addWeeks,
  canGoNextWeek,
  canGoPrevWeek,
  clampWeek,
  parseWeekParam,
  weekDays,
  weekMonthName,
  weekMonthParam,
  weekOf,
  weekParam,
  weekStart,
  weekTitle,
  weeksInYear,
  type WeekKey,
} from "@/lib/week";
import { getWeekData } from "@/lib/week-data";
import { buttonClasses } from "@/components/ui/Button";
import { WeekBoard } from "./_components/WeekBoard";
import { PlanButton } from "./_components/PlanButton";

export const metadata: Metadata = { title: "Ma semaine" };

const href = (k: WeekKey) => `/semaine?semaine=${weekParam(k)}`;

async function WeekLoader({ searchParams }: { searchParams: PageProps<"/semaine">["searchParams"] }) {
  await connection(); // Date + Supabase + searchParams (CLAUDE.md rule)
  const [{ timezone }, params] = await Promise.all([getViewer(), searchParams]);

  const todayIso = toIsoDate(zonedToday(timezone));
  const current = clampWeek(weekOf(todayIso));
  // ?semaine=2027-W01, clamped to 2026-W49 → 2027-W52; invalid/missing → current week.
  const requested = parseWeekParam(Array.isArray(params.semaine) ? params.semaine[0] : params.semaine);
  const week = requested ? clampWeek(requested) : current;

  const data = await getWeekData(week);
  const arrow =
    "flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text transition hover:border-accent aria-disabled:pointer-events-none aria-disabled:opacity-30";

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-text-muted uppercase">
            {week.year === 2027 ? `Semaine ${week.week} / ${weeksInYear(2027)}` : `Semaine ${week.week} · ${week.year}`}
          </p>
          <h1 className="mt-1 text-4xl font-semibold text-text sm:text-5xl">{weekTitle(week)}</h1>
        </div>
        <nav aria-label="Navigation entre les semaines" className="flex flex-wrap items-center gap-2">
          <Link href={`/calendrier?mois=${weekMonthParam(week)}`} className={buttonClasses("secondary")}>
            ← {weekMonthName(week)}
          </Link>
          <Link
            href={href(addWeeks(week, -1))}
            aria-label="Semaine précédente"
            aria-disabled={!canGoPrevWeek(week)}
            tabIndex={canGoPrevWeek(week) ? undefined : -1}
            className={arrow}
          >
            ‹
          </Link>
          <Link
            href={href(addWeeks(week, 1))}
            aria-label="Semaine suivante"
            aria-disabled={!canGoNextWeek(week)}
            tabIndex={canGoNextWeek(week) ? undefined : -1}
            className={arrow}
          >
            ›
          </Link>
          <PlanButton days={weekDays(week)} todayIso={todayIso} goals={data.goals} />
          <Link href={href(current)} className={buttonClasses("dark")}>
            Cette semaine
          </Link>
        </nav>
      </header>

      <WeekBoard days={weekDays(week)} todayIso={todayIso} weekStart={weekStart(week)} data={data} />
    </>
  );
}

function WeekSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-5">
      <div className="h-16 w-72 animate-pulse rounded-field bg-border" />
      <div className="hidden gap-2 lg:grid lg:grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-[420px] animate-pulse rounded-card bg-surface-muted" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-card bg-surface-muted lg:hidden" />
    </div>
  );
}

export default function WeekPage({ searchParams }: PageProps<"/semaine">) {
  return (
    // data-wide: the (app) layout drops its 1280px max width (lg+).
    <main data-wide className="flex flex-col gap-5 pb-8 lg:gap-6">
      <Suspense fallback={<WeekSkeleton />}>
        <WeekLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
