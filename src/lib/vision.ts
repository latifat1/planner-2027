import { cache } from "react";
import { getViewer } from "@/lib/profile";
import { parseVideoUrl, videoThumbnail, type ParsedVideo } from "@/lib/video";
import type { Goal, TileColor, VisionItem, VisionItemType } from "@/types/database";

export const VISION_BUCKET = "vision";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** A vision_items row resolved for display (serializable → client components). */
export type VisionTile = {
  id: string;
  type: VisionItemType;
  /** Word / text shown on the tile (link: its title, note: its text). */
  word: string;
  color: TileColor | null;
  goalId: string | null;
  targetDate: string | null;
  /** Image to show: signed Storage URL (image) or YouTube thumbnail (video). */
  imageUrl: string | null;
  /** Raw media_url: Storage path (image), video URL, link URL. */
  mediaUrl: string | null;
  video: ParsedVideo | null;
  /** Layout in % of the 16:10 canvas, and stacking order. */
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
};

const isExternal = (url: string) => /^https?:\/\//i.test(url);

/**
 * All vision items of the current user, ordered by z_index then creation,
 * with private images signed in ONE createSignedUrls call.
 * Cached per request. Call after `await connection()` (CLAUDE.md rule).
 */
export const getVisionBoard = cache(async (): Promise<VisionTile[]> => {
  const { supabase, userId } = await getViewer();
  const { data } = await supabase
    .from("vision_items")
    .select("*")
    .eq("user_id", userId)
    .order("z_index", { ascending: true })
    .order("created_at", { ascending: true });

  const items: VisionItem[] = data ?? [];
  const paths = items
    .filter((i) => i.type === "image" && i.media_url && !isExternal(i.media_url))
    .map((i) => i.media_url as string);

  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await supabase.storage
      .from(VISION_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
    urls?.forEach((u) => u.path && u.signedUrl && signed.set(u.path, u.signedUrl));
  }

  return items.map((i) => {
    const video = i.type === "video" && i.media_url ? parseVideoUrl(i.media_url) : null;
    let imageUrl: string | null = null;
    if (i.type === "image" && i.media_url) {
      imageUrl = isExternal(i.media_url) ? i.media_url : (signed.get(i.media_url) ?? null);
    } else if (video) {
      imageUrl = videoThumbnail(video);
    }
    return {
      id: i.id,
      type: i.type,
      word: i.content?.trim() ?? "",
      color: i.color ?? null,
      goalId: i.goal_id,
      targetDate: i.target_date,
      imageUrl,
      mediaUrl: i.media_url,
      video,
      x: i.pos_x,
      y: i.pos_y,
      w: i.width,
      h: i.height,
      z: i.z_index,
    };
  });
});

export type GoalSummary = Pick<Goal, "id" | "area" | "title" | "progress" | "target_date">;

/** Goals of the current user (oldest first). Cached per request. */
export const getGoals = cache(async (): Promise<GoalSummary[]> => {
  const { supabase, userId } = await getViewer();
  const { data } = await supabase
    .from("goals")
    .select("id, area, title, progress, target_date")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  return data ?? [];
});

/** Default mosaic words (empty board, home banner). */
export const DEFAULT_WORDS = [
  "Travail",
  "Sport",
  "Argent",
  "Lecture",
  "Prière",
  "Meilleure version de moi",
];
