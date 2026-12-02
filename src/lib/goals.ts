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
  Travail: { text: "text-clay-dark", bar: "bg-clay" },
  Argent: { text: "text-sage", bar: "bg-sage" },
  Sport: { text: "text-ocean", bar: "bg-ocean" },
  Santé: { text: "text-moss", bar: "bg-moss" },
  Relations: { text: "text-taupe", bar: "bg-taupe" },
  Spiritualité: { text: "text-umber", bar: "bg-umber" },
  "Développement perso": { text: "text-slate", bar: "bg-slate" },
  Autre: { text: "text-stone", bar: "bg-stone" },
};

/** Tile background colors (vision_items.color). */
export const TILE_COLORS: TileColor[] = ["clay", "sage", "ocean", "umber", "taupe", "moss", "slate", "ink"];

export const TILE_BG: Record<TileColor, string> = {
  clay: "bg-clay-dark",
  sage: "bg-sage",
  ocean: "bg-ocean",
  umber: "bg-umber",
  taupe: "bg-taupe",
  moss: "bg-moss",
  slate: "bg-slate",
  ink: "bg-ink",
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
