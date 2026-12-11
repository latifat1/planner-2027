"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { TILE_BG } from "@/lib/goals";
import {
  CHANNEL_LABELS,
  SUGGESTIONS,
  describeSchedule,
  formatNextRun,
  nextRunAt,
  type SuggestionKey,
} from "@/lib/reminder-schedule";
import type { RemindersData, ReminderView } from "@/lib/reminders";
import { createSuggestion, setReminderActive } from "../actions";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { buttonClasses } from "@/components/ui/Button";
import { ChannelsCard, InsistentCard } from "./AlertCards";
import { ReminderForm } from "./ReminderForm";

type Filter = "all" | "active" | "insistent";
const FILTERS: { key: Filter; label: string; empty: string }[] = [
  { key: "all", label: "Tous", empty: "" },
  { key: "active", label: "Actifs", empty: "Aucun rappel actif." },
  { key: "insistent", label: "Insistants", empty: "Aucun rappel insistant." },
];

/** Active reminders by next send, then active without one (past), then inactive. */
function byNextRun(a: ReminderView, b: ReminderView) {
  const rank = (r: ReminderView) => (r.is_active ? (r.nextRun ? 0 : 1) : 2);
  return rank(a) - rank(b) || (a.nextRun ?? "").localeCompare(b.nextRun ?? "") || a.title.localeCompare(b.title, "fr");
}

export function RemindersView({ data, openNew }: { data: RemindersData; openNew: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  // null: closed · "new": creation · a reminder: edition
  const [editing, setEditing] = useState<ReminderView | "new" | null>(openNew ? "new" : null);
  const [error, setError] = useState<string | null>(null);

  // /rappels?nouveau=1 (home "Créer un rappel"): drop the param once opened.
  useEffect(() => {
    if (openNew) window.history.replaceState(null, "", "/rappels");
  }, [openNew]);

  const sorted = [...data.reminders].sort(byNextRun);
  const counts: Record<Filter, number> = {
    all: sorted.length,
    active: sorted.filter((r) => r.is_active).length,
    insistent: sorted.filter((r) => r.is_insistent).length,
  };
  const shown = sorted.filter((r) =>
    filter === "active" ? r.is_active : filter === "insistent" ? r.is_insistent : true,
  );

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6">
      {/* Settings: above the list on phone/tablet (mockup), right column on desktop. */}
      <div className="flex flex-col gap-4 lg:order-2">
        <ChannelsCard />
        <InsistentCard settings={data.settings} ready={data.ready} />
      </div>

      <section aria-labelledby="list-title" className="flex min-w-0 flex-col gap-3 lg:order-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="list-title" className="font-sans text-xs font-semibold tracking-[0.18em] text-accent-text uppercase">
              Mes rappels
            </h2>
            {counts.all > 0 && (
              <div role="group" aria-label="Filtrer les rappels" className="flex gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => setFilter(f.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      filter === f.key ? "border-secondary bg-secondary text-on-secondary" : "border-border bg-surface text-text hover:border-text/40"
                    }`}
                  >
                    {f.label} <span className={filter === f.key ? "text-on-secondary/70" : "text-text-muted"}>{counts[f.key]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={() => setEditing("new")} className={buttonClasses("primary")}>
            + Nouveau rappel
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-field bg-accent/10 px-4 py-2 text-sm text-accent-text">{error}</p>
        )}

        {counts.all === 0 ? (
          <Suggestions ready={data.ready} onError={setError} />
        ) : shown.length === 0 ? (
          <p className="rounded-card border border-dashed border-border px-5 py-8 text-center text-sm text-text-muted">
            {FILTERS.find((f) => f.key === filter)?.empty}
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {shown.map((r) => (
              <ReminderRow
                key={r.id}
                reminder={r}
                timezone={data.timezone}
                onOpen={() => setEditing(r)}
                onError={setError}
              />
            ))}
          </ul>
        )}
      </section>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouveau rappel" : "Modifier le rappel"}
      >
        {editing !== null && (
          <ReminderForm
            key={editing === "new" ? "new" : editing.id}
            reminder={editing === "new" ? null : editing}
            data={data}
            onDone={() => setEditing(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ReminderRow({
  reminder: r,
  timezone,
  onOpen,
  onError,
}: {
  reminder: ReminderView;
  timezone: string;
  onOpen: () => void;
  onError: (m: string | null) => void;
}) {
  const [state, setState] = useOptimistic({ active: r.is_active, next: r.nextRun });
  const [, startTransition] = useTransition();

  function toggle(active: boolean) {
    onError(null);
    startTransition(async () => {
      // Shown at once; the server recomputes and stores next_run_at.
      setState({ active, next: active ? nextRunAt(r.schedule, timezone) : null });
      const res = await setReminderActive(r.id, active);
      if (res.error) onError(res.error);
    });
  }

  const status = !state.active
    ? "Désactivé"
    : state.next
      ? `Prochain : ${formatNextRun(state.next, timezone)}`
      : "Date passée";

  return (
    <li className="flex items-center gap-4 rounded-card border border-border bg-surface py-3.5 pr-4 pl-4 sm:pr-5">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Modifier : ${r.title}`}
        className="flex min-w-0 flex-1 items-stretch gap-4 rounded-field text-left focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <span aria-hidden className={`w-1 shrink-0 self-stretch rounded-full ${TILE_BG[r.color]} ${state.active ? "" : "opacity-40"}`} />
        <span className={`flex min-w-0 flex-col gap-0.5 ${state.active ? "" : "opacity-60"}`}>
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-text">{r.title}</span>
            {r.is_insistent && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-on-secondary">Insistant</span>
            )}
          </span>
          <span className="text-sm text-text-muted">{describeSchedule(r.schedule)}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className={state.active && state.next ? "font-medium text-text" : "text-text-muted"}>{status}</span>
            <span className="text-text-muted">{r.channels.map((c) => CHANNEL_LABELS[c]).join(" · ")}</span>
            {r.link && (
              <span className="min-w-0 truncate text-accent-text">
                {r.link.kind === "goal" ? "◎ Objectif" : "☐ Tâche"} : {r.link.title}
              </span>
            )}
          </span>
        </span>
      </button>
      <Switch
        checked={state.active}
        onChange={toggle}
        label={`${r.title} : ${state.active ? "actif" : "inactif"}`}
      />
    </li>
  );
}

