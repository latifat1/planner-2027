import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getViewer } from "@/lib/profile";
import { toIsoDate, zonedToday } from "@/lib/dates";
import { clampMonth, monthEnd, monthStart, parseMonthParam } from "@/lib/calendar";
import { getMonthData } from "@/lib/calendar-data";
import { getDayLabels } from "@/lib/day-labels-data";
import { CalendarView } from "./_components/CalendarView";

export const metadata: Metadata = { title: "Calendrier" };

async function CalendarLoader({ searchParams }: { searchParams: PageProps<"/calendrier">["searchParams"] }) {
  await connection(); // Date + Supabase + searchParams (CLAUDE.md rule)
  const [{ timezone }, params] = await Promise.all([getViewer(), searchParams]);

  const today = zonedToday(timezone);
  const current = clampMonth({ year: today.year, month: today.month });
  // ?mois=2027-01, clamped to Dec 2026 → Dec 2027; invalid/missing → current month.
  const requested = parseMonthParam(Array.isArray(params.mois) ? params.mois[0] : params.mois);
  const month = requested ? clampMonth(requested) : current;

  const [data, labels] = await Promise.all([getMonthData(month), getDayLabels(monthStart(month), monthEnd(month))]);
  return <CalendarView month={month} current={current} todayIso={toIsoDate(today)} data={data} labels={labels} />;
}

function CalendarSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-5">
      <div className="h-16 w-64 animate-pulse rounded-field bg-border" />
      <div className="h-9 animate-pulse rounded-field bg-surface-muted" />
      <div className="hidden grid-cols-7 gap-2 md:grid">
        {Array.from({ length: 35 }, (_, i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-field bg-surface-muted" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-card bg-surface-muted md:hidden" />
    </div>
  );
}

export default function CalendarPage({ searchParams }: PageProps<"/calendrier">) {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <CalendarLoader searchParams={searchParams} />
    </Suspense>
  );
}
