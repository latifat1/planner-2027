import Link from "next/link";
import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { zonedToday } from "@/lib/dates";
import { ProfileCard } from "./ProfileCard";
import { DEFAULT_WORDS, getVisionBoard } from "@/lib/vision";
import { TILE_BG } from "@/lib/goals";

const MAX_TILES = 6;

type Tile = { id: string; word: string; imageUrl: string | null; bg?: string };

const DEFAULT_TILES: Tile[] = DEFAULT_WORDS.map((word) => ({ id: word, word, imageUrl: null }));

// Background colors for tiles without an image (cycled).
const TILE_COLORS = ["bg-umber", "bg-ink", "bg-moss", "bg-taupe", "bg-slate", "bg-clay-dark"];

// Grid placement per number of tiles (4 columns × 2 rows), so the mosaic is
// always full. 6 tiles = the mockup layout.
const LAYOUTS: Record<number, string[]> = {
  1: ["col-span-4 row-span-2"],
  2: ["col-span-2 row-span-2", "col-span-2 row-span-2"],
  3: ["col-span-2 row-span-2", "col-span-2", "col-span-2"],
  4: ["col-span-2", "col-span-2", "col-span-2", "col-span-2"],
  5: ["col-span-2", "col-span-1", "col-span-1", "col-span-2", "col-span-2"],
  6: ["col-span-2", "col-span-1", "col-span-1", "col-span-1", "col-span-1", "col-span-2"],
};

/** First tiles of the board (shared loader, images signed in one call). */
async function loadTiles(): Promise<Tile[]> {
  const items = await getVisionBoard();
  if (!items.length) return DEFAULT_TILES;
  return items.slice(0, MAX_TILES).map((i) => ({
    id: i.id,
    word: i.word,
    imageUrl: i.imageUrl,
    bg: i.color ? TILE_BG[i.color] : undefined,
  }));
}

function Mosaic({ tiles }: { tiles: Tile[] }) {
  const layout = LAYOUTS[tiles.length];
  return (
    <div className="grid h-full min-h-0 grid-cols-4 grid-rows-2 gap-1.5">
      {tiles.map((tile, i) => (
        <div
          key={tile.id}
          className={`relative min-h-0 overflow-hidden ${layout[i]} ${tile.imageUrl ? "bg-slate" : (tile.bg ?? TILE_COLORS[i % TILE_COLORS.length])}`}
        >
          {tile.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed / external URL
            <img src={tile.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
          {tile.word && (
            <p className="absolute right-4 bottom-3 left-4 text-right text-2xl leading-tight font-extrabold text-balance text-white italic [text-shadow:0_2px_8px_rgb(0_0_0/0.35)] xl:text-3xl short:text-xl">
              {tile.word}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** Desktop banner: profile card on the left, vision board mosaic on the right. */
export async function VisionHero() {
  await connection(); // Supabase + Date (CLAUDE.md rule)
  const { userId, profile, avatarUrl, timezone } = await getViewer();
  const tiles = await loadTiles();

  return (
    <section
      aria-label="Mon vision board"
      className="grid min-h-[270px] max-h-[410px] flex-[1.2] grid-cols-[minmax(0,46fr)_minmax(0,54fr)] overflow-hidden rounded-card bg-slate"
    >
      {/* Left zone: the card lives here, the mosaic never goes under it. */}
      <div className="min-h-0 p-6 xl:p-7 short:p-4">
        <ProfileCard
          userId={userId}
          profile={profile}
          avatarUrl={avatarUrl}
          today={zonedToday(timezone)}
        />
      </div>

      <div className="relative min-h-0 pl-1.5">
        <Mosaic tiles={tiles} />
        <Link
          href="/vision"
          className="absolute top-4 right-4 rounded-full bg-cream/95 px-4 py-2 text-xs font-semibold text-ink shadow-sm transition hover:bg-white"
        >
          Modifier mon vision board
        </Link>
      </div>
    </section>
  );
}
