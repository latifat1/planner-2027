// Sending of due reminders (Edge Function "send-reminders"): claim, send per
// channel, record each delivery, advance next_run_at. Storage and Brevo are
// injected, so `npm test` runs the whole logic with fakes (no real send).
// Copied to supabase/functions/_shared by `npm run edge:sync`.
import { safeTimezone } from "./dates.ts";
import { nextRunAt } from "./reminder-schedule.ts";
import { buildReminderEmail, formatOccurrence } from "./reminder-email.ts";
import type { SendResult } from "./brevo.ts";
import type { ClaimedReminderRow, DeliveryStatus, ReminderChannel } from "../types/database.ts";

export const BATCH_SIZE = 50;
export const LOCK_SECONDS = 300;
export const CONCURRENCY = 5;
/** Retries after a failed send of an occurrence: 2 min, then 10 min later. */
export const RETRY_DELAYS_MIN = [2, 10];
export const MAX_RETRIES = RETRY_DELAYS_MIN.length;
export const MAX_TESTS_PER_HOUR = 5;

/** Channels this job actually handles ("push": not built yet, ignored). */
const SENDABLE: ReminderChannel[] = ["email", "whatsapp"];

export const SKIP_TEST_ADDRESS = "adresse de test";
export const UNCERTAIN_REASON = "Envoi interrompu après l'appel au fournisseur : statut inconnu, non renvoyé.";

export type DeliveryRow = { id: string; channel: ReminderChannel; status: DeliveryStatus; open_token: string };

export type DeliveryPatch = {
  status: DeliveryStatus;
  error?: string | null;
  provider_message_id?: string | null;
  sent_at?: string;
};

export type ReminderPatch = {
  next_run_at: string | null;
  is_active?: boolean;
  retry_count: number;
  locked_until: string | null;
};

export interface ReminderStore {
  claimDue(limit: number, lockSeconds: number): Promise<ClaimedReminderRow[]>;
  /** Non-test deliveries of one occurrence. */
  listDeliveries(reminderId: string, scheduledFor: string): Promise<DeliveryRow[]>;
  /** Inserts a "pending" row; null if one already exists for this occurrence and channel. */
  createDelivery(row: {
    reminder_id: string;
    user_id: string;
    channel: ReminderChannel;
    scheduled_for: string | null;
    is_test: boolean;
  }): Promise<DeliveryRow | null>;
  updateDelivery(id: string, patch: DeliveryPatch): Promise<void>;
  /** Applies the patch only if next_run_at is still `expectedNextRun`; always releases the lock. */
  finishReminder(id: string, expectedNextRun: string, patch: ReminderPatch): Promise<void>;
  countRecentTests(userId: string, sinceIso: string): Promise<number>;
  /** The user's next active reminder, shaped like a claimed row (test send). */
  nextReminderForTest(userId: string): Promise<ClaimedReminderRow | null>;
}

export type Senders = {
  whatsappEnabled: boolean;
  sendEmail(m: { to: string; subject: string; html: string; text: string; tags?: string[] }): Promise<SendResult>;
  sendWhatsApp(m: { to: string; params: Record<string, string> }): Promise<SendResult>;
};

export type DispatchOptions = { appUrl: string; now?: () => Date };

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Reserved / fictitious domains (RFC 2606 & 6761): never sent to. */
const RESERVED_DOMAIN = /(^|\.)(example\.(com|net|org)|test|example|invalid|localhost)$/i;

/** Why this e-mail must not be sent, or null. The test account never receives real e-mails. */
export function emailSkipReason(email: string | null, isTestAccount: boolean): string | null {
  if (isTestAccount) return SKIP_TEST_ADDRESS;
  if (!email) return "pas d'adresse e-mail";
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (!domain || RESERVED_DOMAIN.test(domain)) return SKIP_TEST_ADDRESS;
  return null;
}

export function whatsappSkipReason(r: ClaimedReminderRow, enabled: boolean): string | null {
  if (r.is_test_account) return SKIP_TEST_ADDRESS;
  if (!enabled) return "WhatsApp non configuré";
  if (!r.phone) return "pas de numéro";
  if (!r.whatsapp_consent) return "pas de consentement WhatsApp";
  return null;
}

