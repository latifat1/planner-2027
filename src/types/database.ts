// Hand-written to match supabase/migrations/20261202000000_initial_schema.sql.
// Replace with generated types once the project is linked:
//   npx supabase gen types typescript --project-id <id> > src/types/database.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type VisionItemType = "image" | "video" | "link" | "note";
export type TaskCategory = "work" | "personal";
export type ReminderChannel = "push" | "email" | "whatsapp" | "sms" | "call";

/**
 * Interpreted in the user's profiles.timezone (no offset stored).
 * Days use ISO numbering (1 = Monday). Monthly day: 1–28 or "last".
 */
export type ReminderSchedule =
  | { type: "once"; at: string }
  | { type: "daily"; time: string }
  | { type: "weekly"; time: string; days: number[] }
  | { type: "monthly"; time: string; day: number | "last" };

type Timestamps = { created_at: string; updated_at: string };

type Table<Row, RequiredInsert extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, RequiredInsert> & Partial<Omit<Row, RequiredInsert>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Profile = {
  id: string;
  first_name: string | null;
  photo_url: string | null;
  word_of_year: string | null;
  intention: string | null;
  /** International format (+225…), not verified yet. */
  phone: string | null;
  timezone: string;
  // Insistent reminder settings (migration 20261208000000_reminders).
  insistent_enabled: boolean;
  /** "HH:MM:SS" (Postgres time). No call between quiet_start and quiet_end. */
  quiet_start: string;
  quiet_end: string;
  /** Step 2 (WhatsApp/SMS) delay: 5, 10 or 15 min. */
  sms_delay_min: number;
  /** Step 3 (call) delay: 15, 30 or 60 min. */
  call_delay_min: number;
  max_calls_per_day: number;
  // Interface theme (migration 20261209000000_themes), ids from src/lib/themes.ts.
  theme: string;
  theme_dark: string;
  follow_system: boolean;
  /** Default day labels already created (migration 20261210000000_day_labels). */
  day_labels_seeded: boolean;
  // Sending (migration 20261211000000_reminder_sending).
  /** WhatsApp consent; whatsapp_consent_at is set exactly when it is true. */
  whatsapp_consent: boolean;
  whatsapp_consent_at: string | null;
  /** Test account (fake address): never receives a real e-mail or message. */
  is_test_account: boolean;
} & Timestamps;

export type Goal = {
  id: string;
  user_id: string;
  area: string;
  title: string;
  /** @deprecated No longer written: use the goal_progress view. */
  progress: number;
  target_date: string | null;
} & Timestamps;

export type TileColor = "clay" | "sage" | "ocean" | "umber" | "taupe" | "moss" | "slate" | "ink";

export type VisionItem = {
  id: string;
  user_id: string;
  type: VisionItemType;
  content: string | null;
  media_url: string | null;
  color: TileColor | null;
  pos_x: number;
  pos_y: number;
  width: number;
  height: number;
  z_index: number;
  goal_id: string | null;
  target_date: string | null;
} & Timestamps;

export type Task = {
  id: string;
  user_id: string;
  title: string;
  category: TaskCategory;
  due_date: string | null;
  is_done: boolean;
  goal_id: string | null;
} & Timestamps;

export type Reminder = {
  id: string;
  user_id: string;
  title: string;
  schedule: ReminderSchedule;
  channels: ReminderChannel[];
  color: TileColor;
  is_insistent: boolean;
  is_active: boolean;
  next_run_at: string | null;
  goal_id: string | null;
  task_id: string | null;
  /** Claimed by a sending run until then (also the delay before a retry). */
  locked_until: string | null;
  /** Retries already done for the current occurrence (0–2). */
  retry_count: number;
} & Timestamps;

export type DeliveryStatus = "pending" | "sent" | "failed" | "skipped" | "uncertain";

