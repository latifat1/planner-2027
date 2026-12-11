import Link from "next/link";
import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { zonedToday } from "@/lib/dates";
import { ProfileCard } from "./ProfileCard";
import { DEFAULT_WORDS, getVisionBoard, type VisionTile } from "@/lib/vision";
import { TILE_BG } from "@/lib/goals";

// Fallback colors for tiles without image/color (cycled), same as /vision.
const FALLBACK_BG = ["bg-tile-umber", "bg-tile-slate", "bg-tile-moss", "bg-tile-taupe", "bg-tile-ink", "bg-tile-clay"];

// Default mosaic (empty board): 4 columns × 2 rows, the mockup layout.
const DEFAULT_SPANS = ["col-span-2", "", "", "", "", "col-span-2"];
const DEFAULT_BG = ["bg-tile-umber", "bg-tile-ink", "bg-tile-moss", "bg-tile-taupe", "bg-tile-slate", "bg-tile-clay"];

function DefaultMosaic() {
  return (
    <div className="grid h-full min-h-0 grid-cols-4 grid-rows-2 gap-1.5">
      {DEFAULT_WORDS.map((word, i) => (
        <div key={word} className={`relative min-h-0 overflow-hidden ${DEFAULT_SPANS[i]} ${DEFAULT_BG[i]}`}>
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
          <p className="absolute right-4 bottom-3 left-4 text-right text-2xl leading-tight font-extrabold text-balance text-white italic [text-shadow:0_2px_8px_rgb(0_0_0/0.35)] xl:text-3xl short:text-xl">
            {word}
          </p>
        </div>
      ))}
    </div>
  );
}

/**
 * The user's composition, read-only: same % positions as the /vision canvas.
 * The 16:9 canvas is fitted ("contain") in the zone so nothing is cropped.
 */
function Composition({ tiles }: { tiles: VisionTile[] }) {
  return (
    // Size container: the canvas width = min(zone width, zone height × 16/9).
    <div className="flex size-full items-center justify-center [container-type:size]">
      <div className="relative isolate aspect-[16/9] w-[min(100cqw,177.78cqh)] overflow-hidden rounded-[14px] bg-surface-muted/10">
        {tiles.map((tile, i) => (
          <div
            key={tile.id}
            className={`@container absolute overflow-hidden rounded-[8px] ${
              tile.imageUrl ? "bg-tile-slate" : tile.color ? TILE_BG[tile.color] : FALLBACK_BG[i % FALLBACK_BG.length]
            }`}
            style={{
              left: `${tile.x}%`,
              top: `${tile.y}%`,
              width: `${tile.w}%`,
              height: `${tile.h}%`,
              zIndex: tile.z,
            }}
          >
            {tile.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL / YouTube thumbnail
              <img src={tile.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
            )}
            {tile.imageUrl && (
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-transparent" />
            )}
            {tile.word && (
              <p
                className={`absolute inset-x-[6%] bottom-[8%] text-right leading-tight text-balance text-white italic [text-shadow:0_2px_8px_rgb(0_0_0/0.35)] ${
                  tile.type === "note" && tile.word.length > 24
                    ? "font-display text-[clamp(0.55rem,6cqw,1rem)]"
                    : "font-extrabold text-[clamp(0.6rem,11cqw,1.75rem)]"
                }`}
              >
                {tile.word}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Desktop banner: profile card on the left, vision board on the right. */
export async function VisionHero() {
  await connection(); // Supabase + Date (CLAUDE.md rule)
  const { userId, profile, avatarUrl, timezone } = await getViewer();
  const tiles = await getVisionBoard();

  return (
    <section
      aria-label="Mon vision board"
      className="grid min-h-[270px] max-h-[410px] flex-[1.2] grid-cols-[minmax(0,46fr)_minmax(0,54fr)] overflow-hidden rounded-card bg-tile-slate"
    >
      {/* Left zone: the card lives here, the board never goes under it. */}
      <div className="min-h-0 p-6 xl:p-7 short:p-4">
        <ProfileCard
          userId={userId}
          profile={profile}
          avatarUrl={avatarUrl}
          today={zonedToday(timezone)}
        />
      </div>

      <div className={`relative min-h-0 ${tiles.length ? "p-3 xl:p-4" : "pl-1.5"}`}>
        {tiles.length ? <Composition tiles={tiles} /> : <DefaultMosaic />}
        <Link
          href="/vision"
          className="absolute top-4 right-4 z-10 rounded-full bg-background/95 px-4 py-2 text-xs font-semibold text-text shadow-sm transition hover:bg-surface"
        >
          Modifier mon vision board
        </Link>
      </div>
    </section>
  );
}
