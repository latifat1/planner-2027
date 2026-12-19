"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";
import { isTileColor } from "@/lib/goals";
import { safeTimezone } from "@/lib/dates";
import { CHANNEL_LABELS, DEFAULT_CHANNELS, NO_CHANNEL_ERROR, SUGGESTIONS, availableChannels, nextRunAt, parseSchedule, type SuggestionKey } from "@/lib/reminder-schedule";
import type { Profile, ReminderChannel, ReminderSchedule, TileColor } from "@/types/database";

export type ReminderActionResult = { error?: string; id?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+[1-9]\d{7,14}$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";
const NEEDS_MIGRATION = "Disponible après la mise à jour de la base (migration reminders).";
const PAST_ONCE = "Cette date est passée : choisis une date et une heure à venir.";

/** User + profile timezone + whether the reminders migration is applied. */
async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { supabase, userId: undefined, timezone: "", ready: false, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return {
    supabase,
    userId,
    timezone: safeTimezone(profile?.timezone),
    ready: !!profile && "insistent_enabled" in profile,
    profile,
  };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[reminders:${scope}]`, error.code, error.message);
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

// ===========================================================================
// Reminders
// ===========================================================================

export type ReminderInput = {
  title: string;
  color: string;
  schedule: unknown;
  channels: string[];
  /** "goal:<uuid>", "task:<uuid>" or "" */
  link: string;
  isInsistent: boolean;
};

type ValidReminder = {
  title: string;
  color: TileColor;
  schedule: ReminderSchedule;
  channels: ReminderChannel[];
  goal_id: string | null;
  task_id: string | null;
  is_insistent: boolean;
};

function validate(input: ReminderInput, ready: boolean): { error: string } | { value: ValidReminder } {
  const title = clean(input.title);
  if (!title) return { error: "Donne un titre à ton rappel." };
  if (title.length > 120) return { error: "Titre : 120 caractères maximum." };

  const schedule = parseSchedule(input.schedule);
  if (!schedule) return { error: "Fréquence invalide : vérifie les jours et l'heure." };
  if (schedule.type === "monthly" && !ready) return { error: NEEDS_MIGRATION };

  if (!Array.isArray(input.channels) || input.channels.some((c) => !Object.hasOwn(CHANNEL_LABELS, c))) {
    return { error: "Canal inconnu." };
  }
  // Channels not sent yet (push, WhatsApp…) are dropped: at least one real channel is required.
  const channels = availableChannels(input.channels);
  if (!channels.length) return { error: NO_CHANNEL_ERROR };

  let goal_id: string | null = null;
  let task_id: string | null = null;
  if (input.link) {
    const [kind, id] = input.link.split(":");
    if (!UUID.test(id ?? "") || (kind !== "goal" && kind !== "task")) return { error: "Lien invalide." };
    if (kind === "goal") goal_id = id;
    else task_id = id;
  }

  const color = isTileColor(input.color) ? input.color : "clay";
  return { value: { title, color, schedule, channels, goal_id, task_id, is_insistent: !!input.isInsistent } };
}

/** Columns that do not exist before the migration are left out. */
function row(v: ValidReminder, ready: boolean) {
  const { color, ...rest } = v;
  return ready ? { ...rest, color } : rest;
}

export async function createReminder(input: ReminderInput): Promise<ReminderActionResult> {
  const { supabase, userId, timezone, ready } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const v = validate(input, ready);
  if ("error" in v) return v;

  const next = nextRunAt(v.value.schedule, timezone);
  if (!next) return { error: PAST_ONCE };

  // Ownership of the linked goal/task: RLS + check_linked_ownership trigger.
  const { data, error } = await supabase
    .from("reminders")
    .insert({ ...row(v.value, ready), user_id: userId, is_active: true, next_run_at: next })
    .select("id")
    .single();
  if (error) {
    logDev("create", error);
    return { error: userError("Le rappel n'a pas pu être créé.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateReminder(id: string, input: ReminderInput): Promise<ReminderActionResult> {
  if (!UUID.test(id)) return { error: "Rappel introuvable." };
  const { supabase, userId, timezone, ready } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const v = validate(input, ready);
  if ("error" in v) return v;

  const { data: current } = await supabase
    .from("reminders")
    .select("is_active")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!current) return { error: "Rappel introuvable." };

  const next = current.is_active ? nextRunAt(v.value.schedule, timezone) : null;
  if (current.is_active && !next) return { error: PAST_ONCE };

  const { error } = await supabase
    .from("reminders")
    .update({ ...row(v.value, ready), next_run_at: next })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    logDev("update", error);
    return { error: userError("Le rappel n'a pas pu être modifié.", error) };
  }
  refresh();
  return { id };
}

export async function setReminderActive(id: string, active: boolean): Promise<ReminderActionResult> {
  if (!UUID.test(id)) return { error: "Rappel introuvable." };
  const { supabase, userId, timezone } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: current } = await supabase
    .from("reminders")
    .select("schedule")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!current) return { error: "Rappel introuvable." };

  // Reactivation: next run recomputed from now.
  const next = active ? nextRunAt(current.schedule, timezone) : null;
  if (active && !next) return { error: "Ce rappel est passé : modifie sa date pour le réactiver." };

  const { error } = await supabase
    .from("reminders")
    .update({ is_active: !!active, next_run_at: next })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    logDev("toggle", error);
    return { error: userError("Le rappel n'a pas pu être mis à jour.", error) };
  }
  refresh();
  return { id };
}

export async function deleteReminder(id: string): Promise<ReminderActionResult> {
  if (!UUID.test(id)) return { error: "Rappel introuvable." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("reminders").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("delete", error);
    return { error: userError("Le rappel n'a pas pu être supprimé.", error) };
  }
  refresh();
  return {};
}

/** One-click suggestion (empty list). */
export async function createSuggestion(key: string): Promise<ReminderActionResult> {
  if (!Object.hasOwn(SUGGESTIONS, key)) return { error: "Suggestion inconnue." };
  const s = SUGGESTIONS[key as SuggestionKey];
  return createReminder({
    title: s.title,
    color: s.color,
    schedule: s.schedule,
    channels: DEFAULT_CHANNELS,
    link: "",
    isInsistent: false,
  });
}

// ===========================================================================
// Insistent reminder settings (profiles)
// ===========================================================================

export type AlertSettingsInput = Partial<{
  insistentEnabled: boolean;
  smsDelay: number;
  callDelay: number;
  quietStart: string;
  quietEnd: string;
  maxCalls: number;
  phone: string;
  /** WhatsApp consent for the saved number (date recorded server-side). */
  whatsappConsent: boolean;
}>;

export async function saveAlertSettings(input: AlertSettingsInput): Promise<ReminderActionResult> {
  const { supabase, userId, ready, profile } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const update: Partial<Profile> = {};
  if ("phone" in input) {
    const phone = String(input.phone ?? "").replace(/[\s.\-()]/g, "");
    if (phone && !PHONE.test(phone)) {
      return { error: "Numéro au format international, ex. +225 07 00 00 00 00." };
    }
    update.phone = phone || null;
  }
  if (!ready && Object.keys(input).some((k) => k !== "phone")) return { error: NEEDS_MIGRATION };

  // WhatsApp consent: given for a number; removed with the number or when it changes.
  const sendingReady = !!profile && "whatsapp_consent" in profile;
  if (sendingReady) {
    const phoneAfter = "phone" in update ? update.phone : profile.phone;
    const phoneChanged = "phone" in update && update.phone !== profile.phone;
    if (input.whatsappConsent === true) {
      if (!phoneAfter) return { error: "Ajoute ton numéro pour accepter les rappels WhatsApp." };
      if (!profile.whatsapp_consent || phoneChanged) {
        update.whatsapp_consent = true;
        update.whatsapp_consent_at = new Date().toISOString();
      }
    } else if (input.whatsappConsent === false || (phoneChanged && profile.whatsapp_consent)) {
      update.whatsapp_consent = false;
      update.whatsapp_consent_at = null;
    }
  } else if ("whatsappConsent" in input) {
    return { error: "Disponible après la mise à jour de la base (migration reminder_sending)." };
  }

  if ("insistentEnabled" in input) update.insistent_enabled = !!input.insistentEnabled;
  if ("smsDelay" in input) {
    if (![5, 10, 15].includes(Number(input.smsDelay))) return { error: "Délai invalide." };
    update.sms_delay_min = Number(input.smsDelay);
  }
  if ("callDelay" in input) {
    if (![15, 30, 60].includes(Number(input.callDelay))) return { error: "Délai invalide." };
    update.call_delay_min = Number(input.callDelay);
  }
  if ("quietStart" in input || "quietEnd" in input) {
    const start = String(input.quietStart ?? "");
    const end = String(input.quietEnd ?? "");
    if (!TIME.test(start) || !TIME.test(end)) return { error: "Heures invalides." };
    if (start === end) return { error: "Le début et la fin de la plage doivent être différents." };
    update.quiet_start = start;
    update.quiet_end = end;
  }
  if ("maxCalls" in input) {
    const n = Number(input.maxCalls);
    if (!Number.isInteger(n) || n < 0 || n > 5) return { error: "Entre 0 et 5 appels par jour." };
    update.max_calls_per_day = n;
  }
  if (!Object.keys(update).length) return {};

  const { error } = await supabase.from("profiles").update(update).eq("id", userId);
  if (error) {
    logDev("settings", error);
    return { error: userError("Les réglages n'ont pas pu être enregistrés.", error) };
  }
  refresh();
  return {};
}

// ===========================================================================
// Test send (development only): calls the Edge Function "send-reminders"
// ===========================================================================

export type TestSendResult = { message: string; error?: boolean };

/** Sends the next active reminder by e-mail now (same template, link and delivery row as the cron). */
export async function sendTestReminder(): Promise<TestSendResult> {
  if (process.env.NODE_ENV !== "development") return { error: true, message: "Disponible en développement uniquement." };
  const appUrl = process.env.APP_URL;
  if (!appUrl) return { error: true, message: "APP_URL manquant dans .env.local (ex. http://localhost:3000)." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { error: true, message: SESSION_EXPIRED };
  // User verified above; the access token is forwarded so the function can check it again.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: true, message: SESSION_EXPIRED };

  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-reminders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        "content-type": "application/json",
      },
      body: JSON.stringify({ mode: "test", appUrl }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 404) return { error: true, message: "La fonction send-reminders n'est pas encore déployée." };
    const body = (await res.json().catch(() => null)) as { message?: unknown; error?: unknown; status?: unknown } | null;
    if (body && typeof body.message === "string") {
      return { message: body.message, error: body.status === "failed" || (body.error === true && !body.status) };
    }
    if (body && typeof body.error === "string") return { error: true, message: body.error };
    return { error: true, message: `Réponse inattendue de la fonction (${res.status}).` };
  } catch {
    return { error: true, message: "Fonction d'envoi injoignable." };
  }
}
