-- ════════════════════════════════════════════════════════════════════════════
--  Discord reminders (optional) — run once in the SQL Editor, after schema.sql.
--  Safe to run again. Nothing is posted until an admin connects a channel on
--  the Admin page.
--
--  Monday 9:00   who has the kitchen this week
--  Sunday 17:00  a reminder, if the week isn't marked as done
--  On click      admins can post the current status from the Schedule page
-- ════════════════════════════════════════════════════════════════════════════
create extension if not exists pg_net;
create extension if not exists pg_cron with schema pg_catalog;

-- The webhook link works like a password: the app can save it but never read it.
create table if not exists public.discord_settings (
  id          int primary key default 1 check (id = 1),
  webhook_url text not null default ''
);
insert into public.discord_settings (id) values (1) on conflict (id) do nothing;
alter table public.discord_settings enable row level security;
revoke all on public.discord_settings from anon, authenticated;

-- ─── Used by the Admin page ─────────────────────────────────────────────────
create or replace function public.discord_connected() returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() and exists (select 1 from discord_settings where webhook_url <> '')
$$;

-- An empty link disconnects Discord.
create or replace function public.set_discord_webhook(p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare
  url text := trim(coalesce(p_url, ''));
begin
  if not is_admin() then
    raise exception 'Only admins can change settings';
  end if;
  -- Only real Discord webhooks, so this can't be used to call other addresses
  if url <> '' and url !~ '^https://(discord|discordapp)\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$' then
    raise exception 'That is not a Discord webhook link';
  end if;
  update discord_settings set webhook_url = url where id = 1;
end $$;

create or replace function public.test_discord() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only admins can send a test';
  end if;
  if not discord_post('👋 The kitchen app is connected. Cleaning reminders will show up here.') then
    raise exception 'Connect a Discord channel first';
  end if;
end $$;

-- The "Post to Discord" button on the Schedule page.
create or replace function public.send_discord(p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only admins can post to Discord';
  end if;
  if char_length(trim(coalesce(p_text, ''))) not between 1 and 1000 then
    raise exception 'The message must be between 1 and 1000 characters';
  end if;
  if not discord_post(trim(p_text)) then
    raise exception 'Connect a Discord channel first';
  end if;
end $$;

-- ─── Internal: never callable from the app ──────────────────────────────────
-- Returns false when no channel is connected.
create or replace function public.discord_post(p_text text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  url text;
begin
  select webhook_url into url from discord_settings where id = 1;
  if coalesce(url, '') = '' then
    return false;
  end if;
  perform net.http_post(
    url := url,
    -- allowed_mentions: a name like "@everyone" must not ping the whole server
    body := jsonb_build_object('content', p_text, 'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb))
  );
  return true;
end $$;

-- Posts the right reminder for the given moment, and returns its text
-- (null when there is nothing to post).
create or replace function public.discord_reminder(p_now timestamptz default now()) returns text
language plpgsql security definer set search_path = public as $$
declare
  local_now timestamp := p_now at time zone 'Europe/Copenhagen';
  monday    date := date_trunc('week', local_now)::date;
  week_text text := 'Week ' || to_char(monday, 'FMIW');
  s         signups%rowtype;
  msg       text;
begin
  select * into s from signups where week_start = monday;

  if extract(isodow from local_now) = 1 and extract(hour from local_now) = 9 then
    msg := case when s.week_start is null
      then format('🧽 %s: nobody has taken the kitchen yet. Who can do it?', week_text)
      else format('🧽 %s: %s (%s) has the kitchen this week.', week_text, s.name, s.room) end;
  elsif extract(isodow from local_now) = 7 and extract(hour from local_now) = 17
        and s.week_start is not null and not s.done then
    msg := format('⏰ %s (%s): %s ends today. Please finish the kitchen and mark it as done in the app.',
                  s.name, s.room, week_text);
  end if;

  if msg is not null then
    perform discord_post(msg);
  end if;
  return msg;
end $$;

revoke all on function public.discord_connected(), public.set_discord_webhook(text), public.test_discord(),
  public.send_discord(text), public.discord_post(text), public.discord_reminder(timestamptz) from public, anon, authenticated;
grant execute on function public.discord_connected(), public.set_discord_webhook(text), public.test_discord(),
  public.send_discord(text) to authenticated;

-- ─── Schedule ───────────────────────────────────────────────────────────────
-- Cron runs in UTC. Each job runs at both possible hours, and discord_reminder
-- only posts at the one that is 9:00 / 17:00 in Denmark (summer or winter time).
select cron.schedule('discord-monday', '0 7,8 * * 1',   'select public.discord_reminder()');
select cron.schedule('discord-sunday', '0 15,16 * * 0', 'select public.discord_reminder()');
