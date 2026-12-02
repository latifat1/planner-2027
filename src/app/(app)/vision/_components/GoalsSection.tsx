"use client";

import { useOptimistic, useState, useTransition } from "react";
import { AREA_STYLES, normalizeArea } from "@/lib/goals";
import type { GoalSummary } from "@/lib/vision";
import { stepGoal } from "../actions";
import { Sheet } from "@/components/ui/Sheet";
import { GoalForm } from "./GoalForm";

function GoalCard({ goal, onEdit }: { goal: GoalSummary; onEdit: () => void }) {
  const area = normalizeArea(goal.area);
  const style = AREA_STYLES[area];
  const [progress, setOptimisticProgress] = useOptimistic(goal.progress);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const done = progress >= 100;

  function step() {
    setError(null);
    startTransition(async () => {
      setOptimisticProgress(Math.min(100, progress + 10)); // reverts if the action fails
      const result = await stepGoal(goal.id);
      if (result.error) setError(result.error);
    });
  }

  return (
    <article className="relative flex flex-col rounded-card border border-line bg-white p-5 transition hover:border-clay/60">
      {/* Whole card = edit button; the step button sits above it. */}
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Modifier l'objectif : ${goal.title}`}
        className="absolute inset-0 rounded-card"
      />
      <div className="pointer-events-none flex items-baseline justify-between gap-3">
        <span className={`text-sm font-medium ${style.text}`}>{area}</span>
        <span className="font-display text-2xl font-semibold text-ink">{progress}%</span>
      </div>
      <h3 className="pointer-events-none mt-1 font-sans text-base font-medium tracking-normal text-ink">
        {goal.title}
      </h3>
      <div
        role="progressbar"
        aria-label={`Progression : ${goal.title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="pointer-events-none mt-3 h-2 overflow-hidden rounded-full bg-sand"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${style.bar}`}
          style={{ width: `${Math.max(progress, 2)}%` }}
        />
      </div>
      <button
        type="button"
        onClick={step}
        disabled={done}
        className="relative z-10 mt-4 rounded-full bg-sand px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-line disabled:cursor-default disabled:bg-sage/10 disabled:text-sage"
      >
        {done ? "Objectif atteint ✓" : "+ Étape franchie"}
      </button>
      {error && (
        <p role="alert" className="relative z-10 mt-2 text-xs text-clay-dark">
          {error}
        </p>
      )}
    </article>
  );
}

type Panel = { kind: "new" } | { kind: "edit"; goal: GoalSummary };

export function GoalsSection({ goals }: { goals: GoalSummary[] }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);

  return (
    <section aria-labelledby="goals-title" className="flex flex-col gap-3">
      <h2
        id="goals-title"
        className="font-sans text-xs font-semibold tracking-[0.2em] text-clay-dark uppercase"
      >
        Mes objectifs liés
      </h2>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {goals.map((goal) => (
          <GoalCard key={goal.id} goal={goal} onEdit={() => setPanel({ kind: "edit", goal })} />
        ))}
        <button
          type="button"
          onClick={() => setPanel({ kind: "new" })}
          className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-line p-5 text-stone transition hover:border-clay hover:text-clay-dark"
        >
          <span className="text-2xl">+</span>
          <span className="text-sm font-medium">
            {goals.length ? "Nouvel objectif" : "Créer mon premier objectif"}
          </span>
        </button>
      </div>

      <Sheet
        open={panel !== null}
        onClose={close}
        title={panel?.kind === "edit" ? "Modifier l'objectif" : "Nouvel objectif"}
      >
        {panel?.kind === "new" && <GoalForm key="new" onDone={close} />}
        {panel?.kind === "edit" && <GoalForm key={panel.goal.id} goal={panel.goal} onDone={close} />}
      </Sheet>
    </section>
  );
}
