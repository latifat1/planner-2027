// Day labels (calendar): pure helpers shared by server and client. Tested by day-labels.test.ts.
import type { TileColor } from "@/types/database";

export const MAX_DAY_LABELS = 8;
export const MAX_LABEL_NAME = 20;

/** Created once by ensure_default_day_labels() (keep in sync with the migration). */
export const DEFAULT_DAY_LABELS: { name: string; color: TileColor }[] = [
  { name: "Urgent", color: "clay" },
  { name: "Important", color: "umber" },
  { name: "À préparer", color: "ocean" },
  { name: "Repos", color: "sage" },
  { name: "Rendez-vous", color: "slate" },
  { name: "Perso", color: "moss" },
];

/** Opacity of the day tint, checked for AA contrast in every theme (always over `surface`). */
export const LABEL_TINT_ALPHA = 0.14;

/**
 * The `tile-*-text` shade is used (dark on light themes, light on dark themes),
 * so the tint and stripe stay visible everywhere. Literal classes for Tailwind.
 */
export const LABEL_TINT: Record<TileColor, string> = {
  clay: "bg-tile-clay-text/14",
  sage: "bg-tile-sage-text/14",
  ocean: "bg-tile-ocean-text/14",
  umber: "bg-tile-umber-text/14",
  taupe: "bg-tile-taupe-text/14",
  moss: "bg-tile-moss-text/14",
  slate: "bg-tile-slate-text/14",
  ink: "bg-tile-ink-text/14",
};

/** 4 px stripe and dots (non-text, ≥ 3:1 against surface). */
export const LABEL_SOLID: Record<TileColor, string> = {
  clay: "bg-tile-clay-text",
  sage: "bg-tile-sage-text",
  ocean: "bg-tile-ocean-text",
  umber: "bg-tile-umber-text",
  taupe: "bg-tile-taupe-text",
  moss: "bg-tile-moss-text",
  slate: "bg-tile-slate-text",
  ink: "bg-tile-ink-text",
};

/** Trimmed, inner spaces collapsed; null if empty or too long. */
export function normalizeLabelName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const name = v.trim().replace(/\s+/g, " ");
  return name.length >= 1 && name.length <= MAX_LABEL_NAME ? name : null;
}
