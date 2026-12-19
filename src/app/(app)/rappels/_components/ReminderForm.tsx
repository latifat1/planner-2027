"use client";

import { useId, useState, useTransition } from "react";
import { TILE_BG, TILE_COLORS, TILE_COLOR_LABELS } from "@/lib/goals";
import { toIsoDate, zonedToday } from "@/lib/dates";
import {
  AVAILABLE_CHANNELS,
  CHANNEL_LABELS,
  DEFAULT_CHANNELS,
  NO_CHANNEL_ERROR,
  availableChannels,
  formatNextRun,
  nextRunAt,
  parseSchedule,
  type ScheduleType,
} from "@/lib/reminder-schedule";
import type { RemindersData, ReminderView } from "@/lib/reminders";
import type { ReminderChannel, ReminderSchedule, TileColor } from "@/types/database";
import { createReminder, deleteReminder, updateReminder } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, Select, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";
import { Switch } from "@/components/ui/Switch";

const FREQUENCIES: { type: ScheduleType; label: string }[] = [
  { type: "once", label: "Une fois" },
  { type: "daily", label: "Chaque jour" },
  { type: "weekly", label: "Certains jours" },
  { type: "monthly", label: "Chaque mois" },
];
const DAYS = [
  { n: 1, short: "L", long: "Lundi" },
  { n: 2, short: "M", long: "Mardi" },
  { n: 3, short: "M", long: "Mercredi" },
  { n: 4, short: "J", long: "Jeudi" },
  { n: 5, short: "V", long: "Vendredi" },
  { n: 6, short: "S", long: "Samedi" },
  { n: 7, short: "D", long: "Dimanche" },
];
/** Shown channels; only AVAILABLE_CHANNELS can be ticked, the others say "Bientôt". */
const CHANNELS: ReminderChannel[] = ["email", "push", "whatsapp", "sms"];

const pill = (on: boolean) =>
  `rounded-full border px-3.5 py-2 text-sm transition ${
    on ? "border-secondary bg-secondary text-on-secondary" : "border-border bg-surface text-text hover:border-text/40"
  }`;

type Props = {
  reminder: ReminderView | null;
  data: Pick<RemindersData, "goals" | "tasks" | "ready" | "timezone">;
  onDone: () => void;
};

