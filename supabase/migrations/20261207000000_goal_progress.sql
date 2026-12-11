-- =============================================================================
-- Automatic goal progress = done linked tasks / linked tasks (tasks.goal_id).
-- security_invoker: the view runs with the caller's rights, so the RLS of
-- goals and tasks applies (each user only sees her own goals and tasks).
-- goals.progress is no longer written by the app (kept for now, dropped later).
-- =============================================================================

create or replace view public.goal_progress
with (security_invoker = true) as
select
  g.id                                         as goal_id,
  g.user_id                                    as user_id,
  count(t.id)::int                             as total,
  (count(t.id) filter (where t.is_done))::int  as done,
  case
    when count(t.id) = 0 then 0
    else round(100.0 * count(t.id) filter (where t.is_done) / count(t.id))::int
  end                                          as percent
from public.goals g
left join public.tasks t on t.goal_id = g.id
group by g.id, g.user_id;

grant select on public.goal_progress to authenticated;

comment on view public.goal_progress is
  'Goal progress computed from linked tasks (security_invoker: RLS of goals/tasks applies).';
comment on column public.goals.progress is
  'DEPRECATED: no longer written; use the goal_progress view. To be dropped.';

-- Check: one row per goal of the current user.
-- select * from public.goal_progress;
