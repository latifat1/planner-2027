import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BellIcon } from "@/components/icons";
import { getActiveReminderCount } from "@/lib/reminders";

async function ActiveCount() {
  await connection(); // Supabase (CLAUDE.md rule)
  const count = await getActiveReminderCount();
  return (
    <>
      <span className="sr-only">Rappels{count ? ` (${count} actif${count > 1 ? "s" : ""})` : ""}</span>
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-on-accent"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </>
  );
}

/** Bell → /rappels, with the number of active reminders (refreshed after every reminder action). */
export function RemindersBell() {
  return (
    <Link
      href="/rappels"
      className="relative flex size-11 items-center justify-center rounded-full border border-text/70 text-text transition hover:border-accent hover:text-accent-text"
    >
      <BellIcon aria-hidden />
      <Suspense fallback={<span className="sr-only">Rappels</span>}>
        <ActiveCount />
      </Suspense>
    </Link>
  );
}
