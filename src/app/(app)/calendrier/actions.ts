"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";
import { isTileColor } from "@/lib/goals";
import { FIRST_MONTH, LAST_MONTH, monthStart } from "@/lib/calendar";

export type CalendarActionResult = { error?: string; id?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";
const MIN_MONTH = monthStart(FIRST_MONTH);
const MAX_MONTH = monthStart(LAST_MONTH);

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[calendar:${scope}]`, error.code, error.message);
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const isRealDate = (s: string) => ISO_DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
/** "2027-01-01", within the navigable range. */
const isValidMonth = (s: string) => isRealDate(s) && s.endsWith("-01") && s >= MIN_MONTH && s <= MAX_MONTH;

// ===========================================================================
// Events (important dates)
// ===========================================================================

export type EventInput = { title: string; date: string; time: string; color: string; note: string };

function validateEvent(input: EventInput) {
  const title = clean(input.title);
  if (!title) return { error: "Donne un titre à cette date." } as const;
  if (title.length > 80) return { error: "Titre : 80 caractères maximum." } as const;
  if (!isRealDate(input.date)) return { error: "Date invalide." } as const;
  const time = clean(input.time);
  if (time && !TIME.test(time)) return { error: "Heure invalide." } as const;
  if (!isTileColor(input.color)) return { error: "Couleur invalide." } as const;
  const note = String(input.note ?? "").trim();
  if (note.length > 500) return { error: "Note : 500 caractères maximum." } as const;
  return {
    value: { title, date: input.date, time: time || null, color: input.color, note: note || null },
  } as const;
}

export async function createEvent(input: EventInput): Promise<CalendarActionResult> {
  const v = validateEvent(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { data, error } = await supabase
    .from("events")
    .insert({ ...v.value, user_id: userId })
    .select("id")
    .single();
  if (error) {
    logDev("event:create", error);
    return { error: userError("La date n'a pas pu être ajoutée.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateEvent(id: string, input: EventInput): Promise<CalendarActionResult> {
  if (!UUID.test(id)) return { error: "Date invalide." };
  const v = validateEvent(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("events").update(v.value).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("event:update", error);
    return { error: userError("La date n'a pas pu être modifiée.", error) };
  }
  refresh();
  return { id };
}

export async function deleteEvent(id: string): Promise<CalendarActionResult> {
  if (!UUID.test(id)) return { error: "Date invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("events").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("event:delete", error);
    return { error: userError("La date n'a pas pu être supprimée.", error) };
  }
  refresh();
  return {};
}

// ===========================================================================
// Month goals (max 5 per month, also enforced by a DB trigger)
// ===========================================================================

export async function addMonthGoal(month: string, rawTitle: string): Promise<CalendarActionResult> {
  if (!isValidMonth(month)) return { error: "Mois invalide." };
  const title = clean(rawTitle);
  if (!title) return { error: "Écris ton objectif." };
  if (title.length > 80) return { error: "80 caractères maximum." };

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: existing } = await supabase
    .from("month_goals")
    .select("position")
    .eq("user_id", userId)
    .eq("month", month);
  if ((existing?.length ?? 0) >= 5) return { error: "5 objectifs maximum par mois." };
  const used = new Set((existing ?? []).map((g) => g.position));
  const position = [0, 1, 2, 3, 4].find((p) => !used.has(p)) ?? 4;

  const { data, error } = await supabase
    .from("month_goals")
    .insert({ month, title, position, user_id: userId, is_done: false })
    .select("id")
    .single();
  if (error) {
    logDev("monthGoal:add", error);
    return { error: userError("L'objectif n'a pas pu être ajouté.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function toggleMonthGoal(id: string, isDone: boolean): Promise<CalendarActionResult> {
  if (!UUID.test(id) || typeof isDone !== "boolean") return { error: "Objectif invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase
    .from("month_goals")
    .update({ is_done: isDone })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    logDev("monthGoal:toggle", error);
    return { error: userError("L'objectif n'a pas pu être mis à jour.", error) };
  }
  refresh();
  return {};
}

export async function deleteMonthGoal(id: string): Promise<CalendarActionResult> {
  if (!UUID.test(id)) return { error: "Objectif invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("month_goals").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("monthGoal:delete", error);
    return { error: userError("L'objectif n'a pas pu être supprimé.", error) };
  }
  refresh();
  return {};
}

// ===========================================================================
// Month review (one per month, autosaved)
// ===========================================================================

export async function saveMonthReview(
  month: string,
  input: { bestWin: string; adjustment: string },
): Promise<CalendarActionResult> {
  if (!isValidMonth(month)) return { error: "Mois invalide." };
  const bestWin = String(input.bestWin ?? "").trim();
  const adjustment = String(input.adjustment ?? "").trim();
  if (bestWin.length > 1000 || adjustment.length > 1000) return { error: "1000 caractères maximum." };

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { error } = await supabase
    .from("month_reviews")
    .upsert(
      { user_id: userId, month, best_win: bestWin || null, adjustment: adjustment || null },
      { onConflict: "user_id,month" },
    );
  if (error) {
    logDev("review:save", error);
    return { error: userError("Le bilan n'a pas pu être enregistré.", error) };
  }
  // No refresh(): the text is already on screen; avoids resetting the fields while typing.
  return {};
}
