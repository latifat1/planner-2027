import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { formatRelativeDateTime } from "@/lib/dates";
import { EmptyState, HomeCard, shortHide } from "./HomeCard";

export async function RemindersCard() {
  await connection(); // Date + Supabase (CLAUDE.md rule)
  const { supabase, userId, timezone } = await getViewer();
  const nowIso = new Date().toISOString();

  const upcoming = supabase
    .from("reminders")
    .select("id, title, next_run_at, is_insistent", { count: "exact" })
    .eq("user_id", userId)
    .eq("is_active", true)
    .gte("next_run_at", nowIso)
    .order("next_run_at", { ascending: true })
    .limit(3);
  const { data: reminders, count } = await upcoming;

  return (
    <HomeCard
      title="Rappels"
      dark
      aside={count ? `${count} à venir` : undefined}
    >
      {reminders?.length ? (
        <ul className="flex flex-col">
          {reminders.map((r, i) => (
            <li
              key={r.id}
              className={`flex items-center justify-between gap-3 border-b border-inverse-text/15 py-3 first:pt-0 short:py-2.5 short:first:pt-0 ${shortHide(i, 2)}`}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{r.title}</p>
                <p className="mt-0.5 text-xs text-inverse-text/70">
                  {r.next_run_at && formatRelativeDateTime(r.next_run_at, timezone)}
                </p>
              </div>
              {r.is_insistent && (
                <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-[10px] font-semibold text-on-accent">
                  Insistant
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          dark
          text="Aucun rappel à venir."
          cta="Créer un rappel"
          href="/rappels?nouveau=1"
        />
      )}
    </HomeCard>
  );
}
