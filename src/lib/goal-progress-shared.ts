// Pure goal-progress helpers, safe in client AND server code
// (src/lib/goal-progress.ts is server-only: it queries Supabase).

/** Linked tasks of a goal: total and done. */
export type GoalCount = { total: number; done: number };
export type GoalProgressMap = Record<string, GoalCount>;

/** round(done / total × 100), 0 when there is no linked task. */
export const percentOf = ({ total, done }: GoalCount) => (total ? Math.round((done / total) * 100) : 0);
