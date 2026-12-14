-- =============================================================================
-- Day labels: colored labels for calendar days (Urgent, Repos…), one per day.
-- Owner-only RLS, like the rest of the schema.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- day_labels: up to 8 per user
-- -----------------------------------------------------------------------------
create table public.day_labels (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 20),
  color       text not null default 'clay'
                check (color in ('clay', 'sage', 'ocean', 'umber', 'taupe', 'moss', 'slate', 'ink')),
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Target of the composite foreign key below (a mark can only use its owner's labels).
  unique (id, user_id)
);

create index day_labels_user_idx on public.day_labels (user_id, position);

create trigger day_labels_set_updated_at
  before update on public.day_labels
  for each row execute function public.set_updated_at();

create or replace function public.check_day_labels_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    select count(*) from public.day_labels
    where user_id = new.user_id and id <> new.id
  ) >= 8 then
    raise exception 'Maximum 8 day labels' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger day_labels_limit
  before insert or update of user_id on public.day_labels
  for each row execute function public.check_day_labels_limit();

-- -----------------------------------------------------------------------------
-- day_marks: one label per user and day. Deleting a label removes its marks.
-- -----------------------------------------------------------------------------
create table public.day_marks (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  label_id    uuid not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, date),
  foreign key (label_id, user_id) references public.day_labels (id, user_id) on delete cascade
);

create index day_marks_label_idx on public.day_marks (label_id);

-- -----------------------------------------------------------------------------
-- RLS: owner-only CRUD
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['day_labels', 'day_marks'] loop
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

-- -----------------------------------------------------------------------------
-- Default labels, created once at the first visit (not again if all are deleted).
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists day_labels_seeded boolean not null default false;

create or replace function public.ensure_default_day_labels()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return;
  end if;
  -- The row lock makes concurrent calls wait; only the first one sees "not seeded".
  update public.profiles set day_labels_seeded = true
  where id = uid and not day_labels_seeded;
  if found then
    insert into public.day_labels (user_id, name, color, position)
    values
      (uid, 'Urgent', 'clay', 0),
      (uid, 'Important', 'umber', 1),
      (uid, 'À préparer', 'ocean', 2),
      (uid, 'Repos', 'sage', 3),
      (uid, 'Rendez-vous', 'slate', 4),
      (uid, 'Perso', 'moss', 5);
  end if;
end;
$$;

revoke execute on function public.ensure_default_day_labels() from public, anon;
grant execute on function public.ensure_default_day_labels() to authenticated;

-- Check: should return 2 rows, both with rowsecurity = true.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename in ('day_labels', 'day_marks');
