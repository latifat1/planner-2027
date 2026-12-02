import { cache } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeTimezone } from "@/lib/dates";
import type { Profile } from "@/types/database";

export const AVATAR_BUCKET = "avatars";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export type Viewer = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  profile: Profile | null;
  timezone: string;
  /** Short-lived signed URL of the avatar, or null. */
  avatarUrl: string | null;
};

/**
 * Current user + profile, deduplicated per request with React `cache()`:
 * header, profile block and banner all call it but it runs once.
 * Redirects to /connexion if there is no valid session.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  // getClaims() reads Date.now(): stay out of prerendering (see CLAUDE.md).
  await connection();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/connexion");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  let avatarUrl: string | null = null;
  if (profile?.photo_url) {
    const { data: signed } = await supabase.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(profile.photo_url, SIGNED_URL_TTL_SECONDS);
    avatarUrl = signed?.signedUrl ?? null;
  }

  return {
    supabase,
    userId,
    profile,
    timezone: safeTimezone(profile?.timezone),
    avatarUrl,
  };
});
