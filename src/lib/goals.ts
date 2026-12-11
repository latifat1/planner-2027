import type { TileColor } from "@/types/database";

/** Goal areas (stored as text in goals.area). */
export const GOAL_AREAS = [
  "Travail",
  "Argent",
  "Sport",
  "Santé",
  "Relations",
  "Spiritualité",
  "Développement perso",
  "Autre",
] as const;

export type GoalArea = (typeof GOAL_AREAS)[number];

export const isGoalArea = (v: unknown): v is GoalArea =>
  typeof v === "string" && (GOAL_AREAS as readonly string[]).includes(v);

/** Unknown/legacy areas display as "Autre". */
export const normalizeArea = (v: string): GoalArea => (isGoalArea(v) ? v : "Autre");

/** Text + bar color per area (all from globals.css tokens, readable on white). */
export const AREA_STYLES: Record<GoalArea, { text: string; bar: string }> = {
  Travail: { text: "text-accent-text", bar: "bg-accent" },
  Argent: { text: "text-tile-sage-text", bar: "bg-tile-sage" },
  Sport: { text: "text-tile-ocean-text", bar: "bg-tile-ocean" },
  Santé: { text: "text-tile-moss-text", bar: "bg-tile-moss" },
  Relations: { text: "text-tile-taupe-text", bar: "bg-tile-taupe" },
  Spiritualité: { text: "text-tile-umber-text", bar: "bg-tile-umber" },
  "Développement perso": { text: "text-tile-slate-text", bar: "bg-tile-slate" },
  Autre: { text: "text-text-muted", bar: "bg-text-muted" },
};

/** Tile background colors (vision_items.color). */
export const TILE_COLORS: TileColor[] = ["clay", "sage", "ocean", "umber", "taupe", "moss", "slate", "ink"];

export const TILE_BG: Record<TileColor, string> = {
  clay: "bg-tile-clay",
  sage: "bg-tile-sage",
  ocean: "bg-tile-ocean",
  umber: "bg-tile-umber",
  taupe: "bg-tile-taupe",
  moss: "bg-tile-moss",
  slate: "bg-tile-slate",
  ink: "bg-tile-ink",
};

export const TILE_COLOR_LABELS: Record<TileColor, string> = {
  clay: "Terracotta",
  sage: "Vert",
  ocean: "Bleu",
  umber: "Brun",
  taupe: "Taupe",
  moss: "Mousse",
  slate: "Ardoise",
  ink: "Encre",
};

export const isTileColor = (v: unknown): v is TileColor =>
  typeof v === "string" && (TILE_COLORS as string[]).includes(v);
