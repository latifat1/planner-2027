-- =============================================================================
-- Step 6 — Reminders page (part A: UI and data, no real sending yet)
--   * reminders.color
--   * schedule: new "monthly" type + strict shape checks
--   * profiles: insistent reminder settings (global)
-- Idempotent where possible (safe to re-run with `supabase db push`).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- reminders.color (same palette as vision tiles and calendar events)
-- -----------------------------------------------------------------------------
alter table public.reminders
  add column if not exists color text not null default 'clay';

alter table public.reminders drop constraint if exists reminders_color_check;
alter table public.reminders add constraint reminders_color_check
  check (color in ('clay', 'sage', 'ocean', 'umber', 'taupe', 'moss', 'slate', 'ink'));

-- -----------------------------------------------------------------------------
-- reminders.schedule, interpreted in profiles.timezone:
--   { "type": "once",    "at": "2027-01-15T08:00" }
--   { "type": "daily",   "time": "08:00" }
--   { "type": "weekly",  "time": "08:00", "days": [1, 3, 5] }   -- ISO: 1 = lundi
--   { "type": "monthly", "time": "09:00", "day": 1 }            -- 1–28
--   { "type": "monthly", "time": "20:00", "day": "last" }       -- dernier jour
-- -----------------------------------------------------------------------------
create or replace function public.is_valid_reminder_schedule(s jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case s ->> 'type'
    when 'once' then
      coalesce(s ->> 'at', '') ~ '^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$'
    when 'daily' then
      coalesce(s ->> 'time', '') ~ '^([01]\d|2[0-3]):[0-5]\d$'
    when 'weekly' then
      coalesce(s ->> 'time', '') ~ '^([01]\d|2[0-3]):[0-5]\d$'
      and jsonb_typeof(s -> 'days') = 'array'
      and jsonb_array_length(s -> 'days') between 1 and 7
      and not exists (
        select 1 from jsonb_array_elements(s -> 'days') d
        where jsonb_typeof(d) <> 'number' or d::text !~ '^[1-7]$'
      )
    when 'monthly' then
      coalesce(s ->> 'time', '') ~ '^([01]\d|2[0-3]):[0-5]\d$'
      and (
        s -> 'day' = '"last"'::jsonb
        or (jsonb_typeof(s -> 'day') = 'number' and (s ->> 'day') ~ '^([1-9]|1\d|2[0-8])$')
      )
    else false
  end;
$$;

-- The inline check of the initial schema (once/daily/weekly only).
alter table public.reminders drop constraint if exists reminders_schedule_check;
alter table public.reminders add constraint reminders_schedule_check
  check (public.is_valid_reminder_schedule(schedule));

-- -----------------------------------------------------------------------------
-- profiles: insistent reminder settings (global, same for every reminder)
--   step 1 notification at the scheduled time
--   step 2 WhatsApp/SMS after sms_delay_min if not opened
--   step 3 call after call_delay_min, never during quiet hours,
--          at most max_calls_per_day
-- phone: international format, not verified yet (existing column).
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists insistent_enabled boolean not null default true,
  add column if not exists quiet_start time not null default '22:00',
  add column if not exists quiet_end time not null default '07:00',
  add column if not exists sms_delay_min smallint not null default 10,
  add column if not exists call_delay_min smallint not null default 30,
  add column if not exists max_calls_per_day smallint not null default 2;

alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles add constraint profiles_phone_check
  check (phone is null or phone ~ '^\+[1-9]\d{7,14}$');

alter table public.profiles drop constraint if exists profiles_sms_delay_min_check;
alter table public.profiles add constraint profiles_sms_delay_min_check
  check (sms_delay_min in (5, 10, 15));

alter table public.profiles drop constraint if exists profiles_call_delay_min_check;
alter table public.profiles add constraint profiles_call_delay_min_check
  check (call_delay_min in (15, 30, 60));

alter table public.profiles drop constraint if exists profiles_max_calls_per_day_check;
alter table public.profiles add constraint profiles_max_calls_per_day_check
  check (max_calls_per_day between 0 and 5);

alter table public.profiles drop constraint if exists profiles_quiet_hours_check;
alter table public.profiles add constraint profiles_quiet_hours_check
  check (quiet_start <> quiet_end);