export type ReminderDelivery = {
  id: string;
  reminder_id: string;
  user_id: string;
  channel: ReminderChannel;
  escalation_step: number;
  sent_at: string;
  opened_at: string | null;
  created_at: string;
  updated_at: string;
  /** "uncertain": interrupted after calling the provider, never re-sent. */
  status: DeliveryStatus;
  error: string | null;
  provider_message_id: string | null;
  /** Occurrence (reminders.next_run_at) this send belongs to; null for tests. */
  scheduled_for: string | null;
  /** Random token of the e-mail button (/r/<token>). */
  open_token: string;
  is_test: boolean;
};

/** Important date (birthday, appointment, deadline). time: "HH:MM:SS" or null. */
export type CalendarEvent = {
  id: string;
  user_id: string;
  title: string;
  date: string;
  time: string | null;
  color: TileColor;
  note: string | null;
} & Timestamps;

/** One of up to 5 goals of a month. month: first day, "YYYY-MM-01". */
export type MonthGoal = {
  id: string;
  user_id: string;
  month: string;
  title: string;
  is_done: boolean;
  position: number;
} & Timestamps;

/** End-of-month review, one per month. */
export type MonthReview = {
  id: string;
  user_id: string;
  month: string;
  best_win: string | null;
  adjustment: string | null;
} & Timestamps;

/** One of the 3 weekly priorities. week_start: Monday "YYYY-MM-DD". */
export type WeekPriority = {
  id: string;
  user_id: string;
  week_start: string;
  position: 1 | 2 | 3;
  title: string;
  is_done: boolean;
} & Timestamps;

export type Habit = {
  id: string;
  user_id: string;
  title: string;
  color: TileColor;
  position: number;
  is_active: boolean;
} & Timestamps;

export type HabitLog = {
  id: string;
  user_id: string;
  habit_id: string;
  date: string;
  created_at: string;
};

/** Colored label for calendar days (max 8 per user). */
export type DayLabel = {
  id: string;
  user_id: string;
  name: string;
  color: TileColor;
  position: number;
} & Timestamps;

/** One label per user and day. date: "YYYY-MM-DD". */
export type DayMark = {
  user_id: string;
  date: string;
  label_id: string;
  created_at: string;
};

/** Row returned by claim_due_reminders() (service role only). */
export type ClaimedReminderRow = {
  id: string;
  user_id: string;
  title: string;
  schedule: ReminderSchedule;
  channels: ReminderChannel[];
  next_run_at: string;
  retry_count: number;
  goal_title: string | null;
  task_title: string | null;
  task_due_date: string | null;
  email: string | null;
  timezone: string;
  phone: string | null;
  whatsapp_consent: boolean;
  is_test_account: boolean;
};

/** View goal_progress (security_invoker): done / total linked tasks. */
export type GoalProgressRow = {
  goal_id: string;
  user_id: string;
  total: number;
  done: number;
  percent: number;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, "id">;
      goals: Table<Goal, "area" | "title">;
      vision_items: Table<VisionItem, "type">;
      tasks: Table<Task, "title">;
      reminders: Table<Reminder, "title" | "schedule">;
      events: Table<CalendarEvent, "title" | "date">;
      month_goals: Table<MonthGoal, "month" | "title">;
      month_reviews: Table<MonthReview, "month">;
      week_priorities: Table<WeekPriority, "week_start" | "position">;
      habits: Table<Habit, "title">;
      habit_logs: Table<HabitLog, "habit_id" | "date">;
      day_labels: Table<DayLabel, "name">;
      day_marks: Table<DayMark, "date" | "label_id">;
      reminder_deliveries: Table<
        ReminderDelivery,
        "reminder_id" | "user_id" | "channel"
      >;
    };
    Views: {
      goal_progress: { Row: GoalProgressRow; Relationships: [] };
    };
    Functions: {
      ensure_default_day_labels: { Args: Record<string, never>; Returns: undefined };
      claim_due_reminders: { Args: { p_limit?: number; p_lock_seconds?: number }; Returns: ClaimedReminderRow[] };
      mark_delivery_opened: { Args: { p_token: string }; Returns: string | null };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
