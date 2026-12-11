-- =============================================================================
-- Calendar: important dates (events), monthly goals, end-of-month reviews.
-- Owner-only RLS on every table, like the rest of the schema.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- events: birthdays, appointments, deadlines…
-- -----------------------------------------------------------------------------
create table public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  date        date not null,
  time        time,                       -- optional, local time (profiles.timezone)
  color       text not null default 'clay'
                check (color in ('clay', 'sage', 'ocean', 'umber', 'taupe', 'moss', 'slate', 'ink')),
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index events_user_date_idx on public.events (user_id, date);

create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- month_goals: up to 5 goals per month, checkable
-- -----------------------------------------------------------------------------
create table public.month_goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month       date not null check (extract(day from month) = 1),  -- first day of the month
  title       text not null check (char_length(title) between 1 and 80),
  is_done     boolean not null default false,
  position    smallint not null default 0 check (position between 0 and 4),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index month_goals_user_month_idx on public.month_goals (user_id, month, position);

create trigger month_goals_set_updated_at
  before update on public.month_goals
  for each row execute function public.set_updated_at();

-- Max 5 goals per user and month, enforced by the database.
create or replace function public.check_month_goals_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    select count(*) from public.month_goals
    where user_id = new.user_id and month = new.month
      and id <> new.id
  ) >= 5 then
    raise exception 'Maximum 5 goals per month' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger month_goals_limit
  before insert or update of month, user_id on public.month_goals
  for each row execute function public.check_month_goals_limit();

-- -----------------------------------------------------------------------------
-- month_reviews: one end-of-month review per user and month
-- -----------------------------------------------------------------------------
create table public.month_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month       date not null check (extract(day from month) = 1),
  best_win    text check (char_length(best_win) <= 1000),    -- « Ma plus belle victoire »
  adjustment  text check (char_length(adjustment) <= 1000),  -- « Ce que j'ajuste le mois prochain »
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, month)
);

create trigger month_reviews_set_updated_at
  before update on public.month_reviews
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS: owner-only CRUD
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['events', 'month_goals', 'month_reviews'] loop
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

-- Check: should return 3 rows, all with rowsecurity = true.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename in ('events', 'month_goals', 'month_reviews');
