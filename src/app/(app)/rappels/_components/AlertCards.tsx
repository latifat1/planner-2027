"use client";

import { useId, useState, useTransition } from "react";
import type { AlertSettings } from "@/lib/reminders";
import { saveAlertSettings, sendTestReminder, type AlertSettingsInput, type TestSendResult } from "../actions";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { Field, Select, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";

const eyebrow = "font-sans text-xs font-semibold tracking-[0.18em] text-accent-text uppercase";
const MIGRATION_NOTE = "Réglages disponibles après la mise à jour de la base (migration reminders).";

/** "22:00" → "22h", "07:30" → "7h30" */
const hour = (t: string) => `${Number(t.slice(0, 2))}h${t.slice(3, 5) === "00" ? "" : t.slice(3, 5)}`;

// ---------------------------------------------------------------------------
// Comment me prévenir
// ---------------------------------------------------------------------------

export function ChannelsCard() {
  const channels = [
    { name: "E-mail", status: "Disponible", on: true },
    { name: "Notification", status: "Bientôt disponible", on: false },
    { name: "WhatsApp", status: "Bientôt disponible", on: false },
  ];
  return (
    <section aria-labelledby="channels-title" className="rounded-card border border-border bg-surface p-5">
      <h2 id="channels-title" className={eyebrow}>Comment me prévenir</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {channels.map((c) => (
          <li
            key={c.name}
            className={`flex items-baseline justify-between gap-2 rounded-field border px-4 py-3 sm:block ${
              c.on ? "border-text bg-surface-muted" : "border-border bg-surface"
            }`}
          >
            <p className={`text-sm font-semibold ${c.on ? "text-text" : "text-text/80"}`}>{c.name}</p>
            <p className="text-xs text-text-muted sm:mt-0.5">{c.status}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-text-muted">
        Tes rappels partent par e-mail à l&apos;heure prévue. Les notifications et WhatsApp arrivent bientôt.
      </p>
      {process.env.NODE_ENV === "development" && <TestSendButton />}
    </section>
  );
}

/** Development only: sends the next active reminder by e-mail right now (real pipeline). */
function TestSendButton() {
  const [result, setResult] = useState<TestSendResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-dashed border-border pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setResult(null);
              setResult(await sendTestReminder());
            })
          }
        >
          {pending ? "Envoi…" : "M'envoyer un rappel test"}
        </Button>
        <span className="text-[11px] font-medium tracking-wide text-text-muted uppercase">Développement</span>
      </div>
      {result && (
        <p role={result.error ? "alert" : "status"} className={`text-sm ${result.error ? "text-accent-text" : "text-text"}`}>
          {result.message}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rappel insistant
// ---------------------------------------------------------------------------

function DelayPills({
  label,
  values,
  value,
  onChange,
  disabled,
  dark,
}: {
  label: string;
  values: number[];
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
  dark?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1.5">
      {values.map((v) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(v)}
            className={`rounded-full px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition disabled:cursor-not-allowed ${
              dark
                ? on
                  ? "bg-surface text-text"
                  : "bg-on-accent/20 text-on-accent hover:bg-on-accent/30"
                : on
                  ? "bg-secondary text-on-secondary"
                  : "bg-surface text-text hover:bg-surface/70"
            }`}
          >
            {v} min
          </button>
        );
      })}
    </div>
  );
}

const SoonBadge = ({ dark }: { dark?: boolean }) => (
  <span
    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
      dark ? "bg-on-accent/20 text-on-accent" : "bg-surface text-text-muted"
    }`}
  >
    Bientôt · Premium
  </span>
);

export function InsistentCard({ settings: initial, ready }: { settings: AlertSettings; ready: boolean }) {
  // Local copy for immediate feedback; resynced when the server sends new values.
  const [settings, setSettings] = useState(initial);
  const [last, setLast] = useState(initial);
  if (initial !== last) {
    setLast(initial);
    setSettings(initial);
  }
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [, startTransition] = useTransition();

  function save(patch: Partial<AlertSettings>, input: AlertSettingsInput) {
    const before = settings;
    setSettings({ ...settings, ...patch });
    setError(undefined);
    startTransition(async () => {
      const r = await saveAlertSettings(input);
      if (r.error) {
        setSettings(before);
        setError(r.error);
      }
    });
  }

  const off = !settings.insistentEnabled;
  const chip = "rounded-full bg-surface-muted px-3 py-1.5 text-xs text-text transition hover:bg-border";

  return (
    <section aria-labelledby="insistent-title" className="rounded-card border border-text bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="insistent-title" className={eyebrow}>Rappel insistant</h2>
          <p className="mt-1 text-sm text-text">Si je n&apos;ouvre pas la notification, Planner insiste jusqu&apos;à l&apos;appel.</p>
        </div>
        <Switch
          checked={settings.insistentEnabled}
          disabled={!ready}
          label="Activer les rappels insistants"
          onChange={(v) => save({ insistentEnabled: v }, { insistentEnabled: v })}
        />
      </div>

      <ol className={`mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-1 ${off ? "opacity-50" : ""}`}>
        <li className="rounded-field bg-surface-muted p-3.5 lg:flex lg:items-center lg:justify-between lg:gap-3">
          <div>
            <p className="text-xs font-medium text-text-muted">Étape 1</p>
            <p className="mt-1 font-semibold text-text">Notification</p>
          </div>
          <p className="mt-1 text-sm text-text-muted lg:mt-0">À l&apos;heure prévue</p>
        </li>
        <li className="flex flex-col gap-2.5 rounded-field bg-surface-muted p-3.5">
          <div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-text-muted">
              Étape 2 · si non ouverte <SoonBadge />
            </p>
            <p className="mt-1 font-semibold text-text">WhatsApp / SMS</p>
          </div>
          <DelayPills
            label="Délai avant WhatsApp / SMS"
            values={[5, 10, 15]}
            value={settings.smsDelay}
            disabled={!ready || off}
            onChange={(v) => save({ smsDelay: v }, { smsDelay: v })}
          />
        </li>
        <li className="flex flex-col gap-2.5 rounded-field bg-accent p-3.5 text-on-accent">
          <div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-on-accent/85">
              Étape 3 · toujours rien <SoonBadge dark />
            </p>
            <p className="mt-1 font-semibold">Appel vocal auto</p>
          </div>
          <DelayPills
            dark
            label="Délai avant l'appel"
            values={[15, 30, 60]}
            value={settings.callDelay}
            disabled={!ready || off}
            onChange={(v) => save({ callDelay: v }, { callDelay: v })}
          />
        </li>
      </ol>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={chip} onClick={() => setEditing(true)}>
          Pas d&apos;appel de {hour(settings.quietStart)} à {hour(settings.quietEnd)}
        </button>
        <button type="button" className={chip} onClick={() => setEditing(true)}>
          {settings.maxCalls === 0
            ? "Aucun appel"
            : `${settings.maxCalls} appel${settings.maxCalls > 1 ? "s" : ""} max par jour`}
        </button>
        <button type="button" className={chip} onClick={() => setEditing(true)}>
          {settings.phone ? `Numéro : ${settings.phone}` : "+ Ajouter mon numéro"}
        </button>
        {settings.phone && (
          <button type="button" className={chip} onClick={() => setEditing(true)}>
            {settings.whatsappConsent ? "WhatsApp : accord donné" : "WhatsApp : pas d'accord"}
          </button>
        )}
      </div>

      {!ready && <p className="mt-3 text-xs text-text-muted">{MIGRATION_NOTE}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-accent-text">{error}</p>}

      <Sheet open={editing} onClose={() => setEditing(false)} title="Réglages de l'appel">
        {editing && (
          <CallSettingsForm
            settings={settings}
            ready={ready}
            onDone={(patch) => {
              if (patch) setSettings((s) => ({ ...s, ...patch }));
              setEditing(false);
            }}
          />
        )}
      </Sheet>
    </section>
  );
}

function CallSettingsForm({
  settings,
  ready,
  onDone,
}: {
  settings: AlertSettings;
  ready: boolean;
  onDone: (saved?: Partial<AlertSettings>) => void;
}) {
  const id = useId();
  const [quietStart, setQuietStart] = useState(settings.quietStart);
  const [quietEnd, setQuietEnd] = useState(settings.quietEnd);
  const [maxCalls, setMaxCalls] = useState(settings.maxCalls);
  const [phone, setPhone] = useState(settings.phone ?? "");
  const [consent, setConsent] = useState(settings.whatsappConsent);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const input: AlertSettingsInput = ready ? { quietStart, quietEnd, maxCalls, phone } : { phone };
        if (consent !== settings.whatsappConsent) input.whatsappConsent = consent;
        startTransition(async () => {
          const r = await saveAlertSettings(input);
          if (r.error) return setError(r.error);
          const normalized = phone.replace(/[\s.\-()]/g, "") || null;
          const phoneChanged = normalized !== settings.phone;
          const keep = consent && !!normalized;
          const whatsapp = {
            whatsappConsent: keep,
            whatsappConsentAt: keep ? (settings.whatsappConsent && !phoneChanged ? settings.whatsappConsentAt : new Date().toISOString()) : null,
          };
          onDone(ready ? { quietStart, quietEnd, maxCalls, phone: normalized, ...whatsapp } : { phone: normalized, ...whatsapp });
        });
      }}
    >
      <FormMessage error={error} />
      {!ready && <p className="text-sm text-text-muted">{MIGRATION_NOTE}</p>}

      <fieldset disabled={!ready} className="flex flex-col gap-2 disabled:opacity-50">
        <legend className="mb-2 text-sm font-medium text-text">Pas d&apos;appel entre</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Début" htmlFor={`${id}-qs`}>
            <input id={`${id}-qs`} type="time" required value={quietStart} onChange={(e) => setQuietStart(e.target.value)} className={fieldClasses} />
          </Field>
          <Field label="Fin" htmlFor={`${id}-qe`}>
            <input id={`${id}-qe`} type="time" required value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} className={fieldClasses} />
          </Field>
        </div>
      </fieldset>

      <Field label="Appels maximum par jour" htmlFor={`${id}-max`}>
        <Select id={`${id}-max`} disabled={!ready} value={maxCalls} onChange={(e) => setMaxCalls(Number(e.target.value))}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>{n === 0 ? "Aucun appel" : `${n} appel${n > 1 ? "s" : ""}`}</option>
          ))}
        </Select>
      </Field>

      <Field
        label="Numéro de téléphone"
        htmlFor={`${id}-phone`}
        hint="Format international (ex. +225 07 00 00 00 00). Il n'est pas encore vérifié."
      >
        <input
          id={`${id}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+225 07 00 00 00 00"
          className={fieldClasses}
        />
      </Field>

      <label className="flex items-start gap-3 text-sm text-text">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-accent"
        />
        <span>
          J&apos;accepte de recevoir mes rappels par WhatsApp sur ce numéro.
          <span className="mt-0.5 block text-xs text-text-muted">
            {settings.whatsappConsent && settings.whatsappConsentAt && consent
              ? `Accord donné le ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(settings.whatsappConsentAt))}. `
              : ""}
            Sans cet accord, aucun message WhatsApp n&apos;est envoyé. Tu peux le retirer à tout moment.
          </span>
        </span>
      </label>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
        <Button type="button" variant="secondary" onClick={() => onDone()}>Annuler</Button>
      </div>
    </form>
  );
}
