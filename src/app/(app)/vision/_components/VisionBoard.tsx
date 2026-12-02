"use client";

import { useState, useTransition } from "react";
import type { VisionTile } from "@/lib/vision";
import type { VisionItemType } from "@/types/database";
import { Sheet } from "@/components/ui/Sheet";
import { buttonClasses } from "@/components/ui/Button";
import { ItemForm, type GoalOption } from "./ItemForm";
import { Tile } from "./Tile";
import { FreeCanvas } from "./FreeCanvas";
import { applyMosaicLayout } from "../actions";
import { FormMessage } from "@/components/ui/FormMessage";

// Repeating span pattern reproducing docs/maquette/vision-board.png:
// tall, wide, tall, normal, normal, tall, wide, tall.
const SPANS = ["row-span-2", "col-span-2", "row-span-2", "", "", "row-span-2", "col-span-2", "row-span-2"];

const TYPE_LABELS: Record<VisionItemType, string> = {
  image: "Image",
  video: "Vidéo",
  link: "Lien",
  note: "Note",
};

const ADD_TITLES: Record<VisionItemType, string> = {
  image: "Ajouter une image",
  video: "Ajouter une vidéo",
  link: "Ajouter un lien",
  note: "Ajouter une note",
};

const EDIT_TITLES: Record<VisionItemType, string> = {
  image: "Modifier l'image",
  video: "Modifier la vidéo",
  link: "Modifier le lien",
  note: "Modifier la note",
};

const DEFAULT_TILES = [
  { word: "Travail", bg: "bg-umber" },
  { word: "Sport", bg: "bg-ink" },
  { word: "Argent", bg: "bg-moss" },
  { word: "Lecture", bg: "bg-taupe" },
  { word: "Prière", bg: "bg-slate" },
  { word: "Meilleure version de moi", bg: "bg-clay-dark" },
];
// Hole-free placement for the 6 default tiles:
// 2 cols: wide / 1+1 / 1+1 / wide · 3 cols: 2+1 / 1+1+1 / 3 · 4 cols: 2+1+1 / 1+1+2.
const DEFAULT_SPANS = [
  "col-span-2",
  "",
  "",
  "",
  "",
  "col-span-2 md:col-span-3 lg:col-span-2",
];

type Panel =
  | { kind: "choose" }
  | { kind: "mosaic" }
  | { kind: "add"; type: VisionItemType }
  | { kind: "edit"; tile: VisionTile };

type VisionBoardProps = {
  userId: string;
  tiles: VisionTile[];
  goals: GoalOption[];
};

const grid =
  "grid grid-flow-row-dense auto-rows-[140px] grid-cols-2 gap-2 rounded-card bg-sand p-2 md:auto-rows-[150px] md:grid-cols-3 lg:grid-cols-4";

export function VisionBoard({ userId, tiles, goals }: VisionBoardProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const goalTitle = (id: string | null) => goals.find((g) => g.id === id)?.title;

  const [mosaicError, setMosaicError] = useState<string | undefined>();
  const [mosaicPending, startMosaic] = useTransition();

  const panelTitle =
    panel?.kind === "add"
      ? ADD_TITLES[panel.type]
      : panel?.kind === "edit"
        ? EDIT_TITLES[panel.tile.type]
        : panel?.kind === "mosaic"
          ? "Modèle mosaïque"
          : "Que veux-tu ajouter ?";

  function applyMosaic() {
    setMosaicError(undefined);
    startMosaic(async () => {
      const result = await applyMosaicLayout();
      if (result.error) return setMosaicError(result.error);
      close();
    });
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(TYPE_LABELS) as VisionItemType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setPanel({ kind: "add", type })}
            className={buttonClasses("dark")}
          >
            + {TYPE_LABELS[type]}
          </button>
        ))}
        {tiles.length > 1 && (
          <button
            type="button"
            onClick={() => setPanel({ kind: "mosaic" })}
            className={buttonClasses("secondary", "hidden md:ml-auto md:inline-flex")}
          >
            Modèle mosaïque
          </button>
        )}
      </div>

      {tiles.length > 0 ? (
        <>
          {/* Phones: automatic grid in z order, no drag & drop. */}
          <div className="flex flex-col gap-2 md:hidden">
            <p className="text-xs text-stone">Compose ton board sur tablette ou ordinateur.</p>
            <div className={grid}>
              {tiles.map((tile, i) => (
                <Tile
                  key={tile.id}
                  tile={tile}
                  index={i}
                  goalTitle={goalTitle(tile.goalId)}
                  className={SPANS[i % SPANS.length]}
                  onEdit={() => setPanel({ kind: "edit", tile })}
                />
              ))}
            </div>
          </div>

          {/* Tablet & desktop: free canvas. */}
          <div className="hidden md:block">
            <FreeCanvas
              tiles={tiles}
              goalTitle={goalTitle}
              onEdit={(tile) => setPanel({ kind: "edit", tile })}
            />
          </div>
        </>
      ) : (
        <div className="relative">
          <div aria-hidden className={`${grid} opacity-60`}>
            {DEFAULT_TILES.map((t, i) => (
              <div
                key={t.word}
                className={`relative flex items-end justify-end overflow-hidden rounded-[14px] p-4 ${t.bg} ${DEFAULT_SPANS[i]}`}
              >
                <p className="text-right text-2xl leading-tight font-extrabold text-white italic text-balance sm:text-3xl">
                  {t.word}
                </p>
              </div>
            ))}
          </div>
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="max-w-sm rounded-card bg-cream p-6 text-center shadow-lg">
              <h2 className="text-2xl font-semibold">Ton vision board est vide</h2>
              <p className="mt-2 text-sm text-stone">
                Ajoute des images, des vidéos, des liens et des notes qui te rappellent
                où tu vas en 2027.
              </p>
              <button
                type="button"
                onClick={() => setPanel({ kind: "choose" })}
                className={buttonClasses("primary", "mt-5")}
              >
                Créer mon vision board
              </button>
            </div>
          </div>
        </div>
      )}

      <Sheet open={panel !== null} onClose={close} title={panelTitle}>
        {panel?.kind === "mosaic" && (
          <div className="flex flex-col gap-4">
            <p className="text-stone">
              Tous les éléments vont être réorganisés en une mosaïque propre, sans
              chevauchement. <strong className="text-ink">Ta composition actuelle sera remplacée.</strong>
            </p>
            <FormMessage error={mosaicError} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={applyMosaic} disabled={mosaicPending} className={buttonClasses("primary")}>
                {mosaicPending ? "Réorganisation…" : "Réorganiser"}
              </button>
              <button type="button" onClick={close} className={buttonClasses("secondary")}>
                Annuler
              </button>
            </div>
          </div>
        )}
        {panel?.kind === "choose" && (
          <div className="grid grid-cols-2 gap-3">
            {(Object.keys(TYPE_LABELS) as VisionItemType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setPanel({ kind: "add", type })}
                className="rounded-card border border-line bg-white p-5 text-left font-display text-xl font-semibold transition hover:border-clay"
              >
                + {TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        )}
        {panel?.kind === "add" && (
          <ItemForm key={`add-${panel.type}`} userId={userId} goals={goals} type={panel.type} onDone={close} />
        )}
        {panel?.kind === "edit" && (
          <ItemForm
            key={`edit-${panel.tile.id}`}
            userId={userId}
            goals={goals}
            type={panel.tile.type}
            tile={panel.tile}
            onDone={close}
          />
        )}
      </Sheet>
    </>
  );
}
