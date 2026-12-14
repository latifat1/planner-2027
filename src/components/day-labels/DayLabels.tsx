"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { formatLongDay } from "@/lib/calendar";
import { TILE_COLORS, TILE_COLOR_LABELS } from "@/lib/goals";
import { LABEL_SOLID, MAX_DAY_LABELS, MAX_LABEL_NAME, normalizeLabelName } from "@/lib/day-labels";
import type { DayLabelInfo, DayLabelsData } from "@/lib/day-labels-data";
import type { TileColor } from "@/types/database";
import { createDayLabel, deleteDayLabel, setDayMark, updateDayLabel } from "@/app/(app)/day-label-actions";
import { Sheet } from "@/components/ui/Sheet";
import { FormMessage } from "@/components/ui/FormMessage";
import { buttonClasses } from "@/components/ui/Button";
import { fieldClasses } from "@/components/ui/fields";
import { CloseIcon } from "@/components/icons";

// ===========================================================================
// Context: labels + marks (optimistic), filter, quick menu, manage sheet
// ===========================================================================

type MenuState = { iso: string; x: number; y: number; returnFocus: HTMLElement | null };

type LabelAction =
  | { type: "add"; label: DayLabelInfo }
  | { type: "update"; id: string; patch: Partial<Pick<DayLabelInfo, "name" | "color">> }
  | { type: "delete"; id: string };

type Ctx = {
  ready: boolean;
  labels: DayLabelInfo[];
  /** Total marked days per label (all dates), for the delete confirmation. */
  usage: Record<string, number>;
  labelOf: (iso: string) => DayLabelInfo | undefined;
  /** Label ids per day, only days whose label still exists. */
  marks: Record<string, string>;
  setMark: (iso: string, labelId: string | null) => void;
  filter: string | null;
  setFilter: (id: string | null) => void;
  /** True when a filter is on and this day does not carry the filtered label. */
  dimmed: (iso: string) => boolean;
  openMenu: (state: MenuState) => void;
  openManage: () => void;
  error: string | null;
};

const DayLabelsContext = createContext<Ctx | null>(null);

export function useDayLabels() {
  const ctx = useContext(DayLabelsContext);
  if (!ctx) throw new Error("useDayLabels outside <DayLabelsProvider>");
  return ctx;
}

export function DayLabelsProvider({ data, children }: { data: DayLabelsData; children: ReactNode }) {
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilterState] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [manageOpen, setManageOpen] = useState(false);

  const [labels, applyLabel] = useOptimistic(data.labels, (state: DayLabelInfo[], a: LabelAction) => {
    if (a.type === "add") return [...state, a.label];
    if (a.type === "delete") return state.filter((l) => l.id !== a.id);
    return state.map((l) => (l.id === a.id ? { ...l, ...a.patch } : l));
  });
  const [rawMarks, applyMark] = useOptimistic(
    data.marks,
    (state: Record<string, string>, m: { iso: string; labelId: string | null }) => {
      const next = { ...state };
      if (m.labelId) next[m.iso] = m.labelId;
      else delete next[m.iso];
      return next;
    },
  );

  const byId = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);
  // A deleted label takes its marks with it (cascade), also optimistically.
  const marks = useMemo(
    () => Object.fromEntries(Object.entries(rawMarks).filter(([, id]) => byId.has(id))),
    [rawMarks, byId],
  );
  const activeFilter = filter && byId.has(filter) ? filter : null;

  const run = useCallback(
    (optimistic: () => void, action: () => Promise<{ error?: string }>) => {
      setError(null);
      startTransition(async () => {
        optimistic();
        const r = await action();
        if (r.error) setError(r.error);
      });
    },
    [],
  );

  const ctx: Ctx = {
    ready: data.ready,
    labels,
    usage: data.usage,
    labelOf: (iso) => byId.get(marks[iso] ?? ""),
    marks,
    setMark: (iso, labelId) => {
      if ((marks[iso] ?? null) === labelId) return;
      run(() => applyMark({ iso, labelId }), () => setDayMark(iso, labelId));
    },
    filter: activeFilter,
    setFilter: setFilterState,
    dimmed: (iso) => activeFilter !== null && marks[iso] !== activeFilter,
    openMenu: (s) => setMenu((m) => (m?.iso === s.iso ? m : s)),
    openManage: () => setManageOpen(true),
    error,
  };

  return (
    <DayLabelsContext.Provider value={ctx}>
      {children}
      {menu && data.ready && <LabelMenu state={menu} onClose={() => setMenu(null)} />}
      <Sheet open={manageOpen} onClose={() => setManageOpen(false)} title="Mes étiquettes">
        {manageOpen && (
          <ManageLabels
            labels={labels}
            usage={data.usage}
            onAdd={(name, color) =>
              run(
                () => applyLabel({ type: "add", label: { id: `tmp-${Date.now()}`, name, color, position: 999 } }),
                () => createDayLabel(name, color),
              )
            }
            onUpdate={(id, patch) => run(() => applyLabel({ type: "update", id, patch }), () => updateDayLabel(id, patch))}
            onDelete={(id) => run(() => applyLabel({ type: "delete", id }), () => deleteDayLabel(id))}
            error={error}
          />
        )}
      </Sheet>
    </DayLabelsContext.Provider>
  );
}

