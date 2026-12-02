"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isGoalArea, isTileColor } from "@/lib/goals";
import { parseVideoUrl, videoUrlError } from "@/lib/video";
import { VISION_BUCKET } from "@/lib/vision";
import { userError } from "@/lib/errors";
import { clampRect, findFreeSlot, isValidRect, mosaicLayout } from "@/lib/vision-layout";
import type { TileColor, VisionItemType } from "@/types/database";

export type ActionResult = { error?: string; id?: string; progress?: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[vision:${scope}]`, error.code, error.message);
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** "" → null; validates YYYY-MM-DD and that it is a real date. */
function parseDate(v: unknown): { value: string | null } | { error: string } {
  const s = clean(v);
  if (!s) return { value: null };
  if (!ISO_DATE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) {
    return { error: "Date invalide." };
  }
  return { value: s };
}

function parseOptionalUuid(v: unknown): { value: string | null } | { error: string } {
  const s = clean(v);
  if (!s) return { value: null };
  return UUID.test(s) ? { value: s } : { error: "Objectif invalide." };
}

function parseHttpUrl(v: unknown): string | null {
  try {
    const url = new URL(clean(v));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// ===========================================================================
// Goals
// ===========================================================================

export type GoalInput = { area: string; title: string; targetDate: string };

function validateGoal(input: GoalInput) {
  if (!isGoalArea(input.area)) return { error: "Choisis un domaine." } as const;
  const title = clean(input.title);
  if (!title) return { error: "Donne un titre à ton objectif." } as const;
  if (title.length > 80) return { error: "Titre : 80 caractères maximum." } as const;
  const date = parseDate(input.targetDate);
  if ("error" in date) return date;
  return { value: { area: input.area, title, target_date: date.value } } as const;
}

export async function createGoal(input: GoalInput): Promise<ActionResult> {
  const v = validateGoal(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("goals")
    .insert({ ...v.value, user_id: userId, progress: 0 })
    .select("id")
    .single();
  if (error) {
    logDev("goal:create", error);
    return { error: userError("L'objectif n'a pas pu être créé.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateGoal(id: string, input: GoalInput): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Objectif invalide." };
  const v = validateGoal(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { error } = await supabase.from("goals").update(v.value).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("goal:update", error);
    return { error: userError("L'objectif n'a pas pu être modifié.", error) };
  }
  refresh();
  return { id };
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Objectif invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  // Linked vision items / tasks / reminders keep existing (FK: on delete set null).
  const { error } = await supabase.from("goals").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("goal:delete", error);
    return { error: userError("L'objectif n'a pas pu être supprimé.", error) };
  }
  refresh();
  return {};
}

/** "+ Étape franchie": +10 %, capped at 100. */
export async function stepGoal(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Objectif invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: goal } = await supabase
    .from("goals")
    .select("progress")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!goal) return { error: "Objectif introuvable." };

  const progress = Math.min(100, goal.progress + 10);
  const { error } = await supabase.from("goals").update({ progress }).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("goal:step", error);
    return { error: userError("La progression n'a pas pu être enregistrée.", error) };
  }
  refresh();
  return { progress };
}

// ===========================================================================
// Vision items
// ===========================================================================

export type VisionItemInput = {
  type: VisionItemType;
  /** Word / text / link title. */
  content: string;
  /** Video or link URL. */
  url?: string;
  /** Storage path of an uploaded image: {user_id}/{uuid}.{ext}. */
  storagePath?: string;
  color?: string;
  goalId?: string;
  targetDate?: string;
};

const WORD_MAX = 60;
const NOTE_MAX = 140;

function validateItem(input: VisionItemInput, userId: string, isCreate: boolean) {
  const content = clean(input.content);
  const date = parseDate(input.targetDate);
  if ("error" in date) return date;
  const goal = parseOptionalUuid(input.goalId);
  if ("error" in goal) return goal;

  let color: TileColor | null = null;
  if (input.color) {
    if (!isTileColor(input.color)) return { error: "Couleur invalide." };
    color = input.color;
  }

  let media_url: string | null | undefined; // undefined = unchanged
  switch (input.type) {
    case "image": {
      if (content.length > WORD_MAX) return { error: `Mot : ${WORD_MAX} caractères maximum.` };
      if (input.storagePath) {
        const expected = new RegExp(`^${userId}/[0-9a-f-]{36}\\.(webp|jpg)$`, "i");
        if (!expected.test(input.storagePath)) return { error: "Chemin d'image invalide." };
        media_url = input.storagePath;
      } else if (isCreate) {
        return { error: "Choisis une image." };
      }
      break;
    }
    case "video": {
      if (content.length > WORD_MAX) return { error: `Mot : ${WORD_MAX} caractères maximum.` };
      const url = clean(input.url);
      const err = videoUrlError(url);
      if (err) return { error: err };
      media_url = parseVideoUrl(url) ? url : null;
      break;
    }
    case "link": {
      if (!content) return { error: "Donne un titre à ton lien." };
      if (content.length > WORD_MAX) return { error: `Titre : ${WORD_MAX} caractères maximum.` };
      const url = parseHttpUrl(input.url);
      if (!url) return { error: "Colle une adresse web valide (https://…)." };
      media_url = url;
      break;
    }
    case "note": {
      if (!content) return { error: "Écris le texte de ta note." };
      if (content.length > NOTE_MAX) return { error: `Note : ${NOTE_MAX} caractères maximum.` };
      media_url = null;
      break;
    }
    default:
      return { error: "Type d'élément invalide." };
  }

  return {
    value: {
      content: content || null,
      color,
      goal_id: goal.value,
      target_date: date.value,
      ...(media_url !== undefined ? { media_url } : {}),
    },
  };
}

export async function createVisionItem(input: VisionItemInput): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const v = validateItem(input, userId, true);
  if ("error" in v) return { error: v.error };

  // Place it in a free spot (no overlap) and on top of the stack.
  const { data: existing } = await supabase
    .from("vision_items")
    .select("pos_x, pos_y, width, height, z_index")
    .eq("user_id", userId);
  const rects = (existing ?? []).map((r) => ({ x: r.pos_x, y: r.pos_y, w: r.width, h: r.height }));
  const slot = findFreeSlot(rects);
  const topZ = Math.max(0, ...(existing ?? []).map((r) => r.z_index));

  const { data, error } = await supabase
    .from("vision_items")
    .insert({
      ...v.value,
      type: input.type,
      user_id: userId,
      pos_x: slot.x,
      pos_y: slot.y,
      width: slot.w,
      height: slot.h,
      z_index: topZ + 1,
    })
    .select("id")
    .single();

  if (error) {
    logDev("item:create", error);
    return { error: userError("L'élément n'a pas pu être ajouté.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateVisionItem(id: string, input: VisionItemInput): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Élément invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: current } = await supabase
    .from("vision_items")
    .select("type, media_url")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!current) return { error: "Élément introuvable." };

  // The type never changes on edit.
  const v = validateItem({ ...input, type: current.type }, userId, false);
  if ("error" in v) return { error: v.error };

  const { error } = await supabase
    .from("vision_items")
    .update(v.value)
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    logDev("item:update", error);
    return { error: userError("L'élément n'a pas pu être modifié.", error) };
  }

  // Image replaced: remove the previous file once the row points to the new one.
  const old = current.media_url;
  if (current.type === "image" && v.value.media_url && old && old !== v.value.media_url) {
    await removeOwnFile(supabase, userId, old);
  }

  refresh();
  return { id };
}

export async function deleteVisionItem(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Élément invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: deleted, error } = await supabase
    .from("vision_items")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("type, media_url")
    .maybeSingle();
  if (error || !deleted) {
    if (error) logDev("item:delete", error);
    return { error: userError("L'élément n'a pas pu être supprimé.", error) };
  }

  if (deleted.type === "image" && deleted.media_url) {
    await removeOwnFile(supabase, userId, deleted.media_url);
  }
  refresh();
  return {};
}

// ===========================================================================
// Free canvas layout (% of a 16:10 canvas)
// ===========================================================================

export type LayoutInput = { x: number; y: number; w: number; h: number; z: number };

/** Saves position, size and stacking order at the end of a drag/resize/keyboard move. */
export async function updateItemLayout(id: string, input: LayoutInput): Promise<ActionResult> {
  if (!UUID.test(id)) return { error: "Élément invalide." };
  const z = Number(input?.z);
  if (!Number.isInteger(z) || z < 0 || z > 1_000_000) return { error: "Position invalide." };
  const rect = clampRect({ x: Number(input.x), y: Number(input.y), w: Number(input.w), h: Number(input.h) });
  if (!isValidRect(rect)) return { error: "Position invalide." };

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("vision_items")
    .update({ pos_x: rect.x, pos_y: rect.y, width: rect.w, height: rect.h, z_index: z })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) {
    if (error) logDev("item:layout", error);
    return { error: userError("La position n'a pas pu être enregistrée.", error) };
  }
  refresh();
  return { id };
}

/** "Modèle mosaïque": non-overlapping layout for all items, in z order. */
export async function applyMosaicLayout(): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: items, error: readError } = await supabase
    .from("vision_items")
    .select("id")
    .eq("user_id", userId)
    .order("z_index", { ascending: true })
    .order("created_at", { ascending: true });
  if (readError || !items) {
    if (readError) logDev("mosaic:read", readError);
    return { error: userError("La mosaïque n'a pas pu être appliquée.", readError) };
  }

  const layout = mosaicLayout(items.length);
  const results = await Promise.all(
    items.map((item, i) =>
      supabase
        .from("vision_items")
        .update({
          pos_x: layout[i].x,
          pos_y: layout[i].y,
          width: layout[i].w,
          height: layout[i].h,
          z_index: i + 1, // renumber 1..n
        })
        .eq("id", item.id)
        .eq("user_id", userId),
    ),
  );
  const failed = results.find((r) => r.error)?.error;
  refresh();
  if (failed) {
    logDev("mosaic:update", failed);
    return { error: userError("La mosaïque n'a été appliquée qu'en partie. Réessaie.", failed) };
  }
  return {};
}

async function removeOwnFile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  path: string,
) {
  if (!path.startsWith(`${userId}/`)) return; // external URL or foreign path: never touch
  const { error } = await supabase.storage.from(VISION_BUCKET).remove([path]);
  if (error) logDev("file:remove", error);
}
