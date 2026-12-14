import { cache } from "react";
import { getViewer } from "@/lib/profile";
import { getGoals } from "@/lib/vision";
import { isTileColor } from "@/lib/goals";
import { nextRunAt } from "@/lib/reminder-schedule";
import type { Reminder, ReminderSchedule, TileColor } from "@/types/database";

// Server-only module (Supabase). Client code imports @/lib/reminder-schedule.

export type ReminderView = Pick<
  Reminder,
  "id" | "title" | "channels" | "is_insistent" | "is_active" | "goal_id" | "task_id"
> & {
  schedule: ReminderSchedule;
  color: TileColor;
  /** Next send, recomputed from the schedule (null: inactive or past one-off). */
  nextRun: string | null;
  link: { kind: "goal" | "task"; title: string } | null;
};

export type AlertSettings = {
  insistentEnabled: boolean;
  smsDelay: number;
  callDelay: number;
  /** "HH:MM" */
  quietStart: string;
  quietEnd: string;
  maxCalls: number;
  phone: string | null;
  whatsappConsent: boolean;
  /** ISO date of the consent, null without consent. */
  whatsappConsentAt: string | null;
};

export type RemindersData = {
  reminders: ReminderView[];
  goals: { id: string; title: string }[];
  /** Tasks a reminder can be linked to: open ones + those already linked. */
  tasks: { id: string; title: string; due_date: string | null }[];
  settings: AlertSettings;
  /** False until migration 20261208000000_reminders (color, monthly, settings). */
  ready: boolean;
  timezone: string;
};

/** Everything shown on /rappels. Call after `await connection()` (CLAUDE.md rule). */
export async function getRemindersData(): Promise<RemindersData> {
  const { supabase, userId, profile, timezone } = await getViewer();
  const [remindersRes, goals, tasksRes] = await Promise.all([
    supabase.from("reminders").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    getGoals(),
    supabase
      .from("tasks")
      .select("id, title, due_date, is_done")
      .eq("user_id", userId)
      .eq("is_done", false)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(200),
  ]);

  const rows = remindersRes.data ?? [];
  const tasks = (tasksRes.data ?? []).map(({ id, title, due_date }) => ({ id, title, due_date }));

  // Linked tasks already done are not in the list above: fetch their titles.
  const missing = rows.map((r) => r.task_id).filter((id): id is string => !!id && !tasks.some((t) => t.id === id));
  if (missing.length) {
    const { data } = await supabase.from("tasks").select("id, title, due_date").in("id", missing);
    tasks.push(...(data ?? []));
  }

  const now = new Date();
  const reminders: ReminderView[] = rows.map((r) => {
    const goal = r.goal_id ? goals.find((g) => g.id === r.goal_id) : undefined;
    const task = r.task_id ? tasks.find((t) => t.id === r.task_id) : undefined;
    return {
      id: r.id,
      title: r.title,
      schedule: r.schedule,
      channels: r.channels,
      is_insistent: r.is_insistent,
      is_active: r.is_active,
      goal_id: r.goal_id,
      task_id: r.task_id,
      color: isTileColor(r.color) ? r.color : "clay",
      // Stored next_run_at is advanced by the sending job (part B); until then
      // the displayed value is recomputed so it never shows a past date.
      nextRun: r.is_active ? nextRunAt(r.schedule, timezone, now) : null,
      link: task ? { kind: "task", title: task.title } : goal ? { kind: "goal", title: goal.title } : null,
    };
  });

  const ready = !!profile && "insistent_enabled" in profile;
  const hm = (t: string | undefined, fallback: string) => (t ? t.slice(0, 5) : fallback);

  return {
    reminders,
    goals: goals.map((g) => ({ id: g.id, title: g.title })),
    tasks,
    settings: {
      insistentEnabled: profile?.insistent_enabled ?? true,
      smsDelay: profile?.sms_delay_min ?? 10,
      callDelay: profile?.call_delay_min ?? 30,
      quietStart: hm(profile?.quiet_start, "22:00"),
      quietEnd: hm(profile?.quiet_end, "07:00"),
      maxCalls: profile?.max_calls_per_day ?? 2,
      phone: profile?.phone ?? null,
      whatsappConsent: profile?.whatsapp_consent ?? false,
      whatsappConsentAt: profile?.whatsapp_consent_at ?? null,
    },
    ready,
    timezone,
  };
}

/** Number of active reminders (bell badge, home card). Cached per request. */
export const getActiveReminderCount = cache(async (): Promise<number> => {
  const { supabase, userId } = await getViewer();
  const { count } = await supabase
    .from("reminders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_active", true);
  return count ?? 0;
});
