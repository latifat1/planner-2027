"use client";

import { useId, useState, useTransition } from "react";
import type { WeekDay } from "@/lib/week";
import type { WeekData } from "@/lib/week-data";
import { planTaskWithReminder } from "../actions";
import { Sheet } from "@/components/ui/Sheet";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field, Select, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";

/** "+ Planifier" in the /semaine header: task with an optional reminder, in a sheet. */
export function PlanButton({ days, todayIso, goals }: { days: WeekDay[]; todayIso: string; goals: WeekData["goals"] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Planifier une tâche avec rappel" className={buttonClasses("primary")}>
        + Planifier
      </button>
      <Sheet open={open} onClose={close} title="Planifier une tâche">
        {open && (
          <PlanForm goals={goals} defaultDate={days.some((d) => d.iso === todayIso) ? todayIso : days[0].iso} onDone={close} />
        )}
      </Sheet>
    </>
  );
}

function PlanForm({ goals, defaultDate, onDone }: { goals: WeekData["goals"]; defaultDate: string; onDone: () => void }) {
  const id = useId();
  const [goalId, setGoalId] = useState(goals[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("personal");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("09:00");
  const [remind, setRemind] = useState(true);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await planTaskWithReminder({ goalId, title, category, date, time, remind });
          if (r.error) return setError(r.error);
          onDone();
        });
      }}
      className="flex flex-col gap-4"
    >
      <FormMessage error={error} />
      <Field label="Objectif" htmlFor={`${id}-goal`}>
        <Select id={`${id}-goal`} value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">Aucun</option>
          {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </Select>
      </Field>
      <Field label="Tâche" htmlFor={`${id}-title`}>
        <input id={`${id}-title`} required autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Coder la page profil" className={fieldClasses} />
      </Field>
      <Field label="Catégorie" htmlFor={`${id}-cat`}>
        <Select id={`${id}-cat`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="personal">Perso</option>
          <option value="work">Travail</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" htmlFor={`${id}-date`}>
          <input id={`${id}-date`} type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClasses} />
        </Field>
        <Field label="Heure" htmlFor={`${id}-time`}>
          <input id={`${id}-time`} type="time" required={remind} value={time} onChange={(e) => setTime(e.target.value)} className={fieldClasses} />
        </Field>
      </div>
      <label className="flex items-center gap-3 text-sm text-text">
        <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} className="size-4 accent-accent" />
        Me le rappeler par e-mail à cette heure
      </label>
      <p className="-mt-2 text-xs text-text-muted">L&apos;heure est celle de ton fuseau horaire. L&apos;envoi des rappels arrivera bientôt.</p>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Planification…" : "Planifier"}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>Annuler</Button>
      </div>
    </form>
  );
}
