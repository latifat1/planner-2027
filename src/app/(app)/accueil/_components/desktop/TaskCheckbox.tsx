"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toggleTask } from "@/app/(app)/task-actions";

type TaskCheckboxProps = {
  id: string;
  title: string;
  isDone: boolean;
};

export function TaskCheckbox({ id, title, isDone }: TaskCheckboxProps) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(isDone);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function onChange(next: boolean) {
    setError(null);
    startTransition(async () => {
      setOptimisticDone(next); // reverts automatically if the action fails
      const result = await toggleTask(id, next);
      if (result.error) setError(result.error);
    });
  }

  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
      <input
        type="checkbox"
        checked={optimisticDone}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[18px] shrink-0 cursor-pointer rounded-[5px] accent-clay"
      />
      <span className={`truncate ${optimisticDone ? "text-stone line-through" : ""}`}>
        {title}
      </span>
      {error && (
        <span role="alert" className="ml-auto shrink-0 text-xs text-clay-dark">
          {error}
        </span>
      )}
    </label>
  );
}
