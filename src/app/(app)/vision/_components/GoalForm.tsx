"use client";

import { useId, useState, useTransition } from "react";
import { GOAL_AREAS, normalizeArea } from "@/lib/goals";
import type { GoalSummary } from "@/lib/vision";
import { createGoal, deleteGoal, updateGoal } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, Select, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";

type GoalFormProps = {
  goal?: GoalSummary;
  onDone: () => void;
};

export function GoalForm({ goal, onDone }: GoalFormProps) {
  const id = useId();
  const [area, setArea] = useState<string>(goal ? normalizeArea(goal.area) : "");
  const [title, setTitle] = useState(goal?.title ?? "");
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? "");
  const [error, setError] = useState<string | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const input = { area, title, targetDate };
      const result = goal ? await updateGoal(goal.id, input) : await createGoal(input);
      if (result.error) return setError(result.error);
      onDone();
    });
  }

  function remove() {
    if (!goal) return;
    startTransition(async () => {
      const result = await deleteGoal(goal.id);
      if (result.error) return setError(result.error);
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormMessage error={error} />

      <Field label="Domaine" htmlFor={`${id}-area`}>
        <Select id={`${id}-area`} required value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="" disabled>
            Choisis un domaine
          </option>
          {GOAL_AREAS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Titre" htmlFor={`${id}-title`}>
        <input
          id={`${id}-title`}
          required
          maxLength={80}
          placeholder="Épargner 1 mois de salaire"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={fieldClasses}
        />
      </Field>

      <Field label="Date cible" htmlFor={`${id}-date`} hint="Optionnelle">
        <input
          id={`${id}-date`}
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          className={fieldClasses}
        />
      </Field>

      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? "Enregistrement…" : goal ? "Enregistrer" : "Créer l'objectif"}
      </Button>

      {goal &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-field bg-accent/10 p-4">
            <p className="text-sm text-accent-text">
              Supprimer cet objectif ? Les éléments qui y sont liés seront conservés.
            </p>
            <div className="flex gap-2">
              <Button type="button" onClick={remove} disabled={pending}>
                Oui, supprimer
              </Button>
              <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
            Supprimer l&apos;objectif
          </Button>
        ))}
    </form>
  );
}
