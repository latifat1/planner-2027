"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { percentOf, type GoalCount, type GoalProgressMap } from "@/lib/goal-progress-shared";

type Store = {
  get: (goalId: string) => GoalCount;
  /** Optimistic change (e.g. a linked task checked: done +1). */
  bump: (goalId: string, delta: Partial<GoalCount>) => void;
};

const GoalProgressContext = createContext<Store | null>(null);
const EMPTY: GoalCount = { total: 0, done: 0 };

/**
 * Holds goal progress for a page. Initial values come from the server
 * (goal_progress view); task toggles bump them optimistically; when the
 * server re-renders after refresh(), the confirmed values replace them.
 */
export function GoalProgressProvider({ initial, children }: { initial: GoalProgressMap; children: ReactNode }) {
  const [map, setMap] = useState(initial);
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setMap(initial); // server confirmation
  }

  const get = useCallback((id: string) => map[id] ?? EMPTY, [map]);
  const bump = useCallback((id: string, delta: Partial<GoalCount>) => {
    setMap((m) => {
      const c = m[id] ?? EMPTY;
      return {
        ...m,
        [id]: {
          total: Math.max(0, c.total + (delta.total ?? 0)),
          done: Math.max(0, Math.min(c.total + (delta.total ?? 0), c.done + (delta.done ?? 0))),
        },
      };
    });
  }, []);

  return <GoalProgressContext.Provider value={{ get, bump }}>{children}</GoalProgressContext.Provider>;
}

/** Store of the nearest provider, or null (component used outside one). */
export const useGoalProgressStore = () => useContext(GoalProgressContext);

export function useGoalCount(goalId: string, fallback: GoalCount = EMPTY): GoalCount {
  return useContext(GoalProgressContext)?.get(goalId) ?? fallback;
}

/** "42 %" */
export function GoalPercent({ goalId, className = "" }: { goalId: string; className?: string }) {
  const count = useGoalCount(goalId);
  return <span className={className}>{percentOf(count)}%</span>;
}

type BarProps = {
  goalId: string;
  title: string;
  /** Bar color class, e.g. AREA_STYLES[area].bar. */
  barClass: string;
  tone?: "light" | "dark";
  /** Show the "3/8 tâches" line under the bar. */
  withLabel?: boolean;
  thin?: boolean;
};

/**
 * Progress bar + "3/8 tâches" / "Objectif atteint ✓" /
 * "Ajoute des tâches pour suivre ta progression" (link to /semaine).
 */
export function GoalProgressBar({ goalId, title, barClass, tone = "light", withLabel = true, thin = false }: BarProps) {
  const count = useGoalCount(goalId);
  const pct = percentOf(count);
  const muted = tone === "dark" ? "text-inverse-text/70" : "text-text-muted";

  return (
    <div>
      <div
        role="progressbar"
        aria-label={`Progression : ${title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={count.total ? `${pct} %, ${count.done} tâches sur ${count.total}` : "Aucune tâche liée"}
        className={`overflow-hidden rounded-full ${thin ? "h-1" : "h-1.5"} ${tone === "dark" ? "bg-inverse-text/15" : "bg-surface-muted"}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${barClass}`}
          style={{ width: `${pct === 0 ? 0 : Math.max(pct, 2)}%` }}
        />
      </div>
      {withLabel && (
        <p className={`mt-1 text-[11px] ${muted}`}>
          {count.total === 0 ? (
            <Link href="/semaine" className="underline underline-offset-2 hover:text-accent-text">
              Ajoute des tâches pour suivre ta progression
            </Link>
          ) : pct === 100 ? (
            <span className={tone === "dark" ? "font-medium text-inverse-text" : "font-medium text-success"}>Objectif atteint ✓</span>
          ) : (
            `${count.done}/${count.total} tâche${count.total > 1 ? "s" : ""}`
          )}
        </p>
      )}
    </div>
  );
}
