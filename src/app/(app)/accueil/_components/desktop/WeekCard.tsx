import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { currentWeek, formatDayMonth, zonedToday } from "@/lib/dates";
import { EmptyState, HomeCard, shortHide } from "./HomeCard";
import { TaskCheckbox } from "./TaskCheckbox";

export async function WeekCard() {
  await connection(); // Date + Supabase (CLAUDE.md rule)
  const { supabase, userId, timezone } = await getViewer();
  const week = currentWeek(zonedToday(timezone));
  const todayIso = week.find((d) => d.isToday)!.iso;

  // Next 5 open tasks: dated from today on first, then undated ones.
  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, is_done, goal_id")
    .eq("user_id", userId)
    .eq("is_done", false)
    .or(`due_date.gte.${todayIso},due_date.is.null`)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .limit(5);

  return (
    <HomeCard
      title="Ma semaine"
      aside={`${formatDayMonth(week[0])} — ${formatDayMonth(week[6])}`}
    >
      <ol className="grid shrink-0 grid-cols-7 gap-1.5" aria-label="Jours de la semaine">
        {week.map((d) => (
          <li
            key={d.iso}
            aria-current={d.isToday ? "date" : undefined}
            className={`flex flex-col items-center rounded-field py-1.5 short:py-1 ${
              d.isToday ? "bg-accent text-on-accent" : "bg-surface-muted text-text"
            }`}
          >
            <span className={`text-[10px] font-medium ${d.isToday ? "text-on-accent/85" : "text-text-muted"}`}>
              {d.letter}
            </span>
            <span className="text-base font-semibold short:text-sm">{d.day}</span>
          </li>
        ))}
      </ol>

      {tasks?.length ? (
        <ul className="mt-4 flex flex-col gap-2.5 short:mt-3 short:gap-2">
          {tasks.map((t, i) => (
            <li key={t.id} className={shortHide(i, 3)}>
              <TaskCheckbox id={t.id} title={t.title} isDone={t.is_done} goalId={t.goal_id} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState text="Aucune tâche prévue." cta="Ajouter une tâche" href="/semaine" />
      )}
    </HomeCard>
  );
}
