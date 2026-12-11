"use client";

import { useId, useState, useTransition } from "react";
import { deleteTask, updateTask } from "@/app/(app)/task-actions";
import type { WeekTask } from "@/lib/week-data";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Field, Select, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";

type TaskSheetProps = {
  task: WeekTask | null;
  goals: { id: string; title: string }[];
  onClose: () => void;
  onError: (message: string) => void;
};

export function TaskSheet({ task, goals, onClose }: TaskSheetProps) {
  return (
    <Sheet open={task !== null} onClose={onClose} title="Modifier la tâche">
      {task && <TaskForm key={task.id} task={task} goals={goals} onDone={onClose} />}
    </Sheet>
  );
}

function TaskForm({ task, goals, onDone }: { task: WeekTask; goals: TaskSheetProps["goals"]; onDone: () => void }) {
  const id = useId();
  const [title, setTitle] = useState(task.title);
  const [category, setCategory] = useState<string>(task.category);
  const [dueDate, setDueDate] = useState(task.due_date ?? "");
  const [goalId, setGoalId] = useState(task.goal_id ?? "");
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await updateTask(task.id, { title, category, dueDate: dueDate || null, goalId: goalId || null });
          if (r.error) return setError(r.error);
          onDone();
        });
      }}
      className="flex flex-col gap-4"
    >
      <FormMessage error={error} />
      <Field label="Titre" htmlFor={`${id}-title`}>
        <input
          id={`${id}-title`}
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={fieldClasses}
        />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-text">Catégorie</legend>
        <div className="flex gap-2">
          {[
            ["work", "Travail"],
            ["personal", "Perso"],
          ].map(([value, label]) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name={`${id}-cat`}
                value={value}
                checked={category === value}
                onChange={() => setCategory(value)}
                className="peer sr-only"
              />
              <span className="block rounded-full border border-border bg-surface px-4 py-2 text-sm peer-checked:border-secondary peer-checked:bg-secondary peer-checked:text-on-secondary peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Date" htmlFor={`${id}-date`} hint="Vide = à planifier">
        <input id={`${id}-date`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={fieldClasses} />
      </Field>
      <Field label="Objectif lié" htmlFor={`${id}-goal`} hint="Optionnel">
        <Select id={`${id}-goal`} value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">Aucun</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>{g.title}</option>
          ))}
        </Select>
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>Annuler</Button>
      </div>
      {confirmDelete ? (
        <div className="flex flex-col gap-2 rounded-field bg-accent/10 p-4">
          <p className="text-sm text-accent-text">Supprimer cette tâche ?</p>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteTask(task.id);
                  if (r.error) return setError(r.error);
                  onDone();
                })
              }
            >
              Oui, supprimer
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>Annuler</Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>Supprimer la tâche</Button>
      )}
    </form>
  );
}
