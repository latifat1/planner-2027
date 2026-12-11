import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getViewer } from "@/lib/profile";
import { getGoals, getVisionBoard } from "@/lib/vision";
import { ArrowLeftIcon } from "@/components/icons";
import { VisionBoard } from "./_components/VisionBoard";
import { GoalsSection } from "./_components/GoalsSection";
import { getGoalProgress } from "@/lib/goal-progress";
import { GoalProgressProvider } from "@/components/goals/GoalProgress";

export const metadata: Metadata = { title: "Vision board" };

async function BoardLoader() {
  await connection(); // Supabase (CLAUDE.md rule)
  const [{ userId }, tiles, goals] = await Promise.all([getViewer(), getVisionBoard(), getGoals()]);
  return (
    <VisionBoard
      userId={userId}
      tiles={tiles}
      goals={goals.map((g) => ({ id: g.id, title: g.title }))}
    />
  );
}

async function GoalsLoader() {
  await connection(); // Supabase (CLAUDE.md rule)
  const [goals, progress] = await Promise.all([getGoals(), getGoalProgress()]);
  return (
    <GoalProgressProvider initial={progress}>
      <GoalsSection goals={goals} />
    </GoalProgressProvider>
  );
}

function BoardSkeleton() {
  return (
    <>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-10 w-24 animate-pulse rounded-full bg-border" />
        ))}
      </div>
      <div className="h-[600px] animate-pulse rounded-card bg-surface-muted" />
    </>
  );
}

export default function VisionPage() {
  return (
    // data-wide: the (app) layout drops its 1280px max width for this page (lg+).
    // lg+: this header is hidden; the title sits on the board toolbar line.
    <main data-wide className="flex flex-col gap-5 pb-8 lg:gap-4">
      <header className="flex items-start justify-between gap-4 lg:hidden">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-text-muted uppercase">
            Ma boussole pour l&apos;année
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-text sm:text-5xl">Vision 2027</h1>
        </div>
        <Link
          href="/accueil"
          className="mt-1 inline-flex shrink-0 items-center gap-2 rounded-full border border-text/70 px-4 py-2 text-sm font-medium text-text transition hover:border-accent hover:text-accent-text"
        >
          <ArrowLeftIcon width={16} height={16} /> Accueil
        </Link>
      </header>

      <p className="-mt-2 text-sm text-text-muted lg:hidden">
        <span className="md:hidden">Touche un élément pour le modifier</span>
        <span className="hidden md:inline">Glisse pour placer · coin blanc pour agrandir · clic pour modifier</span>
        {" "}· chaque élément peut porter un mot, un objectif lié et une date cible
      </p>

      <Suspense fallback={<BoardSkeleton />}>
        <BoardLoader />
      </Suspense>

      <Suspense fallback={<div className="mt-4 h-48 animate-pulse rounded-card bg-surface-muted" />}>
        <GoalsLoader />
      </Suspense>
    </main>
  );
}
