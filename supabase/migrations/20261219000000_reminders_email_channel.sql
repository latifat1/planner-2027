-- Push notifications are not sent yet: a reminder without "email" never sent anything
-- (the job ignores "push"). Such reminders get "email" too; their other channels are
-- kept for later. Inactive ones are updated as well (ready if they are turned back on),
-- but none is reactivated and next_run_at is unchanged.
update public.reminders
set channels = array_append(channels, 'email')
where not ('email' = any (channels));

-- New reminders default to e-mail (the app always sends the channels explicitly).
alter table public.reminders alter column channels set default array['email'];