// ---------------------------------------------------------------------------

function Suggestions({ ready, onError }: { ready: boolean; onError: (m: string | null) => void }) {
  const [pending, setPending] = useState<SuggestionKey | null>(null);
  const [, startTransition] = useTransition();
  const keys = Object.keys(SUGGESTIONS) as SuggestionKey[];

  return (
    <div className="rounded-card border border-dashed border-border bg-surface/60 p-5">
      <p className="text-sm text-text">Aucun rappel pour l&apos;instant. Commence en un clic :</p>
      <ul className="mt-3 flex flex-col gap-2">
        {keys.map((key) => {
          const s = SUGGESTIONS[key];
          const blocked = s.schedule.type === "monthly" && !ready;
          return (
            <li key={key}>
              <button
                type="button"
                disabled={pending !== null || blocked}
                title={blocked ? "Disponible après la mise à jour de la base" : undefined}
                onClick={() => {
                  setPending(key);
                  onError(null);
                  startTransition(async () => {
                    const r = await createSuggestion(key);
                    if (r.error) onError(r.error);
                    setPending(null);
                  });
                }}
                className="flex w-full items-center gap-3 rounded-field border border-border bg-surface px-4 py-3 text-left transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden className={`h-8 w-1 rounded-full ${TILE_BG[s.color]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-text">{s.title}</span>
                  <span className="block text-xs text-text-muted">{s.hint}</span>
                </span>
                <span className="text-sm font-medium text-accent-text">{pending === key ? "Ajout…" : "+ Ajouter"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
