import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/profile";
import { signOut } from "@/app/(auth)/actions";
import { LogOutIcon, UserIcon } from "@/components/icons";
import { SidebarLinks } from "./NavLinks";
import { DrawerCloseButton, DrawerOpenButton } from "./SidebarToggle";
import { Drawer } from "./Drawer";

async function Avatar() {
  // getViewer() starts with `await connection()` (CLAUDE.md rule); cached per request.
  const { avatarUrl } = await getViewer();
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-clay bg-sand text-stone">
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URL, already resized
        <img src={avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        <UserIcon width={18} height={18} />
      )}
    </span>
  );
}

async function FirstName() {
  const { profile } = await getViewer();
  return <>{profile?.first_name || "Mon profil"}</>;
}

const avatarFallback = <span className="size-10 animate-pulse rounded-full bg-line" />;

/**
 * Desktop (lg+) navigation:
 * - Rail: 72px, always visible, icons only. The page content is offset by
 *   exactly 72px and never changes size.
 * - Drawer: the full 240px menu, sliding OVER the page (see <Drawer>).
 */
export function Sidebar() {
  return (
    <>
      {/* ---------------- Rail */}
      <aside
        aria-label="Navigation"
        className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col items-center border-r border-line bg-cream px-3 py-8 lg:flex"
      >
        <Link href="/accueil" aria-label="Planner 2027 — accueil" className="font-display text-2xl font-semibold text-ink">
          P<span className="text-clay">.</span>
        </Link>
        <div className="mt-4">
          <DrawerOpenButton />
        </div>

        <nav aria-label="Navigation principale" className="mt-8 w-full flex-1">
          <SidebarLinks compact />
        </nav>

        <div className="flex w-full flex-col items-center gap-2 border-t border-line pt-4">
          <Link href="/accueil#profil" title="Mon profil" aria-label="Mon profil" className="rounded-full p-1 transition-colors hover:bg-sand">
            <Suspense fallback={avatarFallback}>
              <Avatar />
            </Suspense>
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              title="Se déconnecter"
              aria-label="Se déconnecter"
              className="flex size-10 items-center justify-center rounded-full text-stone transition-colors hover:bg-sand hover:text-clay-dark"
            >
              <LogOutIcon />
            </button>
          </form>
        </div>
      </aside>

      {/* ---------------- Drawer (over the page) */}
      <Drawer>
        <div className="flex items-center justify-between gap-2">
          <Link href="/accueil" className="pl-2 font-display text-[22px] font-semibold whitespace-nowrap text-ink">
            Planner<span className="text-clay">.</span>2027
          </Link>
          <DrawerCloseButton />
        </div>

        <nav aria-label="Navigation principale (menu complet)" className="mt-10 flex-1">
          <SidebarLinks />
        </nav>

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <Link href="/accueil#profil" className="flex items-center gap-3 rounded-full p-1.5 pr-3 transition-colors hover:bg-sand">
            <Suspense fallback={avatarFallback}>
              <Avatar />
            </Suspense>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">
                <Suspense fallback="…">
                  <FirstName />
                </Suspense>
              </span>
              <span className="block text-xs text-stone">Mon profil</span>
            </span>
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-stone transition-colors hover:bg-sand hover:text-clay-dark"
            >
              <LogOutIcon />
              Se déconnecter
            </button>
          </form>
        </div>
      </Drawer>
    </>
  );
}
