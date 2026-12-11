"use client";

import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { TILE_BG, TILE_COLORS } from "@/lib/goals";
import type { WeekDay } from "@/lib/week";
import type { HabitRow, WeekData } from "@/lib/week-data";
import { addHabit, archiveHabit, renameHabit, savePriority, setHabitDone } from "../actions";
import { CloseIcon } from "@/components/icons";

const cardTitle = "font-sans text-xs font-semibold tracking-[0.2em] uppercase";
const MIGRATION_NOTE = "Disponible après la mise à jour de la base (migration week).";

type SideCardsProps = {
  weekStart: string;
  days: WeekDay[];
  todayIso: string;
  data: WeekData;
  unscheduled: ReactNode;
};

/** Right column (320px on lg, 280px on tablet) or stacked below (phone). */
export function SideCards({ weekStart, days, todayIso, data, unscheduled }: SideCardsProps) {
  return (
    <aside className="mt-4 flex min-w-0 flex-col gap-4 md:mt-0">
      <TopThreeCard weekStart={weekStart} priorities={data.priorities} ready={data.weekTablesReady} />
      <HabitsCard days={days} todayIso={todayIso} habits={data.habits} ready={data.weekTablesReady} />
      <section className="rounded-card bg-surface-muted p-5">{unscheduled}</section>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Top 3 de la semaine
// ---------------------------------------------------------------------------

function TopThreeCard({ weekStart, priorities, ready }: { weekStart: string; priorities: WeekData["priorities"]; ready: boolean }) {
  return (
    <section aria-labelledby="top3" className="rounded-card bg-accent p-5 text-on-accent">
      <h2 id="top3" className={cardTitle}>Top 3 de la semaine</h2>
      {ready ? (
        <ol className="mt-2 flex flex-col">
          {[1, 2, 3].map((position) => (
            <PriorityRow
              key={`${weekStart}-${position}`}
              weekStart={weekStart}
              position={position}
              initial={priorities.find((p) => p.position === position)}
            />
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-sm text-on-accent/80">{MIGRATION_NOTE}</p>
      )}
    </section>
  );
}

function PriorityRow({
  weekStart,
  position,
  initial,
}: {
  weekStart: string;
  position: number;
  initial?: { title: string; is_done: boolean };
}) {
  const id = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [saved, setSaved] = useState(initial?.title ?? "");
  const [done, setDone] = useOptimistic(initial?.is_done ?? false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function saveTitle() {
    if (title.trim() === saved.trim()) return;
    startTransition(async () => {
      const r = await savePriority(weekStart, position, { title });
      if (r.error) setError(r.error);
      else {
        setSaved(title);
        setError(null);
      }
    });
  }

  return (
    <li className="flex items-center gap-2 border-b border-on-accent/30 py-2">
      <span className="w-5 font-display text-lg">{position}.</span>
      <label htmlFor={id} className="sr-only">Priorité {position}</label>
      <input
        id={id}
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        placeholder="Ma priorité…"
        className={`min-w-0 flex-1 bg-transparent text-sm text-on-accent placeholder:text-on-accent/50 focus:outline-none ${done ? "line-through opacity-70" : ""}`}
      />
      <input
        type="checkbox"
        checked={done}
        disabled={!title.trim()}
        aria-label={`Priorité ${position} faite`}
        onChange={(e) => {
          const next = e.target.checked;
          startTransition(async () => {
            setDone(next);
            const r = await savePriority(weekStart, position, { title, isDone: next });
            if (r.error) setError(r.error);
          });
        }}
        className="size-4 shrink-0 cursor-pointer accent-on-accent disabled:opacity-40"
      />
      {error && <span role="alert" className="text-xs text-on-accent">{error}</span>}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Habitudes
// ---------------------------------------------------------------------------

function HabitsCard({ days, todayIso, habits, ready }: { days: WeekDay[]; todayIso: string; habits: HabitRow[]; ready: boolean }) {
  const id = useId();
  const [adding, setAdding] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const full = habits.length >= 6;

  return (
    <section aria-labelledby={`${id}-t`} className="rounded-card border border-border bg-surface p-5">
      <h2 id={`${id}-t`} className={`${cardTitle} text-success`}>Habitudes</h2>
      {!ready ? (
        <p className="mt-2 text-sm text-text-muted">{MIGRATION_NOTE}</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
            <span />
            <span className="flex gap-1" aria-hidden>
              {days.map((d) => (
                <span key={d.iso} className={`w-5 text-center text-[10px] font-semibold ${d.iso === todayIso ? "text-accent-text" : "text-text-muted"}`}>
                  {d.short.slice(0, 1)}
                </span>
              ))}
            </span>
            {habits.map((h) => (
              <HabitRowView key={h.id} habit={h} days={days} onError={setError} />
            ))}
          </div>
          {habits.length === 0 && <p className="mt-2 text-sm text-text-muted">Ajoute une habitude à suivre chaque jour.</p>}
          {full ? (
            <p className="mt-3 text-xs text-text-muted">6 habitudes actives maximum.</p>
          ) : (
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const color = TILE_COLORS.filter((c) => c !== "clay")[habits.length % 7];
                  const r = await addHabit(adding, color);
                  if (r.error) return setError(r.error);
                  setAdding("");
                  setError(null);
                });
              }}
            >
              <label htmlFor={`${id}-new`} className="sr-only">Nouvelle habitude</label>
              <input
                id={`${id}-new`}
                value={adding}
                maxLength={40}
                disabled={pending}
                onChange={(e) => setAdding(e.target.value)}
                placeholder="+ Nouvelle habitude"
                className="min-w-0 flex-1 border-b border-border bg-transparent py-1.5 text-sm placeholder:text-text-muted/60 focus:border-accent focus:outline-none"
              />
            </form>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-accent-text">{error}</p>}
        </>
      )}
    </section>
  );
}

function HabitRowView({ habit, days, onError }: { habit: HabitRow; days: WeekDay[]; onError: (m: string) => void }) {
  const [doneDates, setDoneDates] = useOptimistic(habit.doneDates);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(habit.title);
  const [, startTransition] = useTransition();

  function toggle(iso: string) {
    const done = !doneDates.includes(iso);
    startTransition(async () => {
      setDoneDates(done ? [...doneDates, iso] : doneDates.filter((d) => d !== iso));
      const r = await setHabitDone(habit.id, iso, done);
      if (r.error) onError(r.error);
    });
  }

  return (
    <>
      <div className="flex min-w-0 items-center gap-1">
        {renaming ? (
          <input
            autoFocus
            value={title}
            maxLength={40}
            aria-label="Renommer l'habitude"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setTitle(habit.title);
                setRenaming(false);
              }
              if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
            }}
            onBlur={() => {
              setRenaming(false);
              if (title.trim() && title.trim() !== habit.title) {
                startTransition(async () => {
                  const r = await renameHabit(habit.id, title);
                  if (r.error) {
                    setTitle(habit.title);
                    onError(r.error);
                  }
                });
              } else setTitle(habit.title);
            }}
            className="min-w-0 flex-1 border-b border-accent bg-transparent text-sm focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setRenaming(true)}
            title="Cliquer pour renommer"
            className="min-w-0 truncate text-left text-sm text-text hover:text-accent-text"
          >
            {title}
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            startTransition(async () => {
              const r = await archiveHabit(habit.id);
              if (r.error) onError(r.error);
            })
          }
          aria-label={`Archiver l'habitude : ${habit.title}`}
          title="Archiver (l'historique est conservé)"
          className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full text-text-muted/60 hover:bg-surface-muted hover:text-accent-text"
        >
          <CloseIcon width={12} height={12} />
        </button>
      </div>
      <div className="flex gap-1">
        {days.map((d) => {
          const done = doneDates.includes(d.iso);
          return (
            <button
              key={d.iso}
              type="button"
              aria-pressed={done}
              aria-label={`${habit.title}, ${d.long} ${d.day}`}
              onClick={() => toggle(d.iso)}
              className={`size-5 rounded-full border transition ${done ? `${TILE_BG[habit.color]} border-transparent` : "border-text/30 hover:border-text"}`}
            />
          );
        })}
      </div>
    </>
  );
}
