-- =============================================================================
-- Planner 2027 — initial schema
-- Tables, Row Level Security, signup trigger, Storage buckets.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles (1–1 with auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  first_name     text,
  photo_url      text,          -- Storage path in the "avatars" bucket: {user_id}/…
  word_of_year   text,          -- « mot de l'année »
  intention      text,
  phone          text,          -- E.164 format expected (e.g. +2250700000000)
  timezone       text not null default 'Africa/Abidjan',  -- IANA name
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles: owner can read"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: owner can update"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
-- No insert policy: rows are created by the signup trigger.
-- No delete policy: deleted via cascade when the auth user is removed.

-- Creates the profile when a user signs up. first_name comes from
-- signUp({ options: { data: { first_name } } }).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'first_name'), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- goals
-- -----------------------------------------------------------------------------
create table public.goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area         text not null,   -- « domaine » (santé, carrière, finances…)
  title        text not null,
  progress     smallint not null default 0 check (progress between 0 and 100),
  target_date  date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index goals_user_id_idx on public.goals (user_id);

create trigger goals_set_updated_at
  before update on public.goals
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- vision_items
-- -----------------------------------------------------------------------------
create table public.vision_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         text not null check (type in ('image', 'video', 'link', 'note')),
  content      text,            -- note text / caption
  media_url    text,            -- Storage path in "vision" bucket, or external URL
  pos_x        real not null default 0,
  pos_y        real not null default 0,
  width        real not null default 200 check (width > 0),
  height       real not null default 200 check (height > 0),
  z_index      integer not null default 0,
  goal_id      uuid references public.goals (id) on delete set null,
  target_date  date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index vision_items_user_id_idx on public.vision_items (user_id);
create index vision_items_goal_id_idx on public.vision_items (goal_id);

create trigger vision_items_set_updated_at
  before update on public.vision_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- tasks
-- -----------------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null,
  category     text not null default 'personal' check (category in ('work', 'personal')),
  due_date     date,
  is_done      boolean not null default false,
  goal_id      uuid references public.goals (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index tasks_user_id_due_date_idx on public.tasks (user_id, due_date);
create index tasks_goal_id_idx on public.tasks (goal_id);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- reminders
-- schedule (jsonb), interpreted in profiles.timezone:
--   { "type": "once",   "at": "2027-01-15T08:00" }
--   { "type": "daily",  "time": "08:00" }
--   { "type": "weekly", "time": "08:00", "days": [1, 3, 5] }   -- ISO: 1 = lundi
-- -----------------------------------------------------------------------------
create table public.reminders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null,
  schedule     jsonb not null check (schedule ? 'type'
                 and schedule ->> 'type' in ('once', 'daily', 'weekly')),
  channels     text[] not null default array['push']
                 check (array_length(channels, 1) > 0
                   and channels <@ array['push', 'email', 'whatsapp', 'sms', 'call']),
  is_insistent boolean not null default false,
  is_active    boolean not null default true,
  next_run_at  timestamptz,     -- computed server-side, used by the sending job
  goal_id      uuid references public.goals (id) on delete set null,
  task_id      uuid references public.tasks (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index reminders_user_id_idx on public.reminders (user_id);
create index reminders_next_run_idx on public.reminders (next_run_at) where is_active;

create trigger reminders_set_updated_at
  before update on public.reminders
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- reminder_deliveries (insistent reminder escalation log)
-- Written server-side only (service role). Owner can read.
-- -----------------------------------------------------------------------------
create table public.reminder_deliveries (
  id               uuid primary key default gen_random_uuid(),
  reminder_id      uuid not null references public.reminders (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  channel          text not null check (channel in ('push', 'email', 'whatsapp', 'sms', 'call')),
  escalation_step  smallint not null default 0 check (escalation_step >= 0),
  sent_at          timestamptz not null default now(),
  opened_at        timestamptz,
  created_at       timestamptz not null default now()
);

create index reminder_deliveries_reminder_idx on public.reminder_deliveries (reminder_id, sent_at desc);
create index reminder_deliveries_user_id_idx on public.reminder_deliveries (user_id);
-- Fast lookup of deliveries awaiting escalation.
create index reminder_deliveries_unopened_idx on public.reminder_deliveries (sent_at)
  where opened_at is null;

-- -----------------------------------------------------------------------------
-- Ownership integrity: linked goal/task must belong to the same user.
-- RLS hides other users' rows from SELECT but does not stop a client from
-- inserting a foreign key pointing at someone else's goal/task.
-- -----------------------------------------------------------------------------
create or replace function public.check_linked_ownership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  goal uuid := case when tg_table_name in ('vision_items', 'tasks', 'reminders')
                    then (to_jsonb(new) ->> 'goal_id')::uuid end;
  task uuid := case when tg_table_name = 'reminders'
                    then (to_jsonb(new) ->> 'task_id')::uuid end;
begin
  if goal is not null and not exists (
    select 1 from public.goals g where g.id = goal and g.user_id = new.user_id
  ) then
    raise exception 'goal_id does not belong to this user' using errcode = '42501';
  end if;

  if task is not null and not exists (
    select 1 from public.tasks t where t.id = task and t.user_id = new.user_id
  ) then
    raise exception 'task_id does not belong to this user' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger vision_items_check_ownership
  before insert or update of goal_id, user_id on public.vision_items
  for each row execute function public.check_linked_ownership();

create trigger tasks_check_ownership
  before insert or update of goal_id, user_id on public.tasks
  for each row execute function public.check_linked_ownership();

create trigger reminders_check_ownership
  before insert or update of goal_id, task_id, user_id on public.reminders
  for each row execute function public.check_linked_ownership();

-- -----------------------------------------------------------------------------
-- RLS: owner-only CRUD on goals, vision_items, tasks, reminders
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['goals', 'vision_items', 'tasks', 'reminders'] loop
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

-- reminder_deliveries: SELECT only. Inserts/updates come from the service role,
-- which bypasses RLS.
alter table public.reminder_deliveries enable row level security;

create policy "reminder_deliveries: owner can read"
  on public.reminder_deliveries for select to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- Storage: private buckets "avatars" and "vision"
-- Files must be stored under "{user_id}/…".
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', false, 5 * 1024 * 1024,
     array['image/jpeg', 'image/png', 'image/webp']),
  ('vision', 'vision', false, 50 * 1024 * 1024,
     array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

create policy "storage: owner can read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('avatars', 'vision')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "storage: owner can upload own files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'vision')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "storage: owner can update own files"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'vision')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('avatars', 'vision')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "storage: owner can delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'vision')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
