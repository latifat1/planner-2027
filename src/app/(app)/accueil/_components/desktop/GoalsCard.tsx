import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { EmptyState, HomeCard, shortHide } from "./HomeCard";

const BAR_COLORS = ["bg-clay", "bg-sage", "bg-ocean", "bg-umber", "bg-moss"];

export async function GoalsCard() {
  await connection(); // Supabase (CLAUDE.md rule)
  const { supabase, userId } = await getViewer();
  const { data: goals } = await supabase
    .from("goals")
    .select("id, title, progress")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(5);

  return (
    <HomeCard title="Objectifs 2027">
      {goals?.length ? (
        <ul className="flex flex-col gap-3.5 short:gap-3">
          {goals.map((g, i) => (
            <li key={g.id} className={shortHide(i, 3)}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-ink">{g.title}</span>
                <span className="shrink-0 text-stone">{g.progress}%</span>
              </div>
              <div
                role="progressbar"
                aria-label={g.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={g.progress}
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand"
              >
                <div
                  className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                  style={{ width: `${Math.max(g.progress, 2)}%` }}
                />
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
