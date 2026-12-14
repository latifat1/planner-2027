import { getViewer } from "@/lib/profile";
import { getGoals, type GoalSummary } from "@/lib/vision";
import { getDayLabels, type DayLabelsData } from "@/lib/day-labels-data";
import { weekEnd, weekStart, type WeekKey } from "@/lib/week";
import type { Habit, Task, TileColor, WeekPriority } from "@/types/database";

export type WeekTask = Pick<Task, "id" | "title" | "is_done" | "category" | "due_date" | "goal_id">;

export type HabitRow = Pick<Habit, "id" | "title" | "color" | "position"> & {
  /** Dates of this week the habit was done. */
  doneDates: string[];
};

export type WeekData = {
  tasks: WeekTask[];
  unscheduled: WeekTask[];
  priorities: Pick<WeekPriority, "position" | "title" | "is_done">[];
  habits: HabitRow[];
  goals: Pick<GoalSummary, "id" | "title" | "area">[];
  /** False until the week migration (week_priorities, habits, habit_logs) is applied. */
  weekTablesReady: boolean;
  timezone: string;
  /** Calendar day labels of this week (header color). */
  dayLabels: DayLabelsData;
};

/** Everything shown on /semaine. Call after `await connection()` (CLAUDE.md rule). */
export async function getWeekData(week: WeekKey): Promise<WeekData> {
  const { supabase, userId, timezone } = await getViewer();
  const from = weekStart(week);
  const to = weekEnd(week);

  const [tasksRes, unscheduledRes, prioritiesRes, habitsRes, logsRes, goals, dayLabels] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, is_done, category, due_date, goal_id")
      .eq("user_id", userId)
      .gte("due_date", from)
      .lte("due_date", to)
      .order("created_at", { ascending: true }),
    supabase
      .from("tasks")
      .select("id, title, is_done, category, due_date, goal_id")
      .eq("user_id", userId)
      .is("due_date", null)
      .eq("is_done", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("week_priorities")
      .select("position, title, is_done")
      .eq("user_id", userId)
      .eq("week_start", from),
    supabase
      .from("habits")
      .select("id, title, color, position")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("habit_logs").select("habit_id, date").eq("user_id", userId).gte("date", from).lte("date", to),
    getGoals(),
    getDayLabels(from, to),
  ]);

  const tasks = tasksRes.data ?? [];
  const weekTablesReady = !prioritiesRes.error && !habitsRes.error && !logsRes.error;

  const logs = logsRes.data ?? [];
  const habits: HabitRow[] = (habitsRes.data ?? []).map((h) => ({
    ...h,
    color: h.color as TileColor,
    doneDates: logs.filter((l) => l.habit_id === h.id).map((l) => l.date),
  }));

  return {
    tasks,
    unscheduled: unscheduledRes.data ?? [],
    priorities: prioritiesRes.data ?? [],
    habits,
    goals: goals.map((g) => ({ id: g.id, title: g.title, area: g.area })),
    weekTablesReady,
    timezone,
    dayLabels,
  };
}