/** Create / edit a reminder (inside a Sheet). */
export function ReminderForm({ reminder, data, onDone }: Props) {
  const id = useId();
  const { timezone, ready } = data;
  const s = reminder?.schedule;
  const today = zonedToday(timezone);
  const todayIso = toIsoDate(today);
  const todayWeekday = new Date(`${todayIso}T00:00:00Z`).getUTCDay() || 7;

  const [title, setTitle] = useState(reminder?.title ?? "");
  const [color, setColor] = useState<TileColor>(reminder?.color ?? "clay");
  const [type, setType] = useState<ScheduleType>(s?.type ?? "weekly");
  const [date, setDate] = useState(s?.type === "once" ? s.at.slice(0, 10) : todayIso);
  const [days, setDays] = useState<number[]>(s?.type === "weekly" ? s.days : [todayWeekday]);
  const [monthDay, setMonthDay] = useState<number | "last">(s?.type === "monthly" ? s.day : 1);
  const [time, setTime] = useState(s ? (s.type === "once" ? s.at.slice(11, 16) : s.time) : "09:00");
  const [channels, setChannels] = useState<ReminderChannel[]>(() => {
    // An old reminder saved with "push" only: suggest e-mail instead.
    const kept = reminder ? availableChannels(reminder.channels) : [];
    return kept.length ? kept : DEFAULT_CHANNELS;
  });
  const [link, setLink] = useState(
    reminder?.task_id ? `task:${reminder.task_id}` : reminder?.goal_id ? `goal:${reminder.goal_id}` : "",
  );
  const [insistent, setInsistent] = useState(reminder?.is_insistent ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const raw: ReminderSchedule | null =
    type === "once"
      ? { type, at: `${date}T${time}` }
      : type === "daily"
        ? { type, time }
        : type === "weekly"
          ? { type, time, days }
          : { type, time, day: monthDay };
  const schedule = parseSchedule(raw);
  const next = schedule ? nextRunAt(schedule, timezone) : null;
  const preview = !schedule
    ? type === "weekly" && !days.length
      ? "Choisis au moins un jour."
      : "Complète la date et l'heure."
    : next
      ? `Prochain envoi : ${formatNextRun(next, timezone)}`
      : "Cette date est passée : choisis une date et une heure à venir.";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!channels.length) return setError(NO_CHANNEL_ERROR);
    const input = { title, color, schedule: raw, channels, link, isInsistent: insistent };
    startTransition(async () => {
      const r = reminder ? await updateReminder(reminder.id, input) : await createReminder(input);
      if (r.error) return setError(r.error);
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormMessage error={error} />

      <Field label="Titre" htmlFor={`${id}-title`}>
        <input
          id={`${id}-title`}
          required
          autoFocus={!reminder}
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Revue de la semaine"
          className={fieldClasses}
        />
      </Field>

      {ready && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text">Couleur</legend>
          <div className="flex flex-wrap gap-2">
            {TILE_COLORS.map((c) => (
              <label key={c} className="cursor-pointer" title={TILE_COLOR_LABELS[c]}>
                <input type="radio" name={`${id}-color`} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
                <span className="sr-only">{TILE_COLOR_LABELS[c]}</span>
                <span
                  aria-hidden
                  className={`block size-7 rounded-full border border-border ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-text peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${TILE_BG[c]}`}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text">Fréquence</legend>
        <div className="flex flex-wrap gap-2">
          {FREQUENCIES.map((f) => {
            const disabled = f.type === "monthly" && !ready;
            return (
              <label key={f.type} title={disabled ? "Disponible après la mise à jour de la base" : undefined}>
                <input
                  type="radio"
                  name={`${id}-freq`}
                  checked={type === f.type}
                  disabled={disabled}
                  onChange={() => setType(f.type)}
                  className="peer sr-only"
                />
                <span
                  className={`${pill(type === f.type)} inline-block cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-disabled:cursor-not-allowed peer-disabled:opacity-40`}
                >
                  {f.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {type === "weekly" && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text">Jours</legend>
          <div className="flex gap-1.5">
            {DAYS.map((d) => {
              const on = days.includes(d.n);
              return (
                <button
                  key={d.n}
                  type="button"
                  aria-pressed={on}
                  aria-label={d.long}
                  title={d.long}
                  onClick={() => setDays(on ? days.filter((x) => x !== d.n) : [...days, d.n].sort())}
                  className={`size-10 rounded-full border text-sm font-semibold transition ${
                    on ? "border-secondary bg-secondary text-on-secondary" : "border-border bg-surface text-text hover:border-text/40"
                  }`}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="grid grid-cols-2 gap-3">
        {type === "once" && (
          <Field label="Date" htmlFor={`${id}-date`}>
            <input id={`${id}-date`} type="date" required min={todayIso} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClasses} />
          </Field>
        )}
        {type === "monthly" && (
          <Field label="Jour du mois" htmlFor={`${id}-mday`}>
            <Select
              id={`${id}-mday`}
              value={String(monthDay)}
              onChange={(e) => setMonthDay(e.target.value === "last" ? "last" : Number(e.target.value))}
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n === 1 ? "Le 1er" : `Le ${n}`}</option>
              ))}
              <option value="last">Dernier jour</option>
            </Select>
          </Field>
        )}
        <Field label="Heure" htmlFor={`${id}-time`}>
          <input id={`${id}-time`} type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={fieldClasses} />
        </Field>
      </div>

      <p role="status" className={`-mt-2 text-sm ${next ? "text-success" : "text-accent-text"}`}>{preview}</p>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text">Canaux</legend>
        <div className="grid grid-cols-2 gap-2">
          {CHANNELS.map((key) => {
            const soon = !AVAILABLE_CHANNELS.includes(key);
            const on = !soon && channels.includes(key);
            return (
              <label
                key={key}
                className={`flex items-center gap-2.5 rounded-field border px-3 py-2.5 text-sm ${
                  soon ? "cursor-not-allowed border-border text-text-muted" : "cursor-pointer border-border bg-surface has-[:checked]:border-text"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={soon}
                  onChange={() => setChannels(on ? channels.filter((x) => x !== key) : [...channels, key])}
                  className="size-4 accent-text"
                />
                <span className="min-w-0 flex-1 leading-tight">
                  {CHANNEL_LABELS[key]}
                  {soon && <span className="block text-[11px] text-text-muted">Bientôt</span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Field label="Lié à" htmlFor={`${id}-link`} hint="Optionnel : un objectif ou une tâche.">
        <Select id={`${id}-link`} value={link} onChange={(e) => setLink(e.target.value)}>
          <option value="">Aucun lien</option>
          {data.goals.length > 0 && (
            <optgroup label="Objectifs">
              {data.goals.map((g) => <option key={g.id} value={`goal:${g.id}`}>{g.title}</option>)}
            </optgroup>
          )}
          {data.tasks.length > 0 && (
            <optgroup label="Tâches">
              {data.tasks.map((t) => <option key={t.id} value={`task:${t.id}`}>{t.title}</option>)}
            </optgroup>
          )}
        </Select>
      </Field>

      <div className="flex items-start justify-between gap-4 rounded-field border border-border bg-surface p-4">
        <div>
          <p className="text-sm font-medium text-text" id={`${id}-ins`}>Rappel insistant</p>
          <p className="mt-0.5 text-xs text-text-muted">
            Si tu n&apos;ouvres pas la notification : WhatsApp / SMS puis appel (bientôt).
          </p>
        </div>
        <Switch checked={insistent} onChange={setInsistent} label="Rappel insistant" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : reminder ? "Enregistrer" : "Créer le rappel"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDone}>Annuler</Button>
        {reminder && !confirmDelete && (
          <Button type="button" variant="ghost" className="ml-auto" onClick={() => setConfirmDelete(true)}>
            Supprimer
          </Button>
        )}
      </div>

      {reminder && confirmDelete && (
        <div role="alertdialog" aria-label="Confirmer la suppression" className="flex flex-col gap-3 rounded-field bg-accent/10 p-4">
          <p className="text-sm text-accent-text">Supprimer « {reminder.title} » ? Cette action est définitive.</p>
          <div className="flex gap-2">
            <Button
              type="button"
              autoFocus
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteReminder(reminder.id);
                  if (r.error) return setError(r.error);
                  onDone();
                })
              }
            >
              Oui, supprimer
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>Non</Button>
          </div>
        </div>
      )}
    </form>
  );
}
