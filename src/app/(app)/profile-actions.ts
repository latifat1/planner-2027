"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { AVATAR_BUCKET } from "@/lib/profile";
import type { Profile } from "@/types/database";
import { userError } from "@/lib/errors";

export type ActionResult = { error?: string; value?: string | null };

/** Inline-editable profile fields and their max length. */
const EDITABLE_FIELDS = {
  first_name: 40,
  word_of_year: 40,
  intention: 200,
} as const;

export type EditableProfileField = keyof typeof EDITABLE_FIELDS;

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return { supabase, userId };
}

export async function updateProfileField(
  field: EditableProfileField,
  rawValue: string,
): Promise<ActionResult> {
  // Never trust the client: whitelist the column name.
  if (!Object.hasOwn(EDITABLE_FIELDS, field)) {
    return { error: "Ce champ ne peut pas être modifié." };
  }

  const value = String(rawValue ?? "").replace(/\s+/g, " ").trim();
  const max = EDITABLE_FIELDS[field];
  if (value.length > max) {
    return { error: `${max} caractères maximum.` };
  }

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: "Ta session a expiré. Reconnecte-toi." };

  const patch: Pick<Partial<Profile>, EditableProfileField> = { [field]: value || null };
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);

  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error(`[profile:update ${field}]`, error.code, error.message);
    }
    return { error: userError("L'enregistrement a échoué. Réessaie.", error) };
  }

  // Refresh server components that show this data (header, banner…).
  refresh();
  return { value: value || null };
}

/**
 * Stores the path of a freshly uploaded avatar, then removes the previous file.
 * The upload itself happens in the browser (Storage RLS restricts it to {user_id}/…).
 */
export async function saveAvatarPath(path: string): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: "Ta session a expiré. Reconnecte-toi." };

  const expected = new RegExp(`^${userId}/avatar-\\d+\\.(webp|jpg)$`);
  if (!expected.test(path)) {
    return { error: "Chemin de photo invalide." };
  }

  const { data: current } = await supabase
    .from("profiles")
    .select("photo_url")
    .eq("id", userId)
    .maybeSingle();

  const { error } = await supabase
    .from("profiles")
    .update({ photo_url: path })
    .eq("id", userId);

  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[profile:avatar]", error.code, error.message);
    }
    return { error: userError("La photo n'a pas pu être enregistrée. Réessaie.", error) };
  }

  // Remove the previous file only once the new one is saved.
  const previous = current?.photo_url;
  if (previous && previous !== path && previous.startsWith(`${userId}/`)) {
    const { error: removeError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .remove([previous]);
    if (removeError && process.env.NODE_ENV === "development") {
      console.error("[profile:avatar] old file not removed", removeError.message);
    }
  }

  refresh();
  return { value: path };
}
