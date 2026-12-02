// User-facing error messages. In development, append the real error so it
// shows up in the panel instead of only a generic French message.

import { isJwtExpiredError } from "@/lib/supabase/session";

type ErrorLike = { code?: string; message?: string; statusCode?: string | number } | null | undefined;

const SESSION_EXPIRED = "Ta session a expiré. Recharge la page puis réessaie.";

export function userError(generic: string, error: ErrorLike): string {
  const base = isJwtExpiredError(error) ? SESSION_EXPIRED : generic;
  if (process.env.NODE_ENV !== "development" || !error) return base;
  const code = error.code ?? error.statusCode;
  return `${base} [dev : ${code ? `${code} · ` : ""}${error.message ?? String(error)}]`;
}
