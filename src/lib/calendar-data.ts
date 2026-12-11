import { getViewer } from "@/lib/profile";
import { getGoals, getVisionBoard, type GoalSummary, type VisionTile } from "@/lib/vision";
import { getGoalProgress, type GoalProgressMap } from "@/lib/goal-progress";
import { monthEnd, monthStart, type MonthKey } from "@/lib/calendar";
import type { CalendarEvent, MonthGoal, MonthReview, Task } from "@/types/database";

export type DayTask = Pick<Task, "id" | "title" | "is_done" | "category" | "due_date" | "goal_id">;

export type DayItems = {
  vision: VisionTile[];
  events: CalendarEvent[];
  goals: GoalSummary[];
  tasks: DayTask[];
};

export type MonthData = {
  /** Items per day, keyed by "YYYY-MM-DD" (only days with content). */
  days: Record<string, DayItems>;
  events: CalendarEvent[];
  monthGoals: MonthGoal[];
  review: MonthReview | null;
  /** Automatic goal progress (goal_progress view). */
  progress: GoalProgressMap;
  /** Goals for the "Objectif" choice when adding a task. */
  goals: Pick<GoalSummary, "id" | "title" | "area">[];
};

const emptyDay = (): DayItems => ({ vision: [], events: [], goals: [], tasks: [] });

/**
 * Everything shown on /calendrier for one month, fetched in parallel.
 * Call after `await connection()` (CLAUDE.md rule).
 */
export async function getMonthData(month: MonthKey): Promise<MonthData> {
  const { supabase, userId } = await getViewer();
  const from = monthStart(month);
  const to = monthEnd(month);

  const [tasksRes, eventsRes, monthGoalsRes, reviewRes, visionTiles, goals, progress] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, is_done, category, due_date, goal_id")
      .eq("user_id", userId)
      .gte("due_date", from)
      .lte("due_date", to)
      .order("is_done", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("events")
      .select("*")
      .eq("user_id", userId)
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: true })
      .order("time", { ascending: true, nullsFirst: true }),
    supabase
      .from("month_goals")
      .select("*")
      .eq("user_id", userId)
      .eq("month", from)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("month_reviews")
      .select("*")
      .eq("user_id", userId)
      .eq("month", from)
      .maybeSingle(),
    getVisionBoard(),
    getGoals(),
    getGoalProgress(),
  ]);

  const days: Record<string, DayItems> = {};
  const day = (iso: string) => (days[iso] ??= emptyDay());

  for (const t of visionTiles) {
    if (t.targetDate && t.targetDate >= from && t.targetDate <= to) day(t.targetDate).vision.push(t);
  }
  const events = eventsRes.data ?? [];
  for (const e of events) day(e.date).events.push(e);
  for (const g of goals) {
    if (g.target_date && g.target_date >= from && g.target_date <= to) day(g.target_date).goals.push(g);
  }
  for (const t of tasksRes.data ?? []) if (t.due_date) day(t.due_date).tasks.push(t);

  return {
    days,
    events,
    monthGoals: monthGoalsRes.data ?? [],
    review: reviewRes.data ?? null,
    progress,
    goals: goals.map((g) => ({ id: g.id, title: g.title, area: g.area })),
  };
}
