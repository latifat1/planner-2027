"use client";

import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { TILE_BG } from "@/lib/goals";
import { formatShortDay, formatTime } from "@/lib/calendar";
import type { CalendarEvent, MonthGoal, MonthReview } from "@/types/database";
import { addMonthGoal, deleteMonthGoal, saveMonthReview, toggleMonthGoal } from "../actions";
import { CloseIcon } from "@/components/icons";

const cardTitle = "font-sans text-xs font-semibold tracking-[0.2em] text-clay-dark uppercase";
const MAX_GOALS = 5;

// ---------------------------------------------------------------------------
// Objectifs du mois
// ---------------------------------------------------------------------------

function MonthGoalRow({ goal }: { goal: MonthGoal }) {
  const [done, setDone] = useOptimistic(goal.is_done);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="flex items-center gap-3 border-b border-line py-2.5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => {
            const next = e.target.checked;
            setError(null);
            startTransition(async () => {
              setDone(next);
              const r = await toggleMonthGoal(goal.id, next);
              if (r.error) setError(r.error);
            });
          }}
          className="size-[18px] shrink-0 cursor-pointer rounded accent-clay"
        />
        <span className={`truncate ${done ? "text-stone line-through" : "text-ink"}`}>{goal.title}</span>
      </label>
      {error && <span role="alert" className="text-xs text-clay-dark">{error}</span>}
      <button
        type="button"
        disabled={pending}
        aria-label={`Supprimer l'objectif : ${goal.title}`}
        onClick={() => startTransition(async () => {
          const r = await deleteMonthGoal(goal.id);
          if (r.error) setError(r.error);
        })}
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-stone hover:bg-sand hover:text-clay-dark disabled:opacity-50"
      >
        <CloseIcon width={14} height={14} />
      </button>
    </li>
  );
}

export function MonthGoalsCard({ month, goals }: { month: string; goals: MonthGoal[] }) {
  const id = useId();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const full = goals.length >= MAX_GOALS;

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col rounded-card border border-line bg-white p-6">
      <h2 id={`${id}-t`} className={cardTitle}>Objectifs du mois</h2>
      <ul className="mt-3 flex flex-col">
        {goals.map((g) => <MonthGoalRow key={g.id} goal={g} />)}
      </ul>
      {!full ? (
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const r = await addMonthGoal(month, title);
              if (r.error) return setError(r.error);
              setTitle("");
            });
          }}
        >
          <label htmlFor={`${id}-new`} className="sr-only">Nouvel objectif du mois</label>
          <input
            id={`${id}-new`}
            value={title}
            maxLength={80}
            disabled={pending}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={goals.length ? "Ajouter un objectif…" : "Mon premier objectif du mois…"}
            className="min-w-0 flex-1 border-b border-line bg-transparent py-2 text-sm text-ink placeholder:text-stone/60 focus:border-clay focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || !title.trim()}
            className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
          >
            Ajouter
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-stone">5 objectifs maximum : concentre-toi sur l&apos;essentiel.</p>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-clay-dark">{error}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Dates importantes
// ---------------------------------------------------------------------------

export function EventsCard({ events, onOpenDay }: { events: CalendarEvent[]; onOpenDay: (iso: string) => void }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col rounded-card border border-line bg-white p-6">
      <h2 id={`${id}-t`} className={cardTitle}>Dates importantes</h2>
      {events.length ? (
        <ul className="mt-3 flex flex-col">
          {events.map((e) => (
            <li key={e.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onOpenDay(e.date)}
                className="flex w-full items-center gap-3 py-2.5 text-left text-sm transition hover:text-clay-dark"
              >
                <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${TILE_BG[e.color]}`} />
                <span className="w-16 shrink-0 text-stone">{formatShortDay(e.date)}</span>
                <span className="min-w-0 truncate text-ink">
                  {formatTime(e.time) && <span className="mr-1 text-stone">{formatTime(e.time)} ·</span>}
                  {e.title}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-stone">
          Aucune date ce mois-ci. Clique sur un jour pour en ajouter une.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Bilan de fin de mois (autosave)
// ---------------------------------------------------------------------------

type SaveState = "idle" | "saving" | "saved" | "error";
const AUTOSAVE_DELAY_MS = 800;

export function ReviewCard({
  month,
  nextMonthName,
  review,
}: {
  month: string;
  nextMonthName: string;
  review: MonthReview | null;
}) {
  const id = useId();
  const [bestWin, setBestWin] = useState(review?.best_win ?? "");
  const [adjustment, setAdjustment] = useState(review?.adjustment ?? "");
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ bestWin, adjustment });
  const dirty = useRef(false);

  async function save() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    setState("saving");
    const r = await saveMonthReview(month, latest.current);
    if (r.error) {
      setError(r.error);
      setState("error");
      dirty.current = true; // retry on next change / blur
    } else {
      setError(null);
      setState("saved");
    }
  }

  function onChange(field: "bestWin" | "adjustment", value: string) {
    if (field === "bestWin") setBestWin(value);
    else setAdjustment(value);
    latest.current = { ...latest.current, [field]: value };
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_DELAY_MS);
  }

  // Save pending changes when leaving the page/month.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      if (dirty.current) void saveMonthReview(month, latest.current);
    }
  }, [month]);

  const status =
    state === "saving" ? "Enregistrement…" : state === "saved" ? "Enregistré ✓" : state === "error" ? error : "";

  const area =
    "w-full resize-none border-b border-ink/15 bg-transparent py-2 text-sm text-ink placeholder:text-stone/60 focus:border-clay focus:outline-none";

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col rounded-card bg-sand p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`${id}-t`} className={cardTitle}>Bilan de fin de mois</h2>
        <span role="status" className={`text-xs ${state === "error" ? "text-clay-dark" : "text-stone"}`}>
          {status}
        </span>
      </div>
      <label htmlFor={`${id}-win`} className="mt-3 text-sm text-stone">Ma plus belle victoire ?</label>
      <textarea
        id={`${id}-win`}
        rows={2}
        maxLength={1000}
        value={bestWin}
        onChange={(e) => onChange("bestWin", e.target.value)}
        onBlur={save}
        className={area}
      />
      <label htmlFor={`${id}-adj`} className="mt-4 text-sm text-stone">
        Ce que j&apos;ajuste en {nextMonthName} ?
      </label>
      <textarea
        id={`${id}-adj`}
        rows={2}
        maxLength={1000}
        value={adjustment}
        onChange={(e) => onChange("adjustment", e.target.value)}
        onBlur={save}
        className={area}
      />
    </section>
  );
}
