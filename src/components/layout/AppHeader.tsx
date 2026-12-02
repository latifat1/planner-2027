import Link from "next/link";
import { Suspense } from "react";
import { BellIcon } from "@/components/icons";
import { UserMenu } from "./UserMenu";
import { getViewer } from "@/lib/profile";

async function UserMenuLoader() {
  // getViewer() starts with `await connection()` (CLAUDE.md rule).
  const { profile, avatarUrl } = await getViewer();
  return <UserMenu avatarUrl={avatarUrl} firstName={profile?.first_name ?? null} />;
}

export function AppHeader() {
  return (
    <header className="flex items-center justify-between py-5 sm:py-8 lg:hidden">
      <Link href="/accueil" className="font-display text-xl font-semibold text-ink sm:text-2xl">
        Planner<span className="text-clay">.</span>2027
      </Link>

      <div className="flex items-center gap-3">
        <Link
          href="/rappels"
          aria-label="Rappels"
          className="flex size-11 items-center justify-center rounded-full border border-ink/70 text-ink transition hover:border-clay hover:text-clay-dark"
        >
          <BellIcon />
        </Link>
        <Suspense fallback={<div className="size-11 animate-pulse rounded-full bg-line" />}>
          <UserMenuLoader />
        </Suspense>
      </div>
    </header>
  );
}
