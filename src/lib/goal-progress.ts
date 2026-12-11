import { cache } from "react";
import { getViewer } from "@/lib/profile";

import type { GoalProgressMap } from "./goal-progress-shared";

// Server-only module (Supabase). Client code imports ./goal-progress-shared.
export { percentOf, type GoalCount, type GoalProgressMap } from "./goal-progress-shared";

/**
 * Progress of every goal of the current user, from the `goal_progress` view
 * (security_invoker → RLS applies). Cached per request.
 * Fallback while the migration is not applied: same aggregate from `tasks`.
 * Call after `await connection()` (CLAUDE.md rule).
 */
export const getGoalProgress = cache(async (): Promise<GoalProgressMap> => {
  const { supabase, userId } = await getViewer();
  const map: GoalProgressMap = {};

  const view = await supabase.from("goal_progress").select("goal_id, total, done").eq("user_id", userId);
  if (!view.error) {
    for (const r of view.data ?? []) map[r.goal_id] = { total: r.total, done: r.done };
    return map;
  }

  if (process.env.NODE_ENV === "development") {
    console.warn("[goal_progress] view unavailable, computing from tasks:", view.error.message);
  }
  const { data: tasks } = await supabase
    .from("tasks")
    .select("goal_id, is_done")
    .eq("user_id", userId)
    .not("goal_id", "is", null);
  for (const t of tasks ?? []) {
    const c = (map[t.goal_id!] ??= { total: 0, done: 0 });
    c.total += 1;
    if (t.is_done) c.done += 1;
  }
  return map;
});
