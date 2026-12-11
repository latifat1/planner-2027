"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Rnd } from "react-rnd";
import type { VisionTile } from "@/lib/vision";
import { CANVAS_RATIO, MIN_H, MIN_W, clampRect, type Rect } from "@/lib/vision-layout";
import { updateItemLayout } from "../actions";
import { NO_DRAG, Tile } from "./Tile";

type Box = Rect & { z: number };
type Layout = Record<string, Box>;

const CLICK_TOLERANCE_PX = 4;
/** Below this the canvas would be unusable: let the page scroll instead. */
const MIN_CANVAS_WIDTH = 480;
const KEYBOARD_SAVE_DELAY_MS = 500;

const toLayout = (tiles: VisionTile[]): Layout =>
  Object.fromEntries(tiles.map((t) => [t.id, { x: t.x, y: t.y, w: t.w, h: t.h, z: t.z }]));

type FreeCanvasProps = {
  tiles: VisionTile[];
  goalTitle: (goalId: string | null) => string | undefined;
  onEdit: (tile: VisionTile) => void;
  /**
   * "page": fit under the page header, in the visible height.
   * "fill": fill the parent box (fullscreen mode).
   */
  fit?: "page" | "fill";
};

/**
 * Free 16:9 canvas (md+): drag to move, bottom-right corner to resize.
 * Positions are % of the canvas, so the composition is identical on every screen.
 * One save per gesture (optimistic, rolled back on failure).
 */
