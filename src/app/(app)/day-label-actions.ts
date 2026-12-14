"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";
import { isTileColor } from "@/lib/goals";
import type { DayLabel } from "@/types/database";
import { MAX_DAY_LABELS, MAX_LABEL_NAME, normalizeLabelName } from "@/lib/day-labels";

export type DayLabelResult = { error?: string; id?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";
const NAME_ERROR = `Nom : 1 à ${MAX_LABEL_NAME} caractères.`;

const isRealDate = (s: unknown): s is string =>
  typeof s === "string" && ISO_DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[day-labels:${scope}]`, error.code, error.message);
}

/** Puts a label on a day (replaces the previous one), or removes it with labelId = null. */
export async function setDayMark(date: string, labelId: string | null): Promise<DayLabelResult> {
  if (!isRealDate(date)) return { error: "Date invalide." };
  if (labelId !== null && !UUID.test(labelId)) return { error: "Étiquette invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { error } = labelId
    ? await supabase
        .from("day_marks")
        .upsert({ user_id: userId, date, label_id: labelId }, { onConflict: "user_id,date" })
    : await supabase.from("day_marks").delete().eq("user_id", userId).eq("date", date);
  if (error) {
    logDev("mark", error);
    // 23503: the label does not exist (deleted elsewhere) or is not hers (composite FK).
    return { error: userError(error.code === "23503" ? "Cette étiquette n'existe plus." : "L'étiquette n'a pas pu être enregistrée.", error) };
  }
  refresh();
  return {};
}

export async function createDayLabel(rawName: string, color: string): Promise<DayLabelResult> {
  const name = normalizeLabelName(rawName);
  if (!name) return { error: NAME_ERROR };
  if (!isTileColor(color)) return { error: "Couleur invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: last } = await supabase
    .from("day_labels")
    .select("position")
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("day_labels")
    .insert({ user_id: userId, name, color, position: (last?.position ?? -1) + 1 })
    .select("id")
    .single();
  if (error) {
    logDev("create", error);
    if (error.code === "23514" && /Maximum/.test(error.message)) return { error: `${MAX_DAY_LABELS} étiquettes maximum.` };
    return { error: userError("L'étiquette n'a pas pu être ajoutée.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateDayLabel(id: string, input: { name?: string; color?: string }): Promise<DayLabelResult> {
  if (!UUID.test(id)) return { error: "Étiquette invalide." };
  const patch: Partial<Pick<DayLabel, "name" | "color">> = {};
  if (input.name !== undefined) {
    const name = normalizeLabelName(input.name);
    if (!name) return { error: NAME_ERROR };
    patch.name = name;
  }
  if (input.color !== undefined) {
    if (!isTileColor(input.color)) return { error: "Couleur invalide." };
    patch.color = input.color;
  }
  if (!Object.keys(patch).length) return { id };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("day_labels").update(patch).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("update", error);
    return { error: userError("L'étiquette n'a pas pu être modifiée.", error) };
  }
  refresh();
  return { id };
}

/** Deleting a label also removes its marks (on delete cascade). */
export async function deleteDayLabel(id: string): Promise<DayLabelResult> {
  if (!UUID.test(id)) return { error: "Étiquette invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("day_labels").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("delete", error);
    return { error: userError("L'étiquette n'a pas pu être supprimée.", error) };
  }
  refresh();
  return {};
}
