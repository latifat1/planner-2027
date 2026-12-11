import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { AREA_STYLES, normalizeArea } from "@/lib/goals";
import { GoalPercent, GoalProgressBar } from "@/components/goals/GoalProgress";
import { EmptyState, HomeCard, shortHide } from "./HomeCard";

/** Goals with automatic progress (goal_progress view, via <GoalProgressProvider>). */
export async function GoalsCard() {
  await connection(); // Supabase (CLAUDE.md rule)
  const { supabase, userId } = await getViewer();
  const { data: goals } = await supabase
    .from("goals")
    .select("id, title, area")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(5);

  return (
    <HomeCard title="Objectifs 2027">
      {goals?.length ? (
        <ul className="flex flex-col gap-2.5 short:gap-2">
          {goals.map((g, i) => (
            <li key={g.id} className={shortHide(i, 3)}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-text">{g.title}</span>
                <GoalPercent goalId={g.id} className="shrink-0 text-text-muted" />
              </div>
              <div className="mt-1">
                <GoalProgressBar goalId={g.id} title={g.title} barClass={AREA_STYLES[normalizeArea(g.area)].bar} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          text="Aucun objectif pour l'instant."
          cta="Définir mon premier objectif"
          href="/vision"
        />
      )}
    </HomeCard>
  );
}