export function FreeCanvas({ tiles, goalTitle, onEdit, fit = "page" }: FreeCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Layout from the server; resync when fresh server data arrives.
  const serverLayout = useMemo(() => toLayout(tiles), [tiles]);
  const [layout, setLayout] = useState<Layout>(serverLayout);
  const [lastServerLayout, setLastServerLayout] = useState(serverLayout);
  if (serverLayout !== lastServerLayout) {
    setLastServerLayout(serverLayout);
    setLayout(serverLayout);
  }

  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [, startTransition] = useTransition();

  // Gesture bookkeeping (not state: no re-render needed).
  const gesture = useRef<{ id: string; startX: number; startY: number; before: Box; z: number } | null>(null);
  const keyboard = useRef<Record<string, { before: Box; timer: ReturnType<typeof setTimeout>; next: Box }>>({});

  // Measure the canvas (percent ↔ px).
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Full available width; only narrower (and centered) when the visible height
  // is really short: max width = available height × 16/9.
  // "page": available height = viewport − canvas top − bottom reserve.
  // "fill": the frame's own box (fullscreen).
  const frameRef = useRef<HTMLDivElement>(null);
  const [maxWidth, setMaxWidth] = useState<number | null>(null);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const compute = () => {
      if (frame.offsetParent === null) return; // hidden (phone layout)
      if (fit === "fill") {
        setMaxWidth(Math.floor(Math.min(frame.clientWidth, frame.clientHeight * CANVAS_RATIO)));
        return;
      }
      const top = frame.getBoundingClientRect().top + window.scrollY;
      // Bottom reserve: layout padding (lg / xl) or the fixed bottom tab bar (< lg).
      const reserve = window.innerWidth >= 1280 ? 32 : window.innerWidth >= 1024 ? 24 : 112;
      const available = window.innerHeight - top - reserve;
      setMaxWidth(Math.max(MIN_CANVAS_WIDTH, Math.floor(available * CANVAS_RATIO)));
    };
    // ResizeObserver fires once on observe (initial measure), then on width changes;
    // the resize listener covers height-only window changes.
    const observer = new ResizeObserver(compute);
    observer.observe(document.documentElement);
    observer.observe(frame);
    window.addEventListener("resize", compute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", compute);
    };
  }, [fit]);

  // Flush pending keyboard saves on unmount.
  useEffect(() => {
    const pending = keyboard.current;
    return () => Object.values(pending).forEach((p) => clearTimeout(p.timer));
  }, []);

  const topZ = () => Math.max(0, ...Object.values(layout).map((b) => b.z));

  function setBox(id: string, box: Box) {
    setLayout((l) => ({ ...l, [id]: box }));
  }

  /** Optimistic save; rolls back to `before` on failure. */
  function commit(id: string, next: Box, before: Box) {
    setBox(id, next);
    setError(null);
    startTransition(async () => {
      const result = await updateItemLayout(id, next);
      if (result.error) {
        setBox(id, before);
        setError(result.error);
      }
    });
  }

  const pct = {
    x: (px: number) => (px / size.w) * 100,
    y: (px: number) => (px / size.h) * 100,
  };

  // ------------------------------------------------------------------ gestures
  function beginGesture(id: string, x: number, y: number) {
    const before = layout[id];
    const z = before.z >= topZ() ? before.z : topZ() + 1; // grabbed item goes on top
    gesture.current = { id, startX: x, startY: y, before, z };
    if (z !== before.z) setBox(id, { ...before, z });
  }

  function endDrag(tile: VisionTile, x: number, y: number) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== tile.id) return;
    const moved = Math.hypot(x - g.startX, y - g.startY) > CLICK_TOLERANCE_PX;
    if (!moved) {
      // Simple click: open the edit panel, keep the previous stacking.
      setBox(tile.id, g.before);
      onEdit(tile);
      return;
    }
    const rect = clampRect({ x: pct.x(x), y: pct.y(y), w: g.before.w, h: g.before.h });
    commit(tile.id, { ...rect, z: g.z }, g.before);
  }

  function endResize(tile: VisionTile, el: HTMLElement, x: number, y: number) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== tile.id) return;
    const rect = clampRect({
      x: pct.x(x),
      y: pct.y(y),
      w: pct.x(el.offsetWidth),
      h: pct.y(el.offsetHeight),
    });
    commit(tile.id, { ...rect, z: g.z }, g.before);
  }

  // ------------------------------------------------------------------ keyboard
  function onKeyDown(e: React.KeyboardEvent, tile: VisionTile) {
    if (e.target !== e.currentTarget) return; // ignore keys from inner buttons
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onEdit(tile);
      return;
    }
    const step = e.shiftKey ? 5 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault();

    const current = layout[tile.id];
    const pending = keyboard.current[tile.id];
    const before = pending?.before ?? current;
    const next = { ...clampRect({ ...current, x: current.x + d[0], y: current.y + d[1] }), z: current.z };
    setBox(tile.id, next);
    setAnnouncement(`Position : ${Math.round(next.x)} %, ${Math.round(next.y)} %`);

    // One save per series of key presses.
    if (pending) clearTimeout(pending.timer);
    keyboard.current[tile.id] = {
      before,
      next,
      timer: setTimeout(() => flushKeyboard(tile.id), KEYBOARD_SAVE_DELAY_MS),
    };
  }

  function flushKeyboard(id: string) {
    const pending = keyboard.current[id];
    if (!pending) return;
    clearTimeout(pending.timer);
    delete keyboard.current[id];
    commit(id, pending.next, pending.before);
  }

  const ready = size.w > 0;

  return (
    <div className={`flex flex-col gap-2 ${fit === "fill" ? "min-h-0 flex-1" : ""}`}>
      {error && (
        <p role="alert" className="rounded-field bg-accent/10 px-4 py-2 text-sm text-accent-text">
          {error}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div
        ref={frameRef}
        className={`flex w-full justify-center ${fit === "fill" ? "min-h-0 flex-1 items-center" : ""}`}
      >
      <div
        ref={canvasRef}
        data-testid="vision-canvas"
        style={{ aspectRatio: CANVAS_RATIO, ...(maxWidth ? { maxWidth } : {}) }}
        className="relative isolate w-full overflow-hidden rounded-card bg-surface-muted"
      >
        {ready &&
          tiles.map((tile, i) => {
            const box = layout[tile.id];
            if (!box) return null;
            return (
              <Rnd
                key={tile.id}
                bounds="parent"
                cancel={`.${NO_DRAG}`}
                size={{ width: (box.w / 100) * size.w, height: (box.h / 100) * size.h }}
                position={{ x: (box.x / 100) * size.w, y: (box.y / 100) * size.h }}
                minWidth={(MIN_W / 100) * size.w}
                minHeight={(MIN_H / 100) * size.h}
                enableResizing={{ bottomRight: true }}
                resizeHandleStyles={{
                  bottomRight: { width: 28, height: 28, right: 0, bottom: 0, cursor: "nwse-resize" },
                }}
                resizeHandleComponent={{
                  bottomRight: (
                    <span
                      aria-hidden
                      className="absolute right-0 bottom-0 size-6 rounded-tl-[10px] rounded-br-[14px] bg-background/95 shadow-sm"
                    />
                  ),
                }}
                style={{ zIndex: box.z }}
                className="touch-none"
                onDragStart={(_e, d) => beginGesture(tile.id, d.x, d.y)}
                onDragStop={(_e, d) => endDrag(tile, d.x, d.y)}
                onResizeStart={() =>
                  beginGesture(tile.id, (box.x / 100) * size.w, (box.y / 100) * size.h)
                }
                onResizeStop={(_e, _dir, el, _delta, pos) => endResize(tile, el, pos.x, pos.y)}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-roledescription="élément déplaçable"
                  aria-label={`${tile.word || "Élément"} — Entrée pour modifier, flèches pour déplacer (Maj pour aller plus vite)`}
                  data-testid="canvas-item"
                  onKeyDown={(e) => onKeyDown(e, tile)}
                  onBlur={() => flushKeyboard(tile.id)}
                  className="size-full cursor-grab rounded-[14px] outline-none focus-visible:ring-4 focus-visible:ring-accent active:cursor-grabbing"
                >
                  <Tile
                    mode="canvas"
                    tile={tile}
                    index={i}
                    goalTitle={goalTitle(tile.goalId)}
                    onEdit={() => onEdit(tile)}
                  />
                </div>
              </Rnd>
            );
          })}
      </div>
      </div>
    </div>
  );
}
