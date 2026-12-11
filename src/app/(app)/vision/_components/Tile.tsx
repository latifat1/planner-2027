"use client";

import { useState } from "react";
import { TILE_BG } from "@/lib/goals";
import { videoEmbedUrl } from "@/lib/video";
import type { VisionTile } from "@/lib/vision";
import {
  CalendarIcon,
  CameraIcon,
  CloseIcon,
  ExternalIcon,
  PencilIcon,
  PlayIcon,
} from "@/components/icons";

const FALLBACK_BG = ["bg-tile-umber", "bg-tile-slate", "bg-tile-moss", "bg-tile-taupe", "bg-tile-ink", "bg-tile-clay"];

/** "15 janv." (current planning year) or "15 janv. 2028". */
function formatPillDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const sameYear = d.getUTCFullYear() === 2027;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(d);
}

const iconButton =
  "flex size-8 items-center justify-center rounded-full bg-background/95 text-text shadow-sm transition hover:bg-surface";

type TileProps = {
  tile: VisionTile;
  index: number;
  goalTitle?: string;
  className?: string;
  onEdit: () => void;
  /**
   * "grid": the whole tile is an edit button (phones).
   * "canvas": inside a draggable item; the parent decides click vs drag, and
   * text scales with the tile width (container queries).
   */
  mode?: "grid" | "canvas";
};

// Controls that must not start a drag on the canvas (see FreeCanvas `cancel`).
export const NO_DRAG = "no-drag";

export function Tile({ tile, index, goalTitle, className = "", onEdit, mode = "grid" }: TileProps) {
  const canvas = mode === "canvas";
  const [playing, setPlaying] = useState(false);
  const bg = tile.color ? TILE_BG[tile.color] : FALLBACK_BG[index % FALLBACK_BG.length];
  const hasImage = Boolean(tile.imageUrl);
  // Short notes ("Sport", "Travail") use the big bold word style of the mockup.
  const isShortWord = tile.word.length <= 24 && !tile.word.includes(".");
  const label = tile.word || (tile.type === "video" ? "Vidéo" : tile.type === "image" ? "Image" : "");

  const pill =
    tile.targetDate || goalTitle
      ? [goalTitle, tile.targetDate && formatPillDate(tile.targetDate)].filter(Boolean).join(" · ")
      : null;

  return (
    <div
      className={`group relative min-h-0 overflow-hidden rounded-[14px] ${canvas ? "@container size-full" : ""} ${hasImage ? "bg-tile-slate" : bg} ${className}`}
    >
      {playing && tile.video ? (
        <>
          <iframe
            src={videoEmbedUrl(tile.video)}
            title={label}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 size-full border-0"
          />
          <button
            type="button"
            onClick={() => setPlaying(false)}
            aria-label="Fermer la vidéo"
            className={`${NO_DRAG} absolute top-2 right-2 z-10 ${iconButton}`}
          >
            <CloseIcon width={16} height={16} />
          </button>
        </>
      ) : (
        <>
          {hasImage && (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL / YouTube thumbnail
            <img
              src={tile.imageUrl!}
              alt=""
              loading="lazy"
              draggable={false}
              className={`absolute inset-0 size-full object-cover ${canvas ? "" : "transition duration-500 group-hover:scale-[1.03]"}`}
            />
          )}
          <div
            aria-hidden
            className={`absolute inset-0 ${hasImage ? "bg-gradient-to-t from-black/55 via-black/10 to-black/5" : ""}`}
          />

          {/* Grid: whole tile = edit button (other controls sit above it). */}
          {!canvas && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Modifier : ${label || "élément"}`}
              className="absolute inset-0 z-0 cursor-pointer focus-visible:outline-offset-[-4px]"
            />
          )}

          {/* Content */}
          <div
            className={`pointer-events-none absolute inset-0 flex flex-col items-center p-4 text-center ${
              // Video: word at the bottom so it never sits under the play button.
              tile.type === "video" ? (canvas ? "justify-end pb-[6%]" : "justify-end pb-10") : "justify-center"
            }`}
          >
            {tile.type === "note" && !isShortWord ? (
              <p
                className={`font-display leading-snug text-white italic text-balance ${
                  canvas ? "text-[clamp(0.7rem,7cqw,1.5rem)]" : "text-lg sm:text-xl"
                }`}
              >
                {tile.word}
              </p>
            ) : (
              tile.word && (
                <p
                  className={`leading-tight font-extrabold text-white italic text-balance [text-shadow:0_2px_10px_rgb(0_0_0/0.35)] ${
                    canvas ? "text-[clamp(0.8rem,11cqw,2.25rem)]" : "text-2xl sm:text-3xl"
                  }`}
                >
                  {tile.word}
                </p>
              )
            )}
            {tile.type === "link" && tile.mediaUrl && (
              <p className="mt-1 text-xs text-white/75">{hostname(tile.mediaUrl)}</p>
            )}
            {tile.type === "video" && tile.video?.provider === "tiktok" && !hasImage && (
              <p className="mt-1 text-xs font-semibold tracking-wide text-white/75">TikTok</p>
            )}
          </div>

          {/* Video play button */}
          {tile.type === "video" && tile.video && (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Lire la vidéo${tile.word ? ` : ${tile.word}` : ""}`}
              className={`${NO_DRAG} absolute left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-background/95 pl-0.5 text-text shadow-md transition hover:scale-105 ${
                // Canvas: scales with the tile and sits higher, so the word fits below.
                canvas ? "top-[38%] size-[clamp(1.75rem,16cqw,3rem)]" : "top-1/2 size-12"
              }`}
            >
              <PlayIcon />
            </button>
          )}

          {/* Top-right actions */}
          <div className="absolute top-2 right-2 z-10 flex gap-1.5">
            {tile.type === "link" && tile.mediaUrl && (
              <a
                href={tile.mediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ouvrir ${tile.word || "le lien"} dans un nouvel onglet`}
                className={`${NO_DRAG} ${iconButton}`}
              >
                <ExternalIcon />
              </a>
            )}
            <button
              type="button"
              onClick={onEdit}
              aria-label={tile.type === "image" ? "Changer l'image" : "Modifier"}
              tabIndex={-1}
              className={`${NO_DRAG} ${iconButton} opacity-90 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100`}
            >
              {tile.type === "image" ? <CameraIcon /> : <PencilIcon />}
            </button>
          </div>

          {/* Date / goal pill */}
          {pill && (
            <span className="pointer-events-none absolute bottom-2 left-2 z-10 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-[11px] font-medium text-text shadow-sm">
              <CalendarIcon width={12} height={12} className="shrink-0" />
              <span className="truncate">{pill}</span>
            </span>
          )}
        </>
      )}
    </div>
  );
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
