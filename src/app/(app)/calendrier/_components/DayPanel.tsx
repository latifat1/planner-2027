"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { TILE_BG, TILE_COLORS, TILE_COLOR_LABELS, AREA_STYLES, normalizeArea } from "@/lib/goals";
import { formatTime } from "@/lib/calendar";
import type { DayItems } from "@/lib/calendar-data";
import type { CalendarEvent, TileColor } from "@/types/database";
import { createEvent, deleteEvent, updateEvent } from "../actions";
import { createTask, deleteTask } from "@/app/(app)/task-actions";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field, Select, Textarea, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";
import { CloseIcon } from "@/components/icons";
import { TaskToggle, VisionChip } from "./DayChips";
import { GoalPercent, GoalProgressBar } from "@/components/goals/GoalProgress";
import { DayLabelPicker } from "@/components/day-labels/DayLabels";

type Mode = { kind: "view" } | { kind: "task" } | { kind: "event"; event?: CalendarEvent };

const sectionTitle = "text-xs font-semibold tracking-[0.15em] text-accent-text uppercase";

export function DayPanel({
  iso,
  items,
  goals,
}: {
  iso: string;
  items: DayItems | undefined;
  goals: { id: string; title: string }[];
}) {
  const [mode, setMode] = useState<Mode>({ kind: "view" });
  const back = () => setMode({ kind: "view" });

  if (mode.kind === "task") return <TaskForm iso={iso} goals={goals} onDone={back} />;
  if (mode.kind === "event") return <EventForm iso={iso} event={mode.event} onDone={back} />;

  const empty =
    !items || (!items.events.length && !items.tasks.length && !items.vision.length && !items.goals.length);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setMode({ kind: "task" })} className={buttonClasses("dark")}>
          + Tâche
        </button>
        <button type="button" onClick={() => setMode({ kind: "event" })} className={buttonClasses("secondary")}>
          + Date importante
        </button>
      </div>

      <DayLabelPicker iso={iso} />

      {empty && <p className="text-sm text-text-muted">Rien de prévu ce jour-là pour l&apos;instant.</p>}

      {!!items?.events.length && (
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Dates importantes</h3>
          {items.events.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setMode({ kind: "event", event: e })}
              className="flex items-start gap-3 rounded-field border border-border bg-surface p-3 text-left transition hover:border-accent"
            >
              <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${TILE_BG[e.color]}`} />
              <span className="min-w-0">
                <span className="block font-medium text-text">
                  {formatTime(e.time) && <span className="mr-1.5 text-text-muted">{formatTime(e.time)}</span>}
                  {e.title}
                </span>
                {e.note && <span className="mt-0.5 block text-sm text-text-muted">{e.note}</span>}
              </span>
            </button>
          ))}
        </section>
      )}

      {!!items?.tasks.length && (
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Tâches</h3>
          {items.tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-2 rounded-field border border-border bg-surface px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <TaskToggle task={t} />
              </div>
              <span className="shrink-0 text-xs text-text-muted">{t.category === "work" ? "Travail" : "Perso"}</span>
              <DeleteTaskButton id={t.id} title={t.title} />
            </div>
          ))}
        </section>
      )}

      {!!items?.vision.length && (
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Vision board</h3>
          <div className="grid grid-cols-2 gap-2">
            {items.vision.map((t) => (
              <Link key={t.id} href="/vision" className="block rounded-[8px] transition hover:opacity-90">
                <VisionChip tile={t} tall />
              </Link>
            ))}
          </div>
        </section>
      )}

      {!!items?.goals.length && (
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Objectifs à échéance</h3>
          {items.goals.map((g) => {
            const style = AREA_STYLES[normalizeArea(g.area)];
            return (
              <div key={g.id} className="rounded-field border border-border bg-surface p-3">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <Link href="/vision" className="font-medium text-text hover:text-accent-text">{g.title}</Link>
                  <GoalPercent goalId={g.id} className="text-text-muted" />
                </span>
                <div className="mt-2">
                  <GoalProgressBar goalId={g.id} title={g.title} barClass={style.bar} />
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

function DeleteTaskButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(async () => void (await deleteTask(id)))}
      aria-label={`Supprimer la tâche : ${title}`}
      className="flex size-7 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted hover:text-accent-text disabled:opacity-50"
    >
      <CloseIcon width={14} height={14} />
    </button>
  );
}

function TaskForm({ iso, goals, onDone }: { iso: string; goals: { id: string; title: string }[]; onDone: () => void }) {
  const id = useId();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("personal");
  const [goalId, setGoalId] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createTask({ title, category, dueDate: iso, goalId: goalId || null });
          if (result.error) return setError(result.error);
          onDone();
        });
      }}
      className="flex flex-col gap-4"
    >
      <FormMessage error={error} />
      <Field label="Tâche" htmlFor={`${id}-title`}>
        <input
          id={`${id}-title`}
          required
          autoFocus
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={fieldClasses}
        />
      </Field>
      <Field label="Catégorie" htmlFor={`${id}-cat`}>
        <Select id={`${id}-cat`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="personal">Perso</option>
          <option value="work">Travail</option>
        </Select>
      </Field>
      <Field label="Objectif" htmlFor={`${id}-goal`} hint="Optionnel · la tâche fera avancer cet objectif">
        <Select id={`${id}-goal`} value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">Aucun</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>{g.title}</option>
          ))}
        </Select>
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Ajout…" : "Ajouter la tâche"}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>Annuler</Button>
      </div>
    </form>
  );
}

function EventForm({ iso, event, onDone }: { iso: string; event?: CalendarEvent; onDone: () => void }) {
  const id = useId();
  const [title, setTitle] = useState(event?.title ?? "");
  const [time, setTime] = useState(event?.time?.slice(0, 5) ?? "");
  const [color, setColor] = useState<TileColor>(event?.color ?? "clay");
  const [note, setNote] = useState(event?.note ?? "");
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const input = { title, date: event?.date ?? iso, time, color, note };
      const result = event ? await updateEvent(event.id, input) : await createEvent(input);
      if (result.error) return setError(result.error);
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormMessage error={error} />
      <Field label="Titre" htmlFor={`${id}-title`}>
        <input
          id={`${id}-title`}
          required
          autoFocus
          maxLength={80}
          placeholder="Anniversaire de maman"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={fieldClasses}
        />
      </Field>
      <Field label="Heure" htmlFor={`${id}-time`} hint="Optionnelle">
        <input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClasses} />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-text">Couleur</legend>
        <div className="flex flex-wrap gap-2">
          {TILE_COLORS.map((c) => (
            <label key={c} className="cursor-pointer" title={TILE_COLOR_LABELS[c]}>
              <input type="radio" name={`${id}-color`} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
              <span className="sr-only">{TILE_COLOR_LABELS[c]}</span>
              <span
                aria-hidden
                className={`block size-8 rounded-full border border-border ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-text peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${TILE_BG[c]}`}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Note" htmlFor={`${id}-note`} hint="Optionnelle · 500 caractères maximum">
        <Textarea id={`${id}-note`} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : event ? "Enregistrer" : "Ajouter la date"}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>Annuler</Button>
      </div>
      {event &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-field bg-accent/10 p-4">
            <p className="text-sm text-accent-text">Supprimer cette date importante ?</p>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await deleteEvent(event.id);
                    if (result.error) return setError(result.error);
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
          <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
            Supprimer la date
          </Button>
        ))}
    </form>
  );
}
