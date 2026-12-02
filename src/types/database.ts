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

/** Interpreted in the user's profiles.timezone. Days use ISO numbering (1 = Monday). */
export type ReminderSchedule =
  | { type: "once"; at: string }
  | { type: "daily"; time: string }
  | { type: "weekly"; time: string; days: number[] };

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
  phone: string | null;
  timezone: string;
} & Timestamps;

export type Goal = {
  id: string;
  user_id: string;
  area: string;
  title: string;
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
  is_insistent: boolean;
  is_active: boolean;
  next_run_at: string | null;
  goal_id: string | null;
  task_id: string | null;
} & Timestamps;

export type ReminderDelivery = {
  id: string;
  reminder_id: string;
  user_id: string;
  channel: ReminderChannel;
  escalation_step: number;
  sent_at: string;
  opened_at: string | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, "id">;
      goals: Table<Goal, "area" | "title">;
      vision_items: Table<VisionItem, "type">;
      tasks: Table<Task, "title">;
      reminders: Table<Reminder, "title" | "schedule">;
      reminder_deliveries: Table<
        ReminderDelivery,
        "reminder_id" | "user_id" | "channel"
      >;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
