// Edge Function "send-reminders" (Deno). Deployed with --no-verify-jwt: it checks
// callers itself. Two callers only:
//   * Supabase Cron, every minute when a reminder is due: header x-cron-secret.
//   * The "M'envoyer un rappel test" button (development): the signed-in user's
//     JWT, body { mode: "test", appUrl }; only for herself, 5 per hour.
// The logic lives in ../_shared (copies of src/lib, kept in sync by
// `npm run edge:sync`, checked by `npm test`).
import { createClient } from "@supabase/supabase-js";
import { createBrevo } from "../_shared/lib/brevo.ts";
import { createReminderStore } from "../_shared/lib/reminder-store.ts";
import { isAllowedAppUrl, processDue, sendTest } from "../_shared/lib/reminder-dispatch.ts";
import type { Database } from "../_shared/types/database.ts";

const REQUIRED = ["BREVO_API_KEY", "BREVO_SENDER_EMAIL", "BREVO_SENDER_NAME", "APP_URL", "CRON_SECRET"] as const;

const env = (name: string) => Deno.env.get(name) ?? "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

/** Constant-time string comparison (shared secret). */
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && b.length > 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  const missing = REQUIRED.filter((k) => !env(k));
  if (missing.length) return json({ error: `Secrets manquants : ${missing.join(", ")}` }, 500);

  const db = createClient<Database>(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const store = createReminderStore(db);
  const brevo = createBrevo({
    apiKey: env("BREVO_API_KEY"),
    senderEmail: env("BREVO_SENDER_EMAIL"),
    senderName: env("BREVO_SENDER_NAME"),
    whatsappSender: env("BREVO_WHATSAPP_SENDER") || null,
    whatsappTemplateId: env("BREVO_WHATSAPP_TEMPLATE_ID") || null,
  });
  const appUrl = env("APP_URL");
  const body = (await req.json().catch(() => ({}))) as { mode?: string; appUrl?: unknown };

  // --- Cron
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret !== null) {
    if (!sameSecret(cronSecret, env("CRON_SECRET"))) return json({ error: "Non autorisé." }, 401);
    try {
      const summary = await processDue(store, brevo, { appUrl });
      // Counts only: no address, title or key in the logs.
      if (summary.claimed) console.log("send-reminders", JSON.stringify(summary));
      return json(summary);
    } catch (err) {
      console.error("send-reminders: run failed", err instanceof Error ? err.message : "unknown");
      return json({ error: "Échec du passage." }, 500);
    }
  }

  // --- Test send by the signed-in user
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (body.mode !== "test" || !token) return json({ error: "Non autorisé." }, 401);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return json({ error: "Session invalide." }, 401);

  try {
    const result = await sendTest(data.user.id, store, brevo, {
      appUrl: isAllowedAppUrl(body.appUrl, appUrl) ? body.appUrl : appUrl,
    });
    return json(result, result.error && !result.status ? 400 : 200);
  } catch (err) {
    console.error("send-reminders: test failed", err instanceof Error ? err.message : "unknown");
    return json({ error: true, message: "Le rappel test n'a pas pu être envoyé." }, 500);
  }
});
