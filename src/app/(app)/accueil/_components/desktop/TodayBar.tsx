import Link from "next/link";
import { connection } from "next/server";
import { BellIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";
import { getViewer } from "@/lib/profile";
import { formatLongDate } from "@/lib/dates";

export async function TodayDate() {
  await connection(); // Date + Supabase (CLAUDE.md rule)
  const { timezone } = await getViewer();
  return <>{formatLongDate(timezone)}</>;
}

/** Top row: today's date on the left, actions on the right. */
export function TodayBar({ date }: { date: React.ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between">
      <p className="text-xs font-medium tracking-[0.2em] text-stone uppercase">{date}</p>
      <div className="flex items-center gap-3">
        <Link href="/semaine" className={buttonClasses("dark")}>
          + Nouvelle tâche
        </Link>
        <Link
          href="/rappels"
          aria-label="Rappels"
          className="flex size-11 items-center justify-center rounded-full border border-ink/70 text-ink transition hover:border-clay hover:text-clay-dark"
        >
          <BellIcon />
        </Link>
      </div>
    </div>
  );
}
