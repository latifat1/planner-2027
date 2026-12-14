"use client";

import { useId, useMemo, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type KeyboardCoordinateGetter,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { createTask, moveTask } from "@/app/(app)/task-actions";
import { useMediaQuery } from "@/lib/use-media-query";
import type { WeekDay } from "@/lib/week";
import type { WeekData, WeekTask } from "@/lib/week-data";
import type { TaskCategory } from "@/types/database";
import { DraggableTaskCard, TaskCardBody } from "./TaskCard";
import { TaskSheet } from "./TaskSheet";
import { SideCards } from "./SideCards";
import { LABEL_SOLID, LABEL_TINT } from "@/lib/day-labels";
import { LabelTag } from "@/components/day-labels/DayLabels";
import { AREA_STYLES, normalizeArea } from "@/lib/goals";

const CATEGORIES: { key: TaskCategory; label: string; color: string }[] = [
  { key: "work", label: "Travail", color: "text-accent-text" },
  { key: "personal", label: "Perso", color: "text-success" },
];
const UNSCHEDULED = "unscheduled";

/**
 * Keyboard drag: each arrow jumps to the nearest drop zone in that direction
 * (↓/↑ = next/previous day, →/← = other category or "À planifier"),
 * instead of dnd-kit's default 25px steps.
 */
const DIRECTIONS: Record<string, [number, number]> = {
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
};
const zoneKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const dir = DIRECTIONS[event.code];
  const { collisionRect, droppableRects, droppableContainers } = context;
  if (!dir || !collisionRect) return undefined;
  event.preventDefault();
  const cx = collisionRect.left + collisionRect.width / 2;
  const cy = collisionRect.top + collisionRect.height / 2;
  let best: { x: number; y: number; score: number } | null = null;
  for (const container of droppableContainers.getEnabled()) {
    const rect = droppableRects.get(container.id);
    if (!rect) continue;
    // Aim at the top-left area of the zone (where tasks are).
    const tx = rect.left + Math.min(60, rect.width / 2);
    const ty = rect.top + Math.min(20, rect.height / 2);
    const along = (tx - cx) * dir[0] + (ty - cy) * dir[1];
    if (along <= 8) continue; // not in that direction
    const across = Math.abs((tx - cx) * dir[1]) + Math.abs((ty - cy) * dir[0]);
    const score = along + across * 3; // prefer staying in the same column / row
    if (!best || score < best.score) best = { x: tx, y: ty, score };
  }
  if (!best) return currentCoordinates;
  return { x: best.x - collisionRect.width / 2, y: best.y - collisionRect.height / 2 };
};

/** Droppable id: "<iso>|<category>" for a day zone, "unscheduled" for "À planifier". */
const zoneId = (iso: string, category: TaskCategory) => `${iso}|${category}`;

type WeekBoardProps = {
  days: WeekDay[];
  todayIso: string;
  weekStart: string;
  data: WeekData;
};