/** "m***@domaine.fr" (shown in the app, never the full address in logs). */
export const maskEmail = (email: string) => {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 1)}***@${domain ?? ""}`;
};

/** Origin to put in e-mail links for a test send: the app's own, or a local / private-network dev URL. */
export function isAllowedAppUrl(candidate: unknown, configured: string): candidate is string {
  if (typeof candidate !== "string") return false;
  let u: URL;
  try {
    u = new URL(candidate);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  try {
    if (u.origin === new URL(configured).origin) return true;
  } catch {
    // invalid configured URL: only local addresses below
  }
  const h = u.hostname;
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h)
  );
}

const trimSlash = (s: string) => s.replace(/\/+$/, "");

function linkOf(r: ClaimedReminderRow) {
  if (r.task_title) return { kind: "task" as const, title: r.task_title };
  if (r.goal_title) return { kind: "goal" as const, title: r.goal_title };
  return null;
}

async function sendOn(
  channel: ReminderChannel,
  r: ClaimedReminderRow,
  occurrence: string,
  token: string,
  senders: Senders,
  opts: { appUrl: string; now: Date; isTest: boolean },
): Promise<{ skip: string } | SendResult> {
  const timeZone = safeTimezone(r.timezone);
  if (channel === "email") {
    const skip = emailSkipReason(r.email, r.is_test_account);
    if (skip) return { skip };
    const app = trimSlash(opts.appUrl);
    const mail = buildReminderEmail({
      title: r.title,
      occurrence,
      timeZone,
      link: linkOf(r),
      openUrl: `${app}/r/${token}`,
      settingsUrl: `${app}/rappels`,
      isTest: opts.isTest,
      now: opts.now,
    });
    return senders.sendEmail({ to: r.email!, ...mail, tags: [opts.isTest ? "rappel-test" : "rappel"] });
  }
  if (channel === "whatsapp") {
    const skip = whatsappSkipReason(r, senders.whatsappEnabled);
    if (skip) return { skip };
    return senders.sendWhatsApp({
      to: r.phone!,
      params: { titre: r.title, heure: formatOccurrence(occurrence, timeZone, opts.now) },
    });
  }
  return { skip: "canal non disponible" };
}

// ---------------------------------------------------------------------------
// Cron run
// ---------------------------------------------------------------------------

export type RunSummary = {
  claimed: number;
  sent: number;
  failed: number;
  skipped: number;
  uncertain: number;
  retried: number;
  /** Reminders whose processing threw (lock expires, next run takes over). */
  errors: number;
};

type Outcome = Record<DeliveryStatus | "retried", number>;

/** One claimed reminder: every chosen channel, then retry or advance. */
export async function processReminder(
  r: ClaimedReminderRow,
  store: ReminderStore,
  senders: Senders,
  opts: DispatchOptions,
): Promise<Outcome> {
  const clock = opts.now ?? (() => new Date());
  const out: Outcome = { pending: 0, sent: 0, failed: 0, skipped: 0, uncertain: 0, retried: 0 };
  const occurrence = r.next_run_at;
  const channels = [...new Set(r.channels)].filter((c) => SENDABLE.includes(c));
  const existing = channels.length ? await store.listDeliveries(r.id, occurrence) : [];
  let anyFailed = false;

  for (const channel of channels) {
    let row = existing.find((d) => d.channel === channel) ?? null;
    if (row) {
      if (row.status === "pending") {
        // A previous run stopped after (maybe) calling Brevo: never send twice.
        await store.updateDelivery(row.id, { status: "uncertain", error: UNCERTAIN_REASON });
        out.uncertain++;
        continue;
      }
      if (row.status !== "failed") continue; // sent / skipped / uncertain: done
      await store.updateDelivery(row.id, { status: "pending", error: null });
    } else {
      row = await store.createDelivery({
        reminder_id: r.id,
        user_id: r.user_id,
        channel,
        scheduled_for: occurrence,
        is_test: false,
      });
      if (!row) continue; // created meanwhile by another run
    }

    const res = await sendOn(channel, r, occurrence, row.open_token, senders, { appUrl: opts.appUrl, now: clock(), isTest: false });
    if ("skip" in res) {
      await store.updateDelivery(row.id, { status: "skipped", error: res.skip });
      out.skipped++;
    } else if (res.ok) {
      await store.updateDelivery(row.id, { status: "sent", error: null, provider_message_id: res.messageId, sent_at: clock().toISOString() });
      out.sent++;
    } else {
      await store.updateDelivery(row.id, { status: "failed", error: res.error });
      out.failed++;
      anyFailed = true;
    }
  }

  const now = clock();
  if (anyFailed && r.retry_count < MAX_RETRIES) {
    const delay = RETRY_DELAYS_MIN[r.retry_count] * 60_000;
    await store.finishReminder(r.id, occurrence, {
      next_run_at: occurrence,
      retry_count: r.retry_count + 1,
      locked_until: new Date(now.getTime() + delay).toISOString(),
    });
    out.retried++;
  } else {
    // Sent, skipped, or out of retries: next occurrence (a one-off is turned off).
    const next = nextRunAt(r.schedule, safeTimezone(r.timezone), now);
    await store.finishReminder(r.id, occurrence, {
      next_run_at: next,
      ...(next === null ? { is_active: false } : {}),
      retry_count: 0,
      locked_until: null,
    });
  }
  return out;
}

/** Cron entry point: claims due reminders and processes them, CONCURRENCY at a time. */
export async function processDue(store: ReminderStore, senders: Senders, opts: DispatchOptions): Promise<RunSummary> {
  const claimed = await store.claimDue(BATCH_SIZE, LOCK_SECONDS);
  const summary: RunSummary = { claimed: claimed.length, sent: 0, failed: 0, skipped: 0, uncertain: 0, retried: 0, errors: 0 };
  let i = 0;
  async function worker() {
    while (i < claimed.length) {
      const r = claimed[i++];
      try {
        const o = await processReminder(r, store, senders, opts);
        summary.sent += o.sent;
        summary.failed += o.failed;
        summary.skipped += o.skipped;
        summary.uncertain += o.uncertain;
        summary.retried += o.retried;
      } catch {
        summary.errors++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, claimed.length) }, worker));
  return summary;
}

// ---------------------------------------------------------------------------
// Test send ("M'envoyer un rappel test", development only)
// ---------------------------------------------------------------------------

export type TestResult = { status?: DeliveryStatus; message: string; error?: boolean };

/** Sends the user's next active reminder by e-mail now, without changing its schedule. */
export async function sendTest(
  userId: string,
  store: ReminderStore,
  senders: Senders,
  opts: DispatchOptions,
): Promise<TestResult> {
  const now = (opts.now ?? (() => new Date()))();
  const recent = await store.countRecentTests(userId, new Date(now.getTime() - 3_600_000).toISOString());
  if (recent >= MAX_TESTS_PER_HOUR) {
    return { error: true, message: `${MAX_TESTS_PER_HOUR} rappels test par heure maximum. Réessaie plus tard.` };
  }
  const r = await store.nextReminderForTest(userId);
  if (!r) return { error: true, message: "Crée d'abord un rappel actif." };

  const row = await store.createDelivery({ reminder_id: r.id, user_id: userId, channel: "email", scheduled_for: null, is_test: true });
  if (!row) return { error: true, message: "Le rappel test n'a pas pu être préparé." };

  const occurrence = r.next_run_at ?? now.toISOString();
  const res = await sendOn("email", r, occurrence, row.open_token, senders, { appUrl: opts.appUrl, now, isTest: true });
  if ("skip" in res) {
    await store.updateDelivery(row.id, { status: "skipped", error: res.skip });
    return { status: "skipped", message: `Non envoyé : ${res.skip}.` };
  }
  if (res.ok) {
    await store.updateDelivery(row.id, { status: "sent", error: null, provider_message_id: res.messageId, sent_at: now.toISOString() });
    return { status: "sent", message: `« ${r.title} » envoyé à ${maskEmail(r.email!)}.` };
  }
  await store.updateDelivery(row.id, { status: "failed", error: res.error });
  return { status: "failed", error: true, message: `Échec de l'envoi : ${res.error}` };
}
