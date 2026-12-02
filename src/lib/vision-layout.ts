// Vision board layout math, in PERCENTAGES of a 16:10 canvas.
// Pure functions shared by the browser, Server Actions and the seed script.

export type Rect = { x: number; y: number; w: number; h: number };

export const CANVAS_RATIO = 16 / 10;
export const MIN_W = 10; // % of canvas width
export const MIN_H = 12; // % of canvas height
const GAP = 1; // % gutter in mosaic templates

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Clamp a rect inside the canvas, enforce the minimum size, round to 0.1 %. */
export function clampRect({ x, y, w, h }: Rect): Rect {
  const cw = Math.min(100, Math.max(MIN_W, w));
  const ch = Math.min(100, Math.max(MIN_H, h));
  return {
    x: round1(Math.min(100 - cw, Math.max(0, x))),
    y: round1(Math.min(100 - ch, Math.max(0, y))),
    w: round1(cw),
    h: round1(ch),
  };
}

export function isValidRect(r: Rect): boolean {
  return (
    [r.x, r.y, r.w, r.h].every(Number.isFinite) &&
    r.x >= 0 &&
    r.y >= 0 &&
    r.w >= MIN_W - 0.01 &&
    r.h >= MIN_H - 0.01 &&
    r.x + r.w <= 100.01 &&
    r.y + r.h <= 100.01
  );
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Templates on a cols × rows grid (cells: [col, row, colSpan, rowSpan]),
 * inspired by docs/maquette/vision-board.png. Every cell is used once.
 */
const TEMPLATES: Record<number, { cols: number; rows: number; cells: [number, number, number, number][] }> = {
  1: { cols: 1, rows: 1, cells: [[0, 0, 1, 1]] },
  2: { cols: 2, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
  3: { cols: 3, rows: 2, cells: [[0, 0, 1, 2], [1, 0, 2, 1], [1, 1, 2, 1]] },
  4: { cols: 2, rows: 2, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  5: { cols: 3, rows: 2, cells: [[0, 0, 1, 2], [1, 0, 1, 1], [2, 0, 1, 1], [1, 1, 1, 1], [2, 1, 1, 1]] },
  6: { cols: 4, rows: 2, cells: [[0, 0, 2, 1], [2, 0, 1, 1], [3, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1], [2, 1, 2, 1]] },
  7: { cols: 4, rows: 3, cells: [[0, 0, 1, 2], [1, 0, 2, 1], [3, 0, 1, 2], [1, 1, 1, 1], [2, 1, 1, 1], [0, 2, 2, 1], [2, 2, 2, 1]] },
  // The mockup: tall, wide, tall / small, small / tall, wide, tall.
  8: { cols: 4, rows: 4, cells: [[0, 0, 1, 2], [1, 0, 2, 1], [3, 0, 1, 2], [1, 1, 1, 1], [2, 1, 1, 1], [0, 2, 1, 2], [1, 2, 2, 2], [3, 2, 1, 2]] },
};

/** Non-overlapping mosaic for n items (templates up to 8, then a grid). */
export function mosaicLayout(n: number): Rect[] {
  if (n <= 0) return [];
  let cols: number;
  let rows: number;
  let cells: [number, number, number, number][];
  const t = TEMPLATES[n];
  if (t) {
    ({ cols, rows, cells } = t);
  } else {
    // Grid with roughly square cells on a 16:10 canvas.
    cols = Math.ceil(Math.sqrt(n * CANVAS_RATIO));
    rows = Math.ceil(n / cols);
    cells = Array.from({ length: n }, (_, i) => [i % cols, Math.floor(i / cols), 1, 1]);
  }
  const cw = 100 / cols;
  const ch = 100 / rows;
  return cells.map(([c, r, cs, rs]) => {
    const rect = {
      x: c * cw + GAP / 2,
      y: r * ch + GAP / 2,
      w: cs * cw - GAP,
      h: rs * ch - GAP,
    };
    // Below the minimum size (many items): keep the cell size, it's still a grid.
    return {
      x: round1(rect.x),
      y: round1(rect.y),
      w: round1(Math.max(rect.w, Math.min(MIN_W, cw - GAP))),
      h: round1(Math.max(rect.h, Math.min(MIN_H, ch - GAP))),
    };
  });
}

/**
 * First free spot for a new item that overlaps nothing: tries 25×30 %, then
 * smaller sizes, scanning top→bottom, left→right in 2 % steps.
 * Canvas full: returns a slightly offset top-left rect (the only overlap case).
 */
export function findFreeSlot(existing: Rect[]): Rect {
  const sizes: [number, number][] = [
    [25, 30],
    [20, 24],
    [16, 20],
    [MIN_W, MIN_H],
  ];
  for (const [w, h] of sizes) {
    for (let y = 0; y + h <= 100; y += 2) {
      for (let x = 0; x + w <= 100; x += 2) {
        const candidate = { x, y, w, h };
        if (!existing.some((r) => overlaps(candidate, r))) return candidate;
      }
    }
  }
  const offset = Math.min(existing.length * 2, 40);
  return clampRect({ x: offset, y: offset, w: 25, h: 30 });
}
