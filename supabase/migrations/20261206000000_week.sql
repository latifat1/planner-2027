-- =============================================================================
-- Week view: weekly Top 3, habits and habit logs. Owner-only RLS.
-- (No tasks.position: tasks move between days/zones, not reordered inside one.)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- week_priorities: "Top 3 de la semaine"
-- -----------------------------------------------------------------------------
create table public.week_priorities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),  -- Monday
  position    smallint not null check (position between 1 and 3),
  title       text not null default '' check (char_length(title) <= 120),
  is_done     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, week_start, position)
);

create trigger week_priorities_set_updated_at
  before update on public.week_priorities
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- habits: max 6 active per user
-- -----------------------------------------------------------------------------
create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 40),
  color       text not null default 'sage'
                check (color in ('clay', 'sage', 'ocean', 'umber', 'taupe', 'moss', 'slate', 'ink')),
  position    smallint not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index habits_user_idx on public.habits (user_id, is_active, position);

create trigger habits_set_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();

create or replace function public.check_active_habits_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_active and (
    select count(*) from public.habits
    where user_id = new.user_id and is_active and id <> new.id
  ) >= 6 then
    raise exception 'Maximum 6 active habits' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger habits_active_limit
  before insert or update of is_active, user_id on public.habits
  for each row execute function public.check_active_habits_limit();

-- -----------------------------------------------------------------------------
-- habit_logs: one row per habit and day it was done
-- -----------------------------------------------------------------------------
create table public.habit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id    uuid not null references public.habits (id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  unique (habit_id, date)
);

create index habit_logs_user_date_idx on public.habit_logs (user_id, date);

-- -----------------------------------------------------------------------------
-- RLS: owner-only CRUD
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['week_priorities', 'habits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: owner can read" on public.%1$I for select to authenticated
         using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s: owner can insert" on public.%1$I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s: owner can update" on public.%1$I for update to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s: owner can delete" on public.%1$I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- habit_logs: owner-only, and the habit must belong to the same user.
alter table public.habit_logs enable row level security;

create policy "habit_logs: owner can read"
  on public.habit_logs for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "habit_logs: owner can insert"
  on public.habit_logs for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );

create policy "habit_logs: owner can delete"
  on public.habit_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
-- No update policy: a log is added or removed, never edited.

-- Check: should return 3 rows, all with rowsecurity = true.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename in ('week_priorities', 'habits', 'habit_logs');
