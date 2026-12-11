import { Suspense } from "react";
import { TodayBar, TodayDate } from "./TodayBar";
import { VisionHero } from "./VisionHero";
import { WeekCard } from "./WeekCard";
import { GoalsCard } from "./GoalsCard";
import { RemindersCard } from "./RemindersCard";
import { connection } from "next/server";
import { getGoalProgress } from "@/lib/goal-progress";
import { GoalProgressProvider } from "@/components/goals/GoalProgress";

/** Shares goal progress between the cards (checking a task updates the goals %). */
async function GoalProgressScope({ children }: { children: React.ReactNode }) {
  await connection(); // Supabase (CLAUDE.md rule)
  return <GoalProgressProvider initial={await getGoalProgress()}>{children}</GoalProgressProvider>;
}

const cardSkeleton = "animate-pulse rounded-card border border-border bg-surface";

/**
 * Desktop home (lg+), sized to the viewport so nothing scrolls:
 * 100dvh minus the layout's vertical padding (lg:py-6 / xl:py-8).
 * Banner and cards share the remaining height (≈ 1.2 : 1),
 * banner clamped to 270–410px. See the `short:` variant in globals.css.
 */
export function DesktopHome() {
  return (
    <div className="hidden min-h-0 flex-col gap-5 lg:flex lg:h-[calc(100dvh-3rem)] xl:h-[calc(100dvh-4rem)] xl:gap-6 short:gap-4">
      <TodayBar
        date={
          <Suspense fallback={<span className="inline-block h-3 w-48 animate-pulse rounded-full bg-border" />}>
            <TodayDate />
          </Suspense>
        }
      />

      <Suspense
        fallback={
          <div className="min-h-[270px] max-h-[410px] flex-[1.2] animate-pulse rounded-card bg-tile-slate/80" />
        }
      >
        <VisionHero />
      </Suspense>

      <Suspense
        fallback={
          <div className="grid min-h-[210px] max-h-[400px] flex-1 grid-cols-3 gap-5 xl:gap-6 short:gap-4">
            <div className={cardSkeleton} />
            <div className={cardSkeleton} />
            <div className="animate-pulse rounded-card bg-inverse/90" />
          </div>
        }
      >
        <GoalProgressScope>
          <div className="grid min-h-[210px] max-h-[400px] flex-1 grid-cols-3 gap-5 xl:gap-6 short:gap-4">
            <Suspense fallback={<div className={cardSkeleton} />}>
              <WeekCard />
            </Suspense>
            <Suspense fallback={<div className={cardSkeleton} />}>
              <GoalsCard />
            </Suspense>
            <Suspense fallback={<div className="animate-pulse rounded-card bg-inverse/90" />}>
              <RemindersCard />
            </Suspense>
          </div>
        </GoalProgressScope>
      </Suspense>
    </div>
  );
}
