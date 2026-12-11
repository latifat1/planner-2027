"use client";

import Link from "next/link";
import { useState } from "react";
import {
  addMonths,
  canGoNext,
  canGoPrev,
  formatLongDay,
  formatShortDay,
  isSameMonth,
  monthName,
  monthParam,
  monthShort,
  monthStart,
  monthWeeks,
  navigableMonths,
  type MonthKey,
} from "@/lib/calendar";
import type { MonthData } from "@/lib/calendar-data";
import { clampWeek, weekOf, weekParam } from "@/lib/week";
import { buttonClasses } from "@/components/ui/Button";
import { GoalProgressProvider } from "@/components/goals/GoalProgress";
import { Sheet } from "@/components/ui/Sheet";
import { dayChips, dayDots } from "./DayChips";
import { DayPanel } from "./DayPanel";
import { EventsCard, MonthGoalsCard, ReviewCard } from "./MonthCards";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MAX_CHIPS = 3;

const href = (m: MonthKey) => `/calendrier?mois=${monthParam(m)}`;

type CalendarViewProps = {
  month: MonthKey;
  current: MonthKey;
  todayIso: string;
  data: MonthData;
};

export function CalendarView({ month, current, todayIso, data }: CalendarViewProps) {
  const [openDay, setOpenDay] = useState<string | null>(null);
  const weeks = monthWeeks(month);
  const is2027 = month.year === 2027;
  const title = is2027 ? monthName(month) : `${monthName(month)} ${month.year}`;
  const next = addMonths(month, 1);

  // "Semaine N": this week in the current month, else the first Monday's week.
  const firstMonday = weeks.flat().find((d) => d?.weekday === 1)!.iso;
  const targetWeek = clampWeek(weekOf(isSameMonth(month, current) ? todayIso : firstMonday));

  const arrow =
    "flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text transition hover:border-accent aria-disabled:pointer-events-none aria-disabled:opacity-30";

  return (
    <GoalProgressProvider initial={data.progress}>
    <main data-wide className="flex flex-col gap-5 pb-8 lg:gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-text-muted uppercase">
            {is2027 ? `Mois ${month.month} / 12` : "Avant-première"}
          </p>
          <h1 className="mt-1 text-4xl font-semibold text-text sm:text-5xl">{title}</h1>
        </div>
        <nav aria-label="Navigation entre les mois" className="flex flex-wrap items-center gap-2">
          <Link
            href={href(addMonths(month, -1))}
            aria-label="Mois précédent"
            aria-disabled={!canGoPrev(month)}
            tabIndex={canGoPrev(month) ? undefined : -1}
            className={arrow}
          >
            ‹
          </Link>
          <Link
            href={href(addMonths(month, 1))}
            aria-label="Mois suivant"
            aria-disabled={!canGoNext(month)}
            tabIndex={canGoNext(month) ? undefined : -1}
            className={arrow}
          >
            ›
          </Link>
          <Link href={href(current)} className={buttonClasses("secondary")}>
            Aujourd&apos;hui
          </Link>
          <Link href={`/semaine?semaine=${weekParam(targetWeek)}`} className={buttonClasses("dark")}>
            Semaine {targetWeek.week} →
          </Link>
        </nav>
      </header>

      {/* Month bar: Déc. 26, then Jan → Déc 2027 */}
      <nav aria-label="Mois" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ol className="flex min-w-max gap-1.5 sm:grid sm:min-w-0 sm:grid-cols-13">
          {navigableMonths().map((m) => {
            const active = isSameMonth(m, month);
            return (
              <li key={monthParam(m)}>
                <Link
                  href={href(m)}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-field px-3 py-2 text-center text-xs font-medium transition sm:px-1 ${
                    active ? "bg-secondary text-on-secondary" : "bg-surface-muted text-text hover:bg-border"
                  } ${isSameMonth(m, current) && !active ? "ring-1 ring-accent ring-inset" : ""}`}
                >
                  {m.year === 2026 ? "Déc. 26" : monthShort(m)}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Desktop/tablet: month grid */}
      <section aria-label={`Calendrier de ${title}`} className="hidden md:block">
        <div className="grid grid-cols-7 gap-2">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-1 pb-1 text-xs font-semibold tracking-[0.15em] text-text-muted uppercase">
              {d}
            </div>
          ))}
          {weeks.flat().map((d, i) => {
            if (!d) return <div key={`blank-${i}`} aria-hidden />;
            const weekend = d.weekday >= 6;
            const today = d.iso === todayIso;
            const chips = dayChips(data.days[d.iso]);
            const shown = chips.slice(0, MAX_CHIPS);
            const more = chips.length - shown.length;
            return (
              <div
                key={d.iso}
                className={`relative flex min-h-[104px] flex-col gap-1 rounded-field border p-2 xl:min-h-[118px] ${
                  weekend ? "border-border bg-surface-muted" : "border-border bg-surface"
                } ${today ? "border-accent ring-1 ring-accent" : ""}`}
              >
                {/* Whole cell opens the day; checkboxes sit above (z-10). */}
                <button
                  type="button"
                  onClick={() => setOpenDay(d.iso)}
                  aria-label={`Ouvrir le ${formatLongDay(d.iso).toLowerCase()}${chips.length ? ` (${chips.length} élément${chips.length > 1 ? "s" : ""})` : ""}`}
                  className="absolute inset-0 rounded-field focus-visible:outline-offset-[-3px]"
                />
                <span
                  className={`pointer-events-none relative w-fit text-sm font-semibold ${
                    today ? "rounded-full bg-accent px-2 text-on-accent" : "text-text"
                  }`}
                >
                  {d.day}
                </span>
                <div className="pointer-events-none relative flex min-w-0 flex-col gap-1 [&_label]:pointer-events-auto">
                  {shown.map((c) => <div key={c.key} className="min-w-0">{c.node}</div>)}
                  {more > 0 && <span className="text-[11px] font-medium text-text-muted">+{more}</span>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-text-muted">
          <span aria-hidden className="h-2.5 w-4 rounded-sm bg-tile-umber" />
          Les images de ton vision board apparaissent sur leurs dates cibles
        </p>
      </section>

      {/* Phone: compact month + agenda */}
      <section aria-label={`Calendrier de ${title}`} className="flex flex-col gap-4 md:hidden">
        <div className="rounded-card border border-border bg-surface p-3">
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {WEEKDAYS.map((d) => (
              <span key={d} className="pb-1 text-[10px] font-semibold text-text-muted uppercase">{d.slice(0, 1)}</span>
            ))}
            {weeks.flat().map((d, i) => {
              if (!d) return <span key={`blank-${i}`} aria-hidden />;
              const today = d.iso === todayIso;
              const dots = dayDots(data.days[d.iso]);
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setOpenDay(d.iso)}
                  aria-label={formatLongDay(d.iso)}
                  className={`flex flex-col items-center gap-0.5 rounded-field py-1 ${d.weekday >= 6 ? "bg-surface-muted/70" : ""}`}
                >
                  <span
                    className={`flex size-7 items-center justify-center rounded-full text-sm ${
                      today ? "bg-accent font-semibold text-on-accent" : "text-text"
                    }`}
                  >
                    {d.day}
                  </span>
                  <span className="flex h-1.5 gap-0.5">
                    {dots.map((c, j) => <span key={j} className={`size-1.5 rounded-full ${c}`} />)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <ol className="flex flex-col gap-2" aria-label="Agenda du mois">
          {Object.keys(data.days).sort().map((iso) => (
            <li key={iso}>
              <button
                type="button"
                onClick={() => setOpenDay(iso)}
                className={`w-full rounded-card border bg-surface p-4 text-left ${iso === todayIso ? "border-accent" : "border-border"}`}
              >
                <span className="text-xs font-semibold tracking-wide text-accent-text uppercase">
                  {formatShortDay(iso)} · {formatLongDay(iso).split(" ")[0]}
                </span>
                <span className="mt-2 flex flex-col gap-1.5">
                  {dayChips(data.days[iso]).map((c) => <span key={c.key} className="block min-w-0">{c.node}</span>)}
                </span>
              </button>
            </li>
          ))}
          {Object.keys(data.days).length === 0 && (
            <li className="rounded-card border border-dashed border-border p-4 text-sm text-text-muted">
              Rien de prévu ce mois-ci. Touche un jour pour ajouter une tâche ou une date.
            </li>
          )}
        </ol>
      </section>

      {/* Monthly cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MonthGoalsCard month={monthStart(month)} goals={data.monthGoals} />
        <EventsCard events={data.events} onOpenDay={setOpenDay} />
        <ReviewCard
          key={monthParam(month)}
          month={monthStart(month)}
          nextMonthName={monthName(next).toLowerCase()}
          review={data.review}
        />
      </div>

      <Sheet
        open={openDay !== null}
        onClose={() => setOpenDay(null)}
        title={openDay ? formatLongDay(openDay) : ""}
      >
        {openDay && <DayPanel key={openDay} iso={openDay} items={data.days[openDay]} goals={data.goals} />}
      </Sheet>
    </main>
    </GoalProgressProvider>
  );
}
