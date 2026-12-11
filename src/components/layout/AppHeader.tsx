import Link from "next/link";
import { Suspense } from "react";
import { RemindersBell } from "./RemindersBell";
import { ThemePicker } from "./ThemePicker";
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
      <Link href="/accueil" className="font-display text-xl font-semibold text-text sm:text-2xl">
        Planner<span className="text-accent">.</span>2027
      </Link>

      <div className="flex items-center gap-3">
        <ThemePicker placement="header" />
        <RemindersBell />
        <Suspense fallback={<div className="size-11 animate-pulse rounded-full bg-border" />}>
          <UserMenuLoader />
        </Suspense>
      </div>
    </header>
  );
}
