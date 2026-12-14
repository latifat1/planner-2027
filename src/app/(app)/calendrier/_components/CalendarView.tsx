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
import type { DayLabelsData } from "@/lib/day-labels-data";
import { LABEL_SOLID, LABEL_TINT } from "@/lib/day-labels";
import { DayLabelsProvider, LabelLegend, LabelTag, useDayLabels, useDayMenuTrigger } from "@/components/day-labels/DayLabels";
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
  labels: DayLabelsData;
};

export function CalendarView({ labels, ...props }: CalendarViewProps) {
  return (
    <DayLabelsProvider data={labels}>
      <CalendarBody {...props} />
    </DayLabelsProvider>
  );
}

function CalendarBody({ month, current, todayIso, data }: Omit<CalendarViewProps, "labels">) {
  const { labelOf, dimmed, marks } = useDayLabels();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const weeks = monthWeeks(month);
  const is2027 = month.year === 2027;
  const title = is2027 ? monthName(month) : `${monthName(month)} ${month.year}`;
  const next = addMonths(month, 1);

  // "Semaine N": this week in the current month, else the first Monday's week.
  const firstMonday = weeks.flat().find((d) => d?.weekday === 1)!.iso;
  const targetWeek = clampWeek(weekOf(isSameMonth(month, current) ? todayIso : firstMonday));

  // Agenda: days with content or a label.
  const agendaDays = [...new Set([...Object.keys(data.days), ...Object.keys(marks)])]
    .filter((iso) => iso.startsWith(monthParam(month)))
    .sort();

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
      <LabelLegend />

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
            const label = labelOf(d.iso);
            return (
              <div
                key={d.iso}
                className={`relative flex min-h-[104px] flex-col gap-1 overflow-hidden rounded-field border p-2 transition-opacity xl:min-h-[118px] ${
                  weekend && !label ? "border-border bg-surface-muted" : "border-border bg-surface"
                } ${today ? "border-accent ring-1 ring-accent" : ""} ${dimmed(d.iso) ? "opacity-35" : ""}`}
              >
                {label && (
                  <>
                    <span aria-hidden className={`pointer-events-none absolute inset-0 ${LABEL_TINT[label.color]}`} />
                    <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-1 ${LABEL_SOLID[label.color]}`} />
                  </>
                )}
                {/* Whole cell opens the day; checkboxes sit above (z-10). */}
                <DayButton
                  iso={d.iso}
                  onOpen={() => setOpenDay(d.iso)}
                  aria-label={`Ouvrir le ${formatLongDay(d.iso).toLowerCase()}${label ? `, étiquette ${label.name}` : ""}${chips.length ? ` (${chips.length} élément${chips.length > 1 ? "s" : ""})` : ""}`}
                  className="absolute inset-0 rounded-field focus-visible:outline-offset-[-3px]"
                />
                <span className="pointer-events-none relative flex min-w-0 items-center gap-1.5">
                  <span
                    className={`w-fit shrink-0 text-sm font-semibold ${
                      today ? "rounded-full bg-accent px-2 text-on-accent" : "text-text"
                    }`}
                  >
                    {d.day}
                  </span>
                  {label && <LabelTag label={label} />}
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
              const label = labelOf(d.iso);
              return (
                <DayButton
                  key={d.iso}
                  iso={d.iso}
                  onOpen={() => setOpenDay(d.iso)}
                  aria-label={`${formatLongDay(d.iso)}${label ? `, étiquette ${label.name}` : ""}`}
                  className={`relative flex touch-manipulation flex-col items-center gap-0.5 overflow-hidden rounded-field py-1 transition-opacity select-none [-webkit-touch-callout:none] ${
                    label ? LABEL_TINT[label.color] : d.weekday >= 6 ? "bg-surface-muted/70" : ""
                  } ${dimmed(d.iso) ? "opacity-35" : ""}`}
                >
                  {label && <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${LABEL_SOLID[label.color]}`} />}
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
                </DayButton>
              );
            })}
          </div>
        </div>

        <ol className="flex flex-col gap-2" aria-label="Agenda du mois">
          {agendaDays.map((iso) => {
            const label = labelOf(iso);
            return (
              <li key={iso} className={`transition-opacity ${dimmed(iso) ? "opacity-35" : ""}`}>
                <DayButton
                  iso={iso}
                  onOpen={() => setOpenDay(iso)}
                  className={`relative w-full touch-manipulation overflow-hidden rounded-card border bg-surface p-4 text-left select-none [-webkit-touch-callout:none] ${iso === todayIso ? "border-accent" : "border-border"}`}
                >
                  {label && <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${LABEL_SOLID[label.color]}`} />}
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold tracking-wide text-accent-text uppercase">
                      {formatShortDay(iso)} · {formatLongDay(iso).split(" ")[0]}
                    </span>
                    {label && <LabelTag label={label} className="text-xs" />}
                  </span>
                  {data.days[iso] && (
                    <span className="mt-2 flex flex-col gap-1.5">
                      {dayChips(data.days[iso]).map((c) => <span key={c.key} className="block min-w-0">{c.node}</span>)}
                    </span>
                  )}
                </DayButton>
              </li>
            );
          })}
          {agendaDays.length === 0 && (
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

/** Day button: click opens the day; right click / long press / Shift+F10 opens the label menu. */
function DayButton({
  iso,
  onOpen,
  children,
  ...props
}: { iso: string; onOpen: () => void; children?: React.ReactNode } & Omit<React.ComponentProps<"button">, "onClick" | "type">) {
  const trigger = useDayMenuTrigger(iso);
  return (
    <button type="button" {...props} {...trigger} onClick={onOpen}>
      {children}
    </button>
  );
}
