"use client";

import { useState } from "react";
import { AREA_STYLES, normalizeArea } from "@/lib/goals";
import type { GoalSummary } from "@/lib/vision";
import { GoalPercent, GoalProgressBar } from "@/components/goals/GoalProgress";
import { Sheet } from "@/components/ui/Sheet";
import { GoalForm } from "./GoalForm";

function GoalCard({ goal, onEdit }: { goal: GoalSummary; onEdit: () => void }) {
  const area = normalizeArea(goal.area);
  const style = AREA_STYLES[area];

  return (
    <article className="relative flex flex-col rounded-card border border-border bg-surface p-5 transition hover:border-accent/60">
      {/* Whole card = edit button; the "add tasks" link sits above it (z-10). */}
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Modifier l'objectif : ${goal.title}`}
        className="absolute inset-0 rounded-card"
      />
      <div className="pointer-events-none flex items-baseline justify-between gap-3">
        <span className={`text-sm font-medium ${style.text}`}>{area}</span>
        {/* Automatic: done linked tasks / linked tasks (goal_progress view). */}
        <GoalPercent goalId={goal.id} className="font-display text-2xl font-semibold text-text" />
      </div>
      <h3 className="pointer-events-none mt-1 font-sans text-base font-medium tracking-normal text-text">
        {goal.title}
      </h3>
      <div className="relative z-10 mt-3 w-fit min-w-full [&_[role=progressbar]]:pointer-events-none">
        <GoalProgressBar goalId={goal.id} title={goal.title} barClass={style.bar} />
      </div>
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
        className="font-sans text-xs font-semibold tracking-[0.2em] text-accent-text uppercase"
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
          className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-border p-5 text-text-muted transition hover:border-accent hover:text-accent-text"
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
