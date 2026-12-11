"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toggleTask } from "@/app/(app)/task-actions";
import { useGoalProgressStore } from "@/components/goals/GoalProgress";
import { TILE_BG } from "@/lib/goals";
import { formatTime } from "@/lib/calendar";
import type { DayItems, DayTask } from "@/lib/calendar-data";
import type { GoalSummary, VisionTile } from "@/lib/vision";
import type { CalendarEvent } from "@/types/database";

/** Checkable task (optimistic, reverts on failure). */
export function TaskToggle({ task, size = "sm" }: { task: DayTask; size?: "xs" | "sm" }) {
  const [done, setDone] = useOptimistic(task.is_done);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const goals = useGoalProgressStore();

  function onChange(next: boolean) {
    setError(null);
    // Linked goal: its % updates at once (outside the transition, which would
    // defer it), then is confirmed by the server on refresh.
    if (task.goal_id) goals?.bump(task.goal_id, { done: next ? 1 : -1 });
    startTransition(async () => {
      setDone(next);
      const result = await toggleTask(task.id, next);
      if (result.error) {
        if (task.goal_id) goals?.bump(task.goal_id, { done: next ? -1 : 1 });
        setError(result.error);
      }
    });
  }

  return (
    <label
      className={`relative z-10 flex min-w-0 cursor-pointer items-center ${size === "xs" ? "gap-1.5 text-[11px]" : "gap-2.5 text-sm"}`}
      title={error ?? task.title}
    >
      <input
        type="checkbox"
        checked={done}
        onChange={(e) => onChange(e.target.checked)}
        className={`shrink-0 cursor-pointer accent-accent ${size === "xs" ? "size-3" : "size-4"}`}
      />
      <span className={`truncate ${done ? "text-text-muted line-through" : "text-text"}`}>{task.title}</span>
      {error && size === "sm" && <span role="alert" className="ml-auto shrink-0 text-xs text-accent-text">{error}</span>}
    </label>
  );
}

const FALLBACK_BG = ["bg-tile-umber", "bg-tile-slate", "bg-tile-moss", "bg-tile-taupe", "bg-tile-ink", "bg-tile-clay"];

/** Vision board thumbnail with its word (as in docs/maquette/janvier.png). */
export function VisionChip({ tile, tall = false }: { tile: VisionTile; tall?: boolean }) {
  const bg = tile.imageUrl ? "bg-tile-slate" : tile.color ? TILE_BG[tile.color] : FALLBACK_BG[tile.z % FALLBACK_BG.length];
  return (
    <span
      className={`relative flex items-center justify-center overflow-hidden rounded-[8px] px-1.5 ${tall ? "h-11" : "h-7"} ${bg}`}
      title={tile.word || "Vision board"}
    >
      {tile.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- signed URL / YouTube thumbnail
        <img src={tile.imageUrl} alt="" className="absolute inset-0 size-full object-cover opacity-80" />
      )}
      <span className="relative truncate text-[11px] font-extrabold text-white italic [text-shadow:0_1px_4px_rgb(0_0_0/0.5)]">
        {tile.word || "Vision"}
      </span>
    </span>
  );
}

export function EventChip({ event }: { event: CalendarEvent }) {
  const time = formatTime(event.time);
  return (
    <span className="flex min-w-0 items-center gap-1.5 rounded-md bg-surface-muted/80 px-1.5 py-0.5 text-[11px] text-text">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${TILE_BG[event.color]}`} />
      <span className="truncate">
        {time && <span className="font-semibold">{time} </span>}
        {event.title}
      </span>
    </span>
  );
}

export function GoalChip({ goal }: { goal: GoalSummary }) {
  return (
    <span className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-success" title={`Objectif : ${goal.title}`}>
      <span aria-hidden>◎</span>
      <span className="truncate">{goal.title}</span>
    </span>
  );
}

export type Chip = { key: string; node: React.ReactNode };

/** Items of a day in display order: vision, events, goals, tasks. */
export function dayChips(items: DayItems | undefined): Chip[] {
  if (!items) return [];
  return [
    ...items.vision.map((t) => ({ key: `v-${t.id}`, node: <VisionChip tile={t} /> })),
    ...items.events.map((e) => ({ key: `e-${e.id}`, node: <EventChip event={e} /> })),
    ...items.goals.map((g) => ({ key: `g-${g.id}`, node: <GoalChip goal={g} /> })),
    ...items.tasks.map((t) => ({ key: `t-${t.id}`, node: <TaskToggle task={t} size="xs" /> })),
  ];
}

/** Colored dots for the compact mobile month (max 4). */
export function dayDots(items: DayItems | undefined): string[] {
  if (!items) return [];
  const dots = [
    ...items.events.map((e) => TILE_BG[e.color]),
    ...(items.vision.length ? ["bg-accent"] : []),
    ...(items.goals.length ? ["bg-success"] : []),
    ...(items.tasks.length ? ["bg-text"] : []),
  ];
  return dots.slice(0, 4);
}
