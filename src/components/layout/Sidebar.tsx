import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/profile";
import { signOut } from "@/app/(auth)/actions";
import { LogOutIcon, UserIcon } from "@/components/icons";
import { SidebarLinks } from "./NavLinks";

async function SidebarAccount() {
  // getViewer() starts with `await connection()` (CLAUDE.md rule).
  const { profile, avatarUrl } = await getViewer();
  const name = profile?.first_name;
  return (
    <Link
      href="/accueil#profil"
      className="flex items-center gap-3 rounded-full p-1.5 pr-3 transition-colors hover:bg-sand"
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-clay bg-sand text-stone">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL, already resized
          <img src={avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          <UserIcon width={18} height={18} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">
          {name || "Mon profil"}
        </span>
        <span className="block text-xs text-stone">Mon profil</span>
      </span>
    </Link>
  );
}

/** Fixed left sidebar, desktop only (lg+). */
export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-cream px-4 py-8 lg:flex">
      <Link
        href="/accueil"
        className="px-4 font-display text-2xl font-semibold text-ink"
      >
        Planner<span className="text-clay">.</span>2027
      </Link>

      <nav aria-label="Navigation principale" className="mt-10 flex-1">
        <SidebarLinks />
      </nav>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <Suspense
          fallback={
            <div className="flex items-center gap-3 p-1.5">
              <div className="size-10 animate-pulse rounded-full bg-line" />
              <div className="h-4 w-24 animate-pulse rounded-full bg-line" />
            </div>
          }
        >
          <SidebarAccount />
        </Suspense>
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
    </aside>
  );
}
