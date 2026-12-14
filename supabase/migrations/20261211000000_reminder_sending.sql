-- =============================================================================
-- Reminder sending (step 8): e-mail via Brevo, WhatsApp prepared.
--   * Supabase Cron (pg_cron + pg_net) calls the Edge Function "send-reminders"
--     every minute when a reminder is due.
--   * claim_due_reminders(): atomic claim with a short lock (no double send).
--   * reminder_deliveries: one row per occurrence and channel, with a status;
--     "uncertain" = interrupted after the call to the provider, never re-sent.
--   * mark_delivery_opened(): the e-mail button sets opened_at (public, by token).
-- Secrets are NOT in this file: the cron job reads the function URL and the
-- shared secret from Supabase Vault (see CLAUDE.md, step 8 commands).
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- -----------------------------------------------------------------------------
-- reminders: lock + retries of the current occurrence
-- -----------------------------------------------------------------------------
alter table public.reminders
  add column if not exists locked_until timestamptz,
  add column if not exists retry_count smallint not null default 0;

alter table public.reminders drop constraint if exists reminders_retry_count_check;
alter table public.reminders add constraint reminders_retry_count_check
  check (retry_count between 0 and 2);

create index if not exists reminders_due_idx on public.reminders (next_run_at)
  where is_active;

-- -----------------------------------------------------------------------------
-- reminder_deliveries: status of each send
-- -----------------------------------------------------------------------------
alter table public.reminder_deliveries
  add column if not exists status text not null default 'sent',
  add column if not exists error text,
  add column if not exists provider_message_id text,
  add column if not exists scheduled_for timestamptz,
  add column if not exists open_token uuid not null default gen_random_uuid(),
  add column if not exists is_test boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

alter table public.reminder_deliveries drop constraint if exists reminder_deliveries_status_check;
alter table public.reminder_deliveries add constraint reminder_deliveries_status_check
  check (status in ('pending', 'sent', 'failed', 'skipped', 'uncertain'));

alter table public.reminder_deliveries drop constraint if exists reminder_deliveries_error_check;
alter table public.reminder_deliveries add constraint reminder_deliveries_error_check
  check (char_length(error) <= 500);

create unique index if not exists reminder_deliveries_open_token_idx
  on public.reminder_deliveries (open_token);

-- The database itself refuses a second send of the same occurrence on a channel.
create unique index if not exists reminder_deliveries_occurrence_idx
  on public.reminder_deliveries (reminder_id, channel, scheduled_for)
  where not is_test;

-- Spot doubtful sends quickly.
create index if not exists reminder_deliveries_status_idx
  on public.reminder_deliveries (status, created_at desc)
  where status in ('failed', 'uncertain');

drop trigger if exists reminder_deliveries_set_updated_at on public.reminder_deliveries;
create trigger reminder_deliveries_set_updated_at
  before update on public.reminder_deliveries
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- profiles: WhatsApp consent + test account (never receives a real message)
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists whatsapp_consent boolean not null default false,
  add column if not exists whatsapp_consent_at timestamptz,
  add column if not exists is_test_account boolean not null default false;

alter table public.profiles drop constraint if exists profiles_whatsapp_consent_check;
alter table public.profiles add constraint profiles_whatsapp_consent_check
  check (whatsapp_consent = (whatsapp_consent_at is not null));

-- -----------------------------------------------------------------------------
-- claim_due_reminders: due + unlocked reminders, locked for p_lock_seconds, in
-- one statement (FOR UPDATE SKIP LOCKED: two runs never get the same row).
-- Service role only (the Edge Function).
-- -----------------------------------------------------------------------------
create or replace function public.claim_due_reminders(p_limit integer default 50, p_lock_seconds integer default 300)
returns table (
  id uuid,
  user_id uuid,
  title text,
  schedule jsonb,
  channels text[],
  next_run_at timestamptz,
  retry_count smallint,
  goal_title text,
  task_title text,
  task_due_date date,
  email text,
  timezone text,
  phone text,
  whatsapp_consent boolean,
  is_test_account boolean
)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select r.id
    from public.reminders r
    where r.is_active
      and r.next_run_at <= now()
      and (r.locked_until is null or r.locked_until <= now())
    order by r.next_run_at
    limit least(greatest(p_limit, 1), 200)
    for update skip locked
  ),
  locked as (
    update public.reminders r
    set locked_until = now() + make_interval(secs => greatest(p_lock_seconds, 30))
    from due
    where r.id = due.id
    returning r.id, r.user_id, r.title, r.schedule, r.channels, r.next_run_at, r.retry_count, r.goal_id, r.task_id
  )
  select
    l.id, l.user_id, l.title, l.schedule, l.channels, l.next_run_at, l.retry_count,
    g.title, t.title, t.due_date,
    u.email::text,
    coalesce(p.timezone, 'Africa/Abidjan'),
    p.phone,
    coalesce(p.whatsapp_consent, false),
    coalesce(p.is_test_account, false)
  from locked l
  join auth.users u on u.id = l.user_id
  left join public.profiles p on p.id = l.user_id
  left join public.goals g on g.id = l.goal_id
  left join public.tasks t on t.id = l.task_id
  order by l.next_run_at;
$$;

revoke execute on function public.claim_due_reminders(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer, integer) to service_role;

-- -----------------------------------------------------------------------------
-- mark_delivery_opened: called by /r/<token> (the user may not be signed in).
-- Sets opened_at once and returns the page to open. The token is a random uuid.
-- -----------------------------------------------------------------------------
create or replace function public.mark_delivery_opened(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reminder uuid;
  v_goal uuid;
  v_due date;
  v_has_task boolean;
begin
  update public.reminder_deliveries d
  set opened_at = coalesce(d.opened_at, now())
  where d.open_token = p_token
  returning d.reminder_id into v_reminder;

  if v_reminder is null then
    return null;
  end if;

  select r.goal_id, t.due_date, t.id is not null
  into v_goal, v_due, v_has_task
  from public.reminders r
  left join public.tasks t on t.id = r.task_id
  where r.id = v_reminder;

  if v_has_task then
    return case when v_due is null then '/semaine'
                else '/semaine?semaine=' || to_char(v_due, 'IYYY-"W"IW') end;
  elsif v_goal is not null then
    return '/vision';
  end if;
  return '/rappels';
end;
$$;

revoke execute on function public.mark_delivery_opened(uuid) from public;
grant execute on function public.mark_delivery_opened(uuid) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Cron: every minute, only when something is due, POST to the Edge Function.
-- URL + secret come from Vault (names below); nothing happens until they exist.
--   select vault.create_secret('<function url>', 'send_reminders_url');
--   select vault.create_secret('<CRON_SECRET>', 'send_reminders_secret');
-- -----------------------------------------------------------------------------
select cron.schedule(
  'send-reminders',
  '* * * * *',
  $cron$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'send_reminders_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'send_reminders_secret')
      ),
      body := '{"mode":"cron"}'::jsonb,
      timeout_milliseconds := 60000
    )
    where exists (select 1 from vault.decrypted_secrets where name = 'send_reminders_url')
      and exists (select 1 from vault.decrypted_secrets where name = 'send_reminders_secret')
      and exists (
        select 1 from public.reminders
        where is_active and next_run_at <= now()
          and (locked_until is null or locked_until <= now())
      );
  $cron$
);
