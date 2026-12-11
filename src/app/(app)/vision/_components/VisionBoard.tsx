"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { VisionTile } from "@/lib/vision";
import type { VisionItemType } from "@/types/database";
import { Sheet } from "@/components/ui/Sheet";
import { buttonClasses } from "@/components/ui/Button";
import { ItemForm, type GoalOption } from "./ItemForm";
import { Tile } from "./Tile";
import { FreeCanvas } from "./FreeCanvas";
import { applyMosaicLayout } from "../actions";
import { FormMessage } from "@/components/ui/FormMessage";
import { CloseIcon, ExpandIcon, InfoIcon } from "@/components/icons";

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
  { word: "Travail", bg: "bg-tile-umber" },
  { word: "Sport", bg: "bg-tile-ink" },
  { word: "Argent", bg: "bg-tile-moss" },
  { word: "Lecture", bg: "bg-tile-taupe" },
  { word: "Prière", bg: "bg-tile-slate" },
  { word: "Meilleure version de moi", bg: "bg-tile-clay" },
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
  "grid grid-flow-row-dense auto-rows-[140px] grid-cols-2 gap-2 rounded-card bg-surface-muted p-2 md:auto-rows-[150px] md:grid-cols-3 lg:grid-cols-4";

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

  // ------------------------------------------------------------ fullscreen
  // Fullscreen API when available; otherwise a fixed overlay (same layout).
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  async function enterFullscreen() {
    setFullscreen(true);
    try {
      await fullscreenRef.current?.requestFullscreen?.();
    } catch {
      // Not allowed / not supported: the overlay alone is the fallback.
    }
  }

  function exitFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    setFullscreen(false);
  }

  useEffect(() => {
    if (!fullscreen) return;
    // Native fullscreen: Escape exits it → leave our mode too.
    const onChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    // Overlay fallback: Escape exits (unless a panel is open: it closes first).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.fullscreenElement) return;
      if (document.querySelector("dialog[open]")) return;
      setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden"; // no page scroll behind the overlay
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [fullscreen]);

  function applyMosaic() {
    setMosaicError(undefined);
    startMosaic(async () => {
      const result = await applyMosaicLayout();
      if (result.error) return setMosaicError(result.error);
      close();
    });
  }

  const addButtons = (Object.keys(TYPE_LABELS) as VisionItemType[]).map((type) => (
    <button
      key={type}
      type="button"
      onClick={() => setPanel({ kind: "add", type })}
      className={buttonClasses("dark", "lg:px-4 lg:py-2")}
    >
      + {TYPE_LABELS[type]}
    </button>
  ));

  const mosaicButton = tiles.length > 1 && (
    <button
      type="button"
      onClick={() => setPanel({ kind: "mosaic" })}
      className={buttonClasses("secondary", "lg:px-4 lg:py-2")}
    >
      Modèle mosaïque
    </button>
  );

  return (
    <>
      {/* Toolbar. lg+: compact single line with the page title (the page
          header is hidden there) and the help text in a tooltip. */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-3 hidden text-3xl font-semibold text-text lg:block xl:text-4xl">Vision 2027</h1>
        {addButtons}
        <div className="hidden items-center gap-2 md:ml-auto md:flex">
          {mosaicButton}
          <span className="group relative hidden lg:inline-flex">
            <button
              type="button"
              aria-describedby="vision-help"
              aria-label="Aide"
              className="flex size-10 items-center justify-center rounded-full text-text-muted transition hover:bg-surface-muted hover:text-text"
            >
              <InfoIcon />
            </button>
            <span
              id="vision-help"
              role="tooltip"
              className="invisible absolute top-full right-0 z-40 mt-2 w-72 rounded-field bg-inverse px-4 py-3 text-xs leading-relaxed text-inverse-text opacity-0 shadow-lg transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
            >
              Glisse pour placer · coin blanc pour agrandir · clic pour modifier ·
              flèches du clavier pour déplacer l&apos;élément sélectionné. Chaque élément peut
              porter un mot, un objectif lié et une date cible.
            </span>
          </span>
          {tiles.length > 0 && (
            <button
              type="button"
              onClick={enterFullscreen}
              aria-label="Plein écran"
              title="Plein écran"
              className="flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text transition hover:border-accent hover:text-accent-text"
            >
              <ExpandIcon />
            </button>
          )}
        </div>
      </div>

      {tiles.length > 0 ? (
        <>
          {/* Phones: automatic grid in z order, no drag & drop. */}
          <div className="flex flex-col gap-2 md:hidden">
            <p className="text-xs text-text-muted">Compose ton board sur tablette ou ordinateur.</p>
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

          {/* Tablet & desktop: free canvas (also the fullscreen element). */}
          <div
            ref={fullscreenRef}
            className={
              fullscreen
                ? "fixed inset-0 z-50 flex flex-col gap-3 bg-background p-4 pt-3"
                : "hidden md:block"
            }
          >
            {fullscreen && (
              <div className="flex flex-wrap items-center justify-center gap-2 self-center rounded-full bg-surface/95 p-1.5 shadow-lg">
                {addButtons}
                {mosaicButton}
                <button
                  type="button"
                  onClick={exitFullscreen}
                  className={buttonClasses("ghost", "lg:px-4 lg:py-2")}
                >
                  <CloseIcon width={16} height={16} /> Quitter
                </button>
              </div>
            )}
            <FreeCanvas
              tiles={tiles}
              goalTitle={goalTitle}
              onEdit={(tile) => setPanel({ kind: "edit", tile })}
              fit={fullscreen ? "fill" : "page"}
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
            <div className="max-w-sm rounded-card bg-background p-6 text-center shadow-lg">
              <h2 className="text-2xl font-semibold">Ton vision board est vide</h2>
              <p className="mt-2 text-sm text-text-muted">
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
            <p className="text-text-muted">
              Tous les éléments vont être réorganisés en une mosaïque propre, sans
              chevauchement. <strong className="text-text">Ta composition actuelle sera remplacée.</strong>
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
                className="rounded-card border border-border bg-surface p-5 text-left font-display text-xl font-semibold transition hover:border-accent"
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
