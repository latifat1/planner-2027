"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toggleTask } from "@/app/(app)/task-actions";
import { useGoalProgressStore } from "@/components/goals/GoalProgress";

type TaskCheckboxProps = {
  id: string;
  title: string;
  isDone: boolean;
  goalId?: string | null;
};

export function TaskCheckbox({ id, title, isDone, goalId }: TaskCheckboxProps) {
  const goals = useGoalProgressStore();
  const [optimisticDone, setOptimisticDone] = useOptimistic(isDone);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function onChange(next: boolean) {
    setError(null);
    // Outside the transition: a plain state update inside it would only render
    // when the action ends. The server value replaces it after refresh().
    if (goalId) goals?.bump(goalId, { done: next ? 1 : -1 }); // linked goal % updates at once
    startTransition(async () => {
      setOptimisticDone(next); // reverts automatically if the action fails
      const result = await toggleTask(id, next);
      if (result.error) {
        if (goalId) goals?.bump(goalId, { done: next ? -1 : 1 });
        setError(result.error);
      }
    });
  }

  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm text-text">
      <input
        type="checkbox"
        checked={optimisticDone}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[18px] shrink-0 cursor-pointer rounded-[5px] accent-accent"
      />
      <span className={`truncate ${optimisticDone ? "text-text-muted line-through" : ""}`}>
        {title}
      </span>
      {error && (
        <span role="alert" className="ml-auto shrink-0 text-xs text-accent-text">
          {error}
        </span>
      )}
    </label>
  );
}