// ===========================================================================
// Opening the quick menu: right click, long press (touch), Shift+F10 / Menu key
// ===========================================================================

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;

/** Props to spread on a day button. Long press does not also open the day. */
export function useDayMenuTrigger(iso: string) {
  const { openMenu, ready } = useDayLabels();
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longPressed = useRef(false);

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };
  useEffect(() => clear, []);

  if (!ready) return {};

  return {
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      // Keyboard-opened context menus have no pointer position inside the day.
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      openMenu({ iso, x: inside ? e.clientX : r.left + 8, y: inside ? e.clientY : r.bottom - 4, returnFocus: el });
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      longPressed.current = false;
      if (e.pointerType === "mouse") return;
      clear();
      const el = e.currentTarget;
      const { clientX: x, clientY: y } = e;
      start.current = { x, y };
      timer.current = window.setTimeout(() => {
        longPressed.current = true;
        navigator.vibrate?.(10);
        openMenu({ iso, x, y, returnFocus: el });
        clear();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onClickCapture: (e: React.MouseEvent) => {
      if (longPressed.current) {
        longPressed.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}

// ===========================================================================
// Quick menu
// ===========================================================================

function LabelMenu({ state, onClose }: { state: MenuState; onClose: () => void }) {
  const { labels, marks, setMark } = useDayLabels();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const current = marks[state.iso] ?? null;
  const options: { id: string | null; name: string; color?: TileColor }[] = [
    ...labels.map((l) => ({ id: l.id, name: l.name, color: l.color })),
    { id: null, name: "Aucune" },
  ];

  const close = useCallback(
    (restoreFocus: boolean) => {
      onClose();
      if (restoreFocus) state.returnFocus?.focus();
    },
    [onClose, state.returnFocus],
  );

  // Place it at the pointer, inside the viewport.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(state.x, window.innerWidth - width - 8));
    const top = state.y + height + 8 > window.innerHeight ? Math.max(8, state.y - height) : state.y;
    setPos({ left, top });
  }, [state.x, state.y]);

  useEffect(() => {
    if (!pos) return;
    const items = ref.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    (ref.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? items?.[0])?.focus();
  }, [pos]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close(false);
    };
    const onScroll = () => close(false);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [close]);

  function onKeyDown(e: React.KeyboardEvent) {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") close(false);
  }

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Étiquette du ${formatLongDay(state.iso).toLowerCase()}`}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={pos ?? { left: state.x, top: state.y, visibility: "hidden" }}
      className="fixed z-50 flex w-52 flex-col rounded-field border border-border bg-surface p-1.5 text-text shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)]"
    >
      <p aria-hidden className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.15em] text-text-muted uppercase">
        Étiquette
      </p>
      {options.map((o) => {
        const checked = o.id === current;
        return (
          <button
            key={o.id ?? "none"}
            type="button"
            role="menuitemradio"
            aria-checked={checked}
            tabIndex={-1}
            onClick={() => {
              setMark(state.iso, o.id);
              close(true);
            }}
            className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm outline-offset-[-2px] hover:bg-surface-muted focus-visible:bg-surface-muted ${
              checked ? "font-semibold" : ""
            }`}
          >
            {o.color ? (
              <span aria-hidden className={`size-3 shrink-0 rounded-full ${LABEL_SOLID[o.color]}`} />
            ) : (
              <span aria-hidden className="size-3 shrink-0 rounded-full border border-text-muted" />
            )}
            <span className="min-w-0 flex-1 truncate">{o.name}</span>
            {checked && <span aria-hidden className="text-accent-text">✓</span>}
          </button>
        );
      })}
    </div>
  );
}

