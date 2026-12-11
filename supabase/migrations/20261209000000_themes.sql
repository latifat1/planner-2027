-- =============================================================================
-- Step 7 — Interface themes
-- profiles.theme       theme used by day (or always when follow_system is off)
-- profiles.theme_dark  dark theme used when the device is in dark mode
-- profiles.follow_system
-- Theme ids are validated by the server against src/lib/themes.ts (adding a
-- theme must not need a migration): the database only checks their format.
-- =============================================================================
alter table public.profiles
  add column if not exists theme text not null default 'terracotta',
  add column if not exists theme_dark text not null default 'minuit',
  add column if not exists follow_system boolean not null default false;

alter table public.profiles drop constraint if exists profiles_theme_format_check;
alter table public.profiles add constraint profiles_theme_format_check
  check (theme ~ '^[a-z0-9-]{1,40}$' and theme_dark ~ '^[a-z0-9-]{1,40}$');
