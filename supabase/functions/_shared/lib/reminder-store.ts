// ReminderStore backed by Supabase with the SERVICE ROLE client (bypasses RLS).
// Only used by the Edge Function "send-reminders" (copied by `npm run edge:sync`);
// never import it from the Next.js app.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClaimedReminderRow, Database, ReminderChannel } from "../types/database.ts";
import type { DeliveryRow, ReminderStore } from "./reminder-dispatch.ts";

type Db = SupabaseClient<Database>;

const fail = (scope: string, error: { message: string }) => new Error(`${scope}: ${error.message}`);

export function createReminderStore(db: Db): ReminderStore {
  return {
    async claimDue(limit, lockSeconds) {
      const { data, error } = await db.rpc("claim_due_reminders", { p_limit: limit, p_lock_seconds: lockSeconds });
      if (error) throw fail("claim", error);
      return (data ?? []) as ClaimedReminderRow[];
    },

    async listDeliveries(reminderId, scheduledFor) {
      const { data, error } = await db
        .from("reminder_deliveries")
        .select("id, channel, status, open_token")
        .eq("reminder_id", reminderId)
        .eq("scheduled_for", scheduledFor)
        .eq("is_test", false);
      if (error) throw fail("deliveries", error);
      return (data ?? []) as DeliveryRow[];
    },

    async createDelivery(row) {
      const { data, error } = await db
        .from("reminder_deliveries")
        .insert({ ...row, status: "pending" })
        .select("id, channel, status, open_token")
        .single();
      if (error) {
        if (error.code === "23505") return null; // unique occurrence index
        throw fail("delivery insert", error);
      }
      return data as DeliveryRow;
    },

    async updateDelivery(id, patch) {
      const { error } = await db.from("reminder_deliveries").update(patch).eq("id", id);
      if (error) throw fail("delivery update", error);
    },

    async finishReminder(id, expectedNextRun, patch) {
      const { data, error } = await db
        .from("reminders")
        .update(patch)
        .eq("id", id)
        .eq("next_run_at", expectedNextRun)
        .select("id");
      if (error) throw fail("reminder update", error);
      if (!data?.length) {
        // Edited meanwhile (new schedule): keep the user's next_run_at, just release.
        const { error: e2 } = await db.from("reminders").update({ locked_until: null, retry_count: 0 }).eq("id", id);
        if (e2) throw fail("reminder release", e2);
      }
    },

    async countRecentTests(userId, sinceIso) {
      const { count, error } = await db
        .from("reminder_deliveries")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_test", true)
        .gte("created_at", sinceIso);
      if (error) throw fail("tests count", error);
      return count ?? 0;
    },

    async nextReminderForTest(userId) {
      const { data: r, error } = await db
        .from("reminders")
        .select("id, user_id, title, schedule, channels, next_run_at, retry_count, goal_id, task_id")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("next_run_at", { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      if (error) throw fail("test reminder", error);
      if (!r) return null;

      const [goal, task, profile, user] = await Promise.all([
        r.goal_id ? db.from("goals").select("title").eq("id", r.goal_id).maybeSingle() : null,
        r.task_id ? db.from("tasks").select("title, due_date").eq("id", r.task_id).maybeSingle() : null,
        db.from("profiles").select("timezone, phone, whatsapp_consent, is_test_account").eq("id", userId).maybeSingle(),
        db.auth.admin.getUserById(userId),
      ]);
      const p = profile.data;
      return {
        id: r.id,
        user_id: r.user_id,
        title: r.title,
        schedule: r.schedule,
        channels: r.channels as ReminderChannel[],
        next_run_at: r.next_run_at ?? new Date().toISOString(),
        retry_count: r.retry_count,
        goal_title: goal?.data?.title ?? null,
        task_title: task?.data?.title ?? null,
        task_due_date: task?.data?.due_date ?? null,
        email: user.data.user?.email ?? null,
        timezone: p?.timezone ?? "Africa/Abidjan",
        phone: p?.phone ?? null,
        whatsapp_consent: p?.whatsapp_consent ?? false,
        is_test_account: p?.is_test_account ?? false,
      };
    },
  };
}