// ===========================================================================
// Small pieces used by the calendar, week and home
// ===========================================================================

/** Colored dot + name, in text color (readable on the tint). */
export function LabelTag({ label, className = "" }: { label: DayLabelInfo; className?: string }) {
  return (
    <span className={`flex min-w-0 items-center gap-1 text-[11px] font-medium text-text ${className}`}>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${LABEL_SOLID[label.color]}`} />
      <span className="truncate">{label.name}</span>
    </span>
  );
}

/** Legend above the grid: one filter button per label (count this month) + "Gérer mes étiquettes". */
export function LabelLegend() {
  const { ready, labels, marks, filter, setFilter, openManage, error } = useDayLabels();
  if (!ready) return null;
  const counts: Record<string, number> = {};
  for (const id of Object.values(marks)) counts[id] = (counts[id] ?? 0) + 1;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par étiquette">
        {labels.map((l) => {
          const on = filter === l.id;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(on ? null : l.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                on
                  ? "border-text bg-secondary text-on-secondary"
                  : filter
                    ? "border-border bg-surface text-text-muted hover:text-text"
                    : "border-border bg-surface text-text hover:border-text-muted"
              }`}
            >
              <span aria-hidden className={`size-2.5 rounded-full ${LABEL_SOLID[l.color]} ${on ? "ring-2 ring-on-secondary" : ""}`} />
              {l.name}
              {!!counts[l.id] && <span className={on ? "text-on-secondary/80" : "text-text-muted"}>{counts[l.id]}</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={openManage}
          className="rounded-full px-3 py-1.5 text-xs font-medium text-accent-text underline-offset-4 hover:underline"
        >
          Gérer mes étiquettes
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {filter ? `Filtre : ${labels.find((l) => l.id === filter)?.name}. Les autres jours sont atténués.` : ""}
      </p>
      {error && <FormMessage error={error} />}
      <p className="hidden text-[11px] text-text-muted md:block">Clic droit sur un jour pour lui donner une étiquette.</p>
      <p className="text-[11px] text-text-muted md:hidden">Appui long sur un jour pour lui donner une étiquette.</p>
    </div>
  );
}

/** "Étiquette" choice in the day panel: Aucune + every label (native radios, arrows work). */
export function DayLabelPicker({ iso }: { iso: string }) {
  const { ready, labels, marks, setMark, openManage } = useDayLabels();
  const name = useId();
  if (!ready) return null;
  const current = marks[iso] ?? null;
  const pill =
    "flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-text transition hover:border-text-muted peer-checked:border-text peer-checked:bg-secondary peer-checked:text-on-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent";

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-xs font-semibold tracking-[0.15em] text-accent-text uppercase">Étiquette</legend>
      <div className="flex flex-wrap gap-1.5">
        {[{ id: null as string | null, name: "Aucune", color: null as TileColor | null }, ...labels].map((l) => (
          <label key={l.id ?? "none"} className="relative">
            <input
              type="radio"
              name={name}
              className="peer sr-only"
              checked={current === l.id}
              onChange={() => setMark(iso, l.id)}
            />
            <span className={pill}>
              {l.color ? (
                <span aria-hidden className={`size-2.5 rounded-full ${LABEL_SOLID[l.color]}`} />
              ) : (
                <span aria-hidden className="size-2.5 rounded-full border border-current opacity-70" />
              )}
              {l.name}
            </span>
          </label>
        ))}
      </div>
      <button type="button" onClick={openManage} className="w-fit text-xs font-medium text-accent-text hover:underline">
        Gérer mes étiquettes
      </button>
    </fieldset>
  );
}

// ===========================================================================
// Manage sheet: rename, color, add, delete
// ===========================================================================