export function WeekBoard({ days, todayIso, weekStart, data }: WeekBoardProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)"); // drag & drop from md only

  // Local copy for optimistic moves / adds; resynced when server data changes.
  const serverTasks = useMemo(() => [...data.tasks, ...data.unscheduled], [data.tasks, data.unscheduled]);
  const [tasks, setTasks] = useState<WeekTask[]>(serverTasks);
  const [lastServer, setLastServer] = useState(serverTasks);
  if (serverTasks !== lastServer) {
    setLastServer(serverTasks);
    setTasks(serverTasks);
  }

  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<WeekTask | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(
    days.some((d) => d.iso === todayIso) ? todayIso : days[0].iso,
  );
  const [, startTransition] = useTransition();

  const labelOf = (iso: string) => {
    const id = data.dayLabels.marks[iso];
    return id ? data.dayLabels.labels.find((l) => l.id === id) : undefined;
  };

  // Linked goal → title + dot color of its area.
  const goalOf = (id: string | null) => {
    const g = id ? data.goals.find((x) => x.id === id) : undefined;
    return g ? { title: g.title, dot: AREA_STYLES[normalizeArea(g.area)].bar } : undefined;
  };
  const tasksIn = (iso: string | null, category?: TaskCategory) =>
    tasks.filter((t) => t.due_date === iso && (!category || t.category === category));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // a click stays a click
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
      coordinateGetter: zoneKeyboardCoordinates,
    }),
  );

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over) return;
    const task = tasks.find((t) => t.id === active.id);
    if (!task) return;

    const target = String(over.id);
    const [dueDate, category] =
      target === UNSCHEDULED ? [null, task.category] : (target.split("|") as [string, TaskCategory]);
    if (task.due_date === dueDate && task.category === category) return;

    // Optimistic move, one save at the end of the gesture, rollback on failure.
    const before = task;
    setTasks((ts) => ts.map((t) => (t.id === task.id ? { ...t, due_date: dueDate, category } : t)));
    setError(null);
    startTransition(async () => {
      const r = await moveTask(task.id, dueDate, category);
      if (r.error) {
        setTasks((ts) => ts.map((t) => (t.id === before.id ? before : t)));
        setError(r.error);
      }
    });
  }

  function quickAdd(iso: string | null, category: TaskCategory, title: string, goalId: string | null) {
    const temp: WeekTask = {
      id: `tmp-${crypto.randomUUID()}`,
      title,
      is_done: false,
      category,
      due_date: iso,
      goal_id: goalId,
    };
    setTasks((ts) => [...ts, temp]);
    setError(null);
    startTransition(async () => {
      const r = await createTask({ title, category, dueDate: iso, goalId });
      if (r.error) {
        setTasks((ts) => ts.filter((t) => t.id !== temp.id));
        setError(r.error);
      }
    });
  }

  const zoneLabel = (id: string) => {
    if (id === UNSCHEDULED) return "À planifier";
    const [iso, cat] = id.split("|");
    const day = days.find((d) => d.iso === iso);
    return `${day?.long ?? iso} ${day?.day ?? ""}, ${cat === "work" ? "Travail" : "Perso"}`;
  };
  const titleOf = (id: string | number) => tasks.find((t) => t.id === id)?.title ?? "La tâche";
  const announcements: Announcements = {
    onDragStart: ({ active }) => `${titleOf(active.id)} saisie.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} au-dessus de : ${zoneLabel(String(over.id))}.` : undefined),
    onDragEnd: ({ active, over }) =>
      over ? `${titleOf(active.id)} déposée dans : ${zoneLabel(String(over.id))}.` : `${titleOf(active.id)} relâchée.`,
    onDragCancel: ({ active }) => `Déplacement de ${titleOf(active.id)} annulé.`,
  };

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;
  const cardProps = (t: WeekTask) => ({
    task: t,
    goal: goalOf(t.goal_id),
    onOpen: () => setEditing(t),
    onError: setError,
  });

  return (
    <DndContext
      // Stable id: dnd-kit's aria-describedby ids must match between server and client (hydration).
      id="week-board"
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Pour déplacer une tâche, appuie sur Espace. Flèches haut et bas : jour précédent ou suivant ; gauche et droite : Travail, Perso ou À planifier. Espace pour déposer, Échap pour annuler.",
        },
      }}
    >
      {error && (
        <p role="alert" className="mb-3 rounded-field bg-accent/10 px-4 py-2 text-sm text-accent-text">
          {error}
        </p>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_280px] md:items-start md:gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5">
        {/* ---------------- Tablet & desktop: one row per day, Travail | Perso */}
        <section aria-label="Jours de la semaine" className="hidden md:flex md:flex-col md:gap-2">
          <div aria-hidden className="hidden px-4 lg:grid lg:grid-cols-[88px_minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-5">
            <span />
            {CATEGORIES.map((c) => (
              <span key={c.key} className={`text-xs font-semibold tracking-[0.15em] uppercase ${c.color}`}>{c.label}</span>
            ))}
          </div>
          {days.map((d) => {
            const today = d.iso === todayIso;
            const weekend = d.weekday >= 6;
            const label = labelOf(d.iso);
            return (
              <div
                key={d.iso}
                className={`grid grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-4 rounded-card border px-4 py-3 lg:grid-cols-[88px_minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-5 ${
                  weekend && !label ? "border-border bg-surface-muted" : "border-border bg-surface"
                } ${today ? "border-accent ring-1 ring-accent" : ""}`}
              >
                <div
                  className={`relative flex flex-col items-center gap-1 lg:items-start ${
                    label ? `-mx-1.5 overflow-hidden rounded-field px-1.5 pt-2.5 pb-1.5 ${LABEL_TINT[label.color]}` : "pt-0.5"
                  }`}
                >
                  {label && <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${LABEL_SOLID[label.color]}`} />}
                  <div className="flex flex-col items-center lg:flex-row lg:items-baseline lg:gap-2">
                    <span className={`text-[11px] font-semibold tracking-[0.15em] uppercase ${today ? "text-accent-text" : "text-text-muted"}`}>
                      {d.short}
                    </span>
                    <span className={`font-display text-2xl leading-none font-semibold ${today ? "text-accent" : "text-text"}`}>{d.day}</span>
                  </div>
                  {label && <LabelTag label={label} className="max-w-full text-[10px] lg:text-[11px]" />}
                </div>
                {CATEGORIES.map((c) => (
                  <Zone
                    key={c.key}
                    id={zoneId(d.iso, c.key)}
                    label={c.label}
                    labelColor={c.color}
                    disabled={!isDesktop}
                    onAdd={(title, goalId) => quickAdd(d.iso, c.key, title, goalId)}
                    goals={data.goals}
                  >
                    {tasksIn(d.iso, c.key).map((t) => (
                      <DraggableTaskCard key={t.id} {...cardProps(t)} disabled={!isDesktop} />
                    ))}
                  </Zone>
                ))}
              </div>
            );
          })}
        </section>

        {/* ---------------- Phone: day strip + selected day */}
        <section aria-label="Jour sélectionné" className="flex flex-col gap-3 md:hidden">
          <div role="tablist" aria-label="Jours" className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const selected = d.iso === selectedDay;
              const today = d.iso === todayIso;
              const count = tasksIn(d.iso).length;
              const label = labelOf(d.iso);
              return (
                <button
                  key={d.iso}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={label ? `${d.short} ${d.day}, étiquette ${label.name}` : undefined}
                  onClick={() => setSelectedDay(d.iso)}
                  className={`relative flex flex-col items-center overflow-hidden rounded-field py-2 ${
                    selected ? "bg-secondary text-on-secondary" : today ? "bg-accent/10 text-accent-text" : d.weekday >= 6 ? "bg-surface-muted text-text" : "bg-surface text-text"
                  }`}
                >
                  {label && <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${LABEL_SOLID[label.color]}`} />}
                  <span className="text-[10px] font-semibold uppercase opacity-80">{d.short.slice(0, 1)}</span>
                  <span className="text-base font-semibold">{d.day}</span>
                  <span className={`mt-0.5 size-1.5 rounded-full ${count ? (selected ? "bg-on-secondary" : "bg-accent") : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
          {(() => {
            const label = labelOf(selectedDay);
            return label ? (
              <p className={`relative flex items-center gap-2 overflow-hidden rounded-field px-4 pt-3 pb-2 text-xs text-text-muted ${LABEL_TINT[label.color]}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${LABEL_SOLID[label.color]}`} />
                Étiquette du jour : <LabelTag label={label} className="text-xs" />
              </p>
            ) : null;
          })()}
          {CATEGORIES.map((c) => (
            <div key={c.key} className="rounded-card border border-border bg-surface p-4">
              <h3 className={`font-sans text-xs font-semibold tracking-normal ${c.color}`}>{c.label}</h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {tasksIn(selectedDay, c.key).map((t) => (
                  <TaskCardBody key={t.id} {...cardProps(t)} />
                ))}
                <QuickAdd label={c.label} goals={data.goals} onAdd={(title, goalId) => quickAdd(selectedDay, c.key, title, goalId)} />
              </div>
            </div>
          ))}
        </section>

        {/* ---------------- Right column (stacked on phone) */}
        <SideCards
          weekStart={weekStart}
          days={days}
          todayIso={todayIso}
          data={data}
          unscheduled={
            <Zone
              id={UNSCHEDULED}
              label="À planifier"
              labelColor="text-accent-text"
              disabled={!isDesktop}
              variant="list"
              hint={isDesktop ? "Glisse vers un jour" : "Touche pour dater"}
              goals={data.goals}
              onAdd={(title, goalId) => quickAdd(null, "personal", title, goalId)}
            >
              {tasksIn(null).map((t) =>
                isDesktop ? (
                  <DraggableTaskCard key={t.id} {...cardProps(t)} variant="row" disabled={false} />
                ) : (
                  <TaskCardBody key={t.id} {...cardProps(t)} variant="row" />
                ),
              )}
            </Zone>
          }
        />
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="max-w-72">
            <TaskCardBody {...cardProps(activeTask)} dragging variant={activeTask.due_date ? "pill" : "row"} />
          </div>
        ) : null}
      </DragOverlay>

      <TaskSheet task={editing} goals={data.goals} onClose={() => setEditing(null)} onError={setError} />
    </DndContext>
  );
}

/** Drop target. "pills": wrapping row of pills + inline add (days). "list": rows (À planifier). */
function Zone({
  id,
  label,
  labelColor,
  disabled,
  variant = "pills",
  hint,
  goals,
  onAdd,
  children,
}: {
  id: string;
  label: string;
  labelColor: string;
  disabled: boolean;
  variant?: "pills" | "list";
  hint?: string;
  goals: Goal[];
  onAdd: (title: string, goalId: string | null) => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  const over = isOver ? "bg-accent/10 ring-2 ring-accent/40" : "";

  if (variant === "list") {
    return (
      <div ref={setNodeRef} data-zone={id} className={`flex flex-col gap-2 rounded-[14px] transition-colors ${over}`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-sans text-xs font-semibold tracking-[0.2em] text-accent-text uppercase">{label}</h2>
          {hint && <span className="text-[11px] text-text-muted">{hint}</span>}
        </div>
        {children}
        <QuickAdd label={label} goals={goals} onAdd={onAdd} block />
      </div>
    );
  }

  return (
    <div ref={setNodeRef} data-zone={id} className={`min-h-9 rounded-[12px] p-0.5 transition-colors ${over}`}>
      {/* Tablet: label per zone; lg+: column headers once at the top. */}
      <h3 className={`mb-1 font-sans text-[11px] font-semibold tracking-normal lg:sr-only ${labelColor}`}>{label}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <QuickAdd label={label} goals={goals} onAdd={onAdd} />
      </div>
    </div>
  );
}

type Goal = { id: string; title: string; area: string };

/** Inline add: title + Enter. The ◎ button links the new task to a goal (optional). */
function QuickAdd({
  label,
  goals,
  onAdd,
  block = false,
}: {
  label: string;
  goals: Goal[];
  onAdd: (title: string, goalId: string | null) => void;
  block?: boolean;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  const [goalId, setGoalId] = useState("");
  const [picking, setPicking] = useState(false);
  const goal = goals.find((g) => g.id === goalId);

  return (
    <form
      className={`flex items-center gap-1 ${block ? "w-full" : "min-w-20 flex-1 basis-20"}`}
      onSubmit={(e) => {
        e.preventDefault();
        const title = value.replace(/\s+/g, " ").trim();
        if (!title) return;
        onAdd(title, goalId || null);
        setValue("");
      }}
    >
      <label htmlFor={id} className="sr-only">Ajouter une tâche : {label}</label>
      <input
        id={id}
        value={value}
        maxLength={120}
        onChange={(e) => setValue(e.target.value)}
        placeholder={goal ? `+ Ajouter (◎ ${goal.title})` : "+ Ajouter"}
        className="min-w-0 flex-1 bg-transparent px-1 py-1 text-[13px] text-text placeholder:text-text-muted/60 focus:border-b focus:border-accent focus:outline-none"
      />
      {goals.length > 0 &&
        (picking ? (
          <select
            autoFocus
            aria-label="Objectif de la nouvelle tâche"
            value={goalId}
            onChange={(e) => {
              setGoalId(e.target.value);
              setPicking(false);
            }}
            onBlur={() => setPicking(false)}
            className="max-w-36 rounded-field border border-border bg-surface px-1.5 py-0.5 text-[11px] text-text"
          >
            <option value="">Sans objectif</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>{g.title}</option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={() => setPicking(true)}
            aria-label={goal ? `Objectif : ${goal.title} (changer)` : "Lier à un objectif"}
            title={goal ? `Objectif : ${goal.title}` : "Lier à un objectif"}
            className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[13px] transition ${
              goal ? `text-white ${AREA_STYLES[normalizeArea(goal.area)].bar}` : "text-text-muted/50 hover:bg-surface-muted hover:text-text"
            }`}
          >
            ◎
          </button>
        ))}
    </form>
  );
}
