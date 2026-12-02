// Session freshness helpers, shared by the proxy (server) and the browser.
//
// Why: supabase-js only refreshes the access token when it has < 90s left
// according to the LOCAL clock. If the local clock is behind Supabase's by
// more than 90s (seen: 160s on a corporate NTP), there is a window after each
// expiry where requests are sent with a token Supabase already considers
// expired ("JWT expired" / "exp claim timestamp check failed").
// Refreshing 5 minutes early absorbs clock skew up to ~5 minutes.

import type { SupabaseClient } from "@supabase/supabase-js";

export const REFRESH_MARGIN_MS = 5 * 60 * 1000;

/** True when a token expiring at `expSeconds` should be refreshed now. */
export function shouldRefresh(expSeconds: number | undefined | null, now = Date.now()): boolean {
  return typeof expSeconds === "number" && expSeconds * 1000 - now < REFRESH_MARGIN_MS;
}

/** Browser: refresh the session first if the token is close to expiry. */
export async function ensureFreshSession(supabase: SupabaseClient) {
  const { data } = await supabase.auth.getSession();
  if (data.session && shouldRefresh(data.session.expires_at)) {
    await supabase.auth.refreshSession();
  }
}

/** Recognizes expired-token errors from PostgREST and Storage. */
export function isJwtExpiredError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === "PGRST303" || /jwt expired|"exp" claim/i.test(error.message ?? "");
}