function ColorChoice({
  value,
  onChange,
  legend,
}: {
  value: TileColor;
  onChange: (c: TileColor) => void;
  legend: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {TILE_COLORS.map((c) => (
          <label key={c} className="relative" title={TILE_COLOR_LABELS[c]}>
            <input
              type="radio"
              name={name}
              value={c}
              checked={value === c}
              onChange={() => onChange(c)}
              className="peer sr-only"
              aria-label={TILE_COLOR_LABELS[c]}
            />
            <span
              aria-hidden
              className={`block size-6 cursor-pointer rounded-full border border-border ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-text peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${LABEL_SOLID[c]}`}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ManageLabels({
  labels,
  usage,
  onAdd,
  onUpdate,
  onDelete,
  error,
}: {
  labels: DayLabelInfo[];
  usage: Record<string, number>;
  onAdd: (name: string, color: TileColor) => void;
  onUpdate: (id: string, patch: { name?: string; color?: TileColor }) => void;
  onDelete: (id: string) => void;
  error: string | null;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<TileColor>("clay");
  const [localError, setLocalError] = useState<string | null>(null);
  const full = labels.length >= MAX_DAY_LABELS;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const name = normalizeLabelName(newName);
    if (!name) return setLocalError(`Nom : 1 à ${MAX_LABEL_NAME} caractères.`);
    setLocalError(null);
    onAdd(name, newColor);
    setNewName("");
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-text-muted">
        Jusqu&apos;à {MAX_DAY_LABELS} étiquettes. Une seule par jour : clic droit (ou appui long) sur un jour du calendrier.
      </p>

      <ul className="flex flex-col gap-2">
        {labels.map((l) => {
          const count = usage[l.id] ?? 0;
          return (
            <li key={l.id} className="rounded-field border border-border bg-surface p-3">
              {confirming === l.id ? (
                <div className="flex flex-col gap-3" role="alert">
                  <p className="text-sm text-text">
                    Supprimer « {l.name} » ?{" "}
                    {count
                      ? `${count} jour${count > 1 ? "s" : ""} perdr${count > 1 ? "ont" : "a"} cette étiquette.`
                      : "Aucun jour ne la porte."}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirming(null);
                        onDelete(l.id);
                      }}
                      className={buttonClasses("primary")}
                    >
                      Supprimer
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className={buttonClasses("secondary")}>
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className={`size-3 shrink-0 rounded-full ${LABEL_SOLID[l.color]}`} />
                    <NameInput label={l} onSave={(name) => onUpdate(l.id, { name })} />
                    <button
                      type="button"
                      onClick={() => setConfirming(l.id)}
                      aria-label={`Supprimer l'étiquette ${l.name}`}
                      disabled={l.id.startsWith("tmp-")}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full text-text-muted transition hover:bg-surface-muted hover:text-text disabled:opacity-40"
                    >
                      <CloseIcon className="size-4" />
                    </button>
                  </div>
                  <ColorChoice
                    legend={`Couleur de ${l.name}`}
                    value={l.color}
                    onChange={(color) => onUpdate(l.id, { color })}
                  />
                </div>
              )}
            </li>
          );
        })}
        {!labels.length && <li className="text-sm text-text-muted">Aucune étiquette pour l&apos;instant.</li>}
      </ul>

      <form onSubmit={add} className="flex flex-col gap-3 rounded-field border border-dashed border-border p-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
          Nouvelle étiquette
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={MAX_LABEL_NAME}
            disabled={full}
            placeholder="Ex. : Voyage"
            className={fieldClasses}
          />
        </label>
        <ColorChoice legend="Couleur de la nouvelle étiquette" value={newColor} onChange={setNewColor} />
        <button type="submit" disabled={full} className={buttonClasses("dark", "w-fit")}>
          + Ajouter
        </button>
        {full && (
          <p className="text-xs text-text-muted">
            {MAX_DAY_LABELS} étiquettes maximum : supprime-en une pour en créer une autre.
          </p>
        )}
      </form>

      <FormMessage error={localError ?? error ?? undefined} />
    </div>
  );
}

/** Saved on blur or Enter; an invalid name goes back to the previous one. */
function NameInput({ label, onSave }: { label: DayLabelInfo; onSave: (name: string) => void }) {
  const [value, setValue] = useState(label.name);
  const [last, setLast] = useState(label.name);
  if (label.name !== last) {
    setLast(label.name);
    setValue(label.name);
  }
  const commit = () => {
    const name = normalizeLabelName(value);
    if (!name) return setValue(label.name);
    if (name !== label.name) onSave(name);
    setValue(name);
  };
  return (
    <input
      aria-label={`Nom de l'étiquette ${label.name}`}
      value={value}
      maxLength={MAX_LABEL_NAME}
      disabled={label.id.startsWith("tmp-")}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
      className={`${fieldClasses} min-w-0 flex-1 py-2`}
    />
  );
}
