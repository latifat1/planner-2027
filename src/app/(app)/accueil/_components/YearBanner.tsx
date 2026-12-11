import Link from "next/link";
import { connection } from "next/server";
import { BellIcon } from "@/components/icons";
import { getViewer } from "@/lib/profile";
import {
  dayOfYear,
  daysInYear,
  daysUntilYear,
  formatDateTimeShort,
  zonedToday,
} from "@/lib/dates";

const YEAR = 2027;

export async function YearBanner() {
  await connection(); // uses Date + Supabase (CLAUDE.md rule)
  const { supabase, userId, timezone } = await getViewer();

  const today = zonedToday(timezone);
  const total = daysInYear(YEAR);

  let label: string;
  let progress = 0;
  if (today.year < YEAR) {
    const days = daysUntilYear(today, YEAR);
    label = days === 1 ? "2027 commence demain" : `2027 commence dans ${days} jours`;
  } else if (today.year === YEAR) {
    const n = dayOfYear(today);
    label = `Jour ${n} / ${total}`;
    progress = n / total;
  } else {
    label = `Jour ${total} / ${total}`;
    progress = 1;
  }

  const { data: next } = await supabase
    .from("reminders")
    .select("title, next_run_at")
    .eq("user_id", userId)
    .eq("is_active", true)
    .gte("next_run_at", new Date().toISOString())
    .order("next_run_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return (
    <section
      aria-label="Mon année 2027"
      className="rounded-card bg-inverse px-5 py-5 text-inverse-text sm:px-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-sans text-sm font-semibold tracking-normal">Mon année 2027</h2>
        <p className="text-sm text-inverse-text/85">{label}</p>
      </div>

      <div
        role="progressbar"
        aria-label="Avancement de l'année 2027"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-inverse-text/20"
      >
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${Math.max(progress * 100, progress > 0 ? 1.5 : 0)}%` }}
        />
      </div>

      <p className="mt-3 flex items-center gap-2 text-sm text-inverse-text/85">
        <BellIcon width={16} height={16} className="shrink-0" />
        {next?.next_run_at ? (
          <span>
            Prochain rappel : {next.title}, {formatDateTimeShort(next.next_run_at, timezone)}
          </span>
        ) : (
          <span>
            Aucun rappel pour l&apos;instant ·{" "}
            <Link href="/rappels" className="font-medium text-inverse-text underline underline-offset-4">
              Créer un rappel
            </Link>
          </span>
        )}
      </p>
    </section>
  );
}
