import Link from "next/link";
import { connection } from "next/server";
import { RemindersBell } from "@/components/layout/RemindersBell";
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
      <Link
        href="/calendrier"
        title="Ouvrir le calendrier"
        className="text-xs font-medium tracking-[0.2em] text-text-muted uppercase transition hover:text-accent-text"
      >
        {date}
      </Link>
      <div className="flex items-center gap-3">
        <Link href="/semaine" className={buttonClasses("dark")}>
          + Nouvelle tâche
        </Link>
        <RemindersBell />
      </div>
    </div>
  );
}
