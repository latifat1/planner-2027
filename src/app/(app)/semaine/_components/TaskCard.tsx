"use client";

import { useOptimistic, useTransition } from "react";
import { useDraggable } from "@dnd-kit/core";
import { toggleTask } from "@/app/(app)/task-actions";
import type { WeekTask } from "@/lib/week-data";

export type CardVariant = "pill" | "row";

type CardProps = {
  task: WeekTask;
  goal?: { title: string; dot: string };
  onOpen: () => void;
  onError: (message: string) => void;
  /** "pill": checkbox + title + goal dot (days). "row": grip + title (À planifier). */
  variant?: CardVariant;
};

/** Grip icon (6 dots) for list rows. */
function Grip() {
  return (
    <svg viewBox="0 0 10 16" width={8} height={13} aria-hidden className="shrink-0 text-text-muted/50">
      {[3, 8, 13].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.3} fill="currentColor" />))}
    </svg>
  );
}

/** Visual task. Titles wrap on whole words only (no break-all), 2 lines max. */
export function TaskCardBody({
  task,
  goal,
  onOpen,
  onError,
  variant = "pill",
  dragging = false,
}: CardProps & { dragging?: boolean }) {
  const [done, setDone] = useOptimistic(task.is_done);
  const [, startTransition] = useTransition();
  const pending = task.id.startsWith("tmp-");

  const title = (
    <button
      type="button"
      onClick={onOpen}
      disabled={pending}
      title={goal ? `${task.title} · ${goal.title}` : task.title}
      className={`min-w-0 text-left break-normal hyphens-none ${done ? "text-text-muted line-through" : "text-text"}`}
    >
      <span className="line-clamp-2">{task.title}</span>
    </button>
  );

  if (variant === "row") {
    return (
      <div
        className={`flex w-full items-center gap-3 rounded-[10px] border bg-surface px-3 py-2 text-[13px] leading-snug ${
          dragging ? "border-accent shadow-lg" : "border-surface hover:border-border"
        } ${pending ? "opacity-60" : ""}`}
      >
        <Grip />
        {title}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex max-w-full items-center gap-2 rounded-[10px] border bg-surface px-2.5 py-1.5 text-[13px] leading-snug ${
        dragging ? "border-accent shadow-lg" : "border-border hover:border-accent/50"
      } ${pending ? "opacity-60" : ""}`}
    >
      <input
        type="checkbox"
        checked={done}
        disabled={pending}
        aria-label={`Terminer : ${task.title}`}
        onPointerDown={(e) => e.stopPropagation()} // never start a drag from the checkbox
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const next = e.target.checked;
          startTransition(async () => {
            setDone(next);
            const r = await toggleTask(task.id, next);
            if (r.error) onError(r.error);
          });
        }}
        className="size-3.5 shrink-0 cursor-pointer accent-text"
      />
      {title}
      {goal && <span aria-hidden title={goal.title} className={`size-2 shrink-0 rounded-full ${goal.dot}`} />}
    </div>
  );
}

/**
 * Draggable task (mouse, touch, keyboard). Click / Enter opens the edit panel;
 * Space starts a keyboard drag (dnd-kit KeyboardSensor).
 */
export function DraggableTaskCard(props: CardProps & { disabled: boolean }) {
  const { task, disabled, onOpen, variant = "pill" } = props;
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: task.id,
    data: { task },
    disabled: disabled || task.id.startsWith("tmp-"),
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="tâche déplaçable"
      aria-label={`${task.title}. Espace pour déplacer, Entrée pour modifier.`}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === "Enter") {
          e.preventDefault();
          onOpen();
          return;
        }
        listeners?.onKeyDown?.(e);
      }}
      className={`max-w-full rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        variant === "pill" ? "inline-flex" : "flex w-full"
      } ${disabled ? "" : "cursor-grab touch-none active:cursor-grabbing"} ${isDragging ? "opacity-30" : ""}`}
    >
      <TaskCardBody {...props} />
    </div>
  );
}
