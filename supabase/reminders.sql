-- ════════════════════════════════════════════════════════════════════════════
--  Phone reminders (optional): run once in the SQL Editor, after schema.sql.
--  Safe to run again. Nothing is sent until push_connect() has been run (below).
--
--  Sunday 17:00  you have this week and it isn't marked as done
--  Sunday 18:00  your week starts tomorrow
--  (Danish time. Only to people who turned reminders on, on their own devices.)
--
--  The database picks who to remind and hands the messages to the app's own
--  address on Vercel (api/push.ts), which sends them to the phones.
--
--  Connect it, with the same secret as PUSH_SECRET on Vercel:
--    select push_connect('https://YOUR-APP.vercel.app/api/push', 'YOUR-SECRET');
--  Then turn reminders on in the app and send yourself a test:
--    select push_test('YOUR-LOGIN-EMAIL');
-- ════════════════════════════════════════════════════════════════════════════
create extension if not exists pg_net;
create extension if not exists pg_cron with schema pg_catalog;

-- One row per device. The keys let the app send to that device and nothing else.
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

-- Where to send, and the shared secret. Never readable from the app.
create table if not exists public.push_settings (
  id     int primary key default 1 check (id = 1),
  url    text not null default '',
  secret text not null default ''
);
insert into public.push_settings (id) values (1) on conflict (id) do nothing;

-- Batches whose answer hasn't been read yet (the answer lists dead devices).
create table if not exists public.push_batches (
  request_id bigint primary key,
  sent_at    timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.push_settings      enable row level security;
alter table public.push_batches       enable row level security;
revoke all on public.push_subscriptions, public.push_settings, public.push_batches from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated; -- new rows only through push_subscribe()

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'push: read own') then
    create policy "push: read own" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'push: delete own') then
    create policy "push: delete own" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
  end if;
end $$;

-- ─── Used by the app ────────────────────────────────────────────────────────
-- The app hides reminders until they are connected.
create or replace function public.push_ready() returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and exists (select 1 from push_settings where url <> '' and secret <> '')
$$;

-- Turn reminders on for this device. A phone that changes hands follows the
-- person who turned them on last.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then
    raise exception 'Join the kitchen first';
  end if;
  -- Only the real push services of browsers, so this can't be used to call other addresses
  if char_length(p_endpoint) > 1000 or p_endpoint !~
     '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[!-~]+$' then
    raise exception 'This browser is not supported';
  end if;
  if p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$' or p_auth !~ '^[A-Za-z0-9_-]{16,40}$' then
    raise exception 'This browser is not supported';
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = clock_timestamp();
  -- At most 10 devices each, the newest ones
  delete from push_subscriptions where endpoint in (
    select endpoint from push_subscriptions where user_id = auth.uid() order by created_at desc, endpoint offset 10
  );
end $$;

-- ─── Internal: never callable from the app ──────────────────────────────────
create or replace function public.push_connect(p_url text, p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_url !~ '^https://[a-z0-9.-]+/api/push$' then
    raise exception 'The address must look like https://YOUR-APP.vercel.app/api/push';
  end if;
  if char_length(p_secret) < 32 then
    raise exception 'The secret must be at least 32 characters';
  end if;
  update push_settings set url = p_url, secret = p_secret where id = 1;
end $$;

-- Who should hear what at the given moment. Changes nothing, so it's safe to look:
--   select * from push_due('2027-01-10 18:00 Europe/Copenhagen');
create or replace function public.push_due(p_now timestamptz default now())
returns table (user_id uuid, title text, body text)
language plpgsql stable security definer set search_path = public as $$
declare
  local_now timestamp := p_now at time zone 'Europe/Copenhagen';
  monday    date := date_trunc('week', local_now)::date;
begin
  if extract(isodow from local_now) <> 7 then
    return;
  end if;
  if extract(hour from local_now) = 17 then
    return query
      select s.user_id, 'Is the kitchen done?'::text,
             format('Week %s ends today. Mark it as done in the app when you have cleaned.', to_char(s.week_start, 'FMIW'))
      from signups s where s.week_start = monday and not s.done and s.user_id is not null;
  elsif extract(hour from local_now) = 18 then
    return query
      select s.user_id, 'Your kitchen week starts tomorrow'::text,
             format('You have week %s, %s to %s.', to_char(s.week_start, 'FMIW'),
                    to_char(s.week_start, 'FMDD Mon'), to_char(s.week_start + 6, 'FMDD Mon'))
      from signups s where s.week_start = monday + 7 and not s.done and s.user_id is not null;
  end if;
end $$;

-- Sends the messages. Returns how many devices they go to.
create or replace function public.push_post(p_messages jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  settings push_settings%rowtype;
  request  bigint;
begin
  select * into settings from push_settings where id = 1;
  if coalesce(settings.url, '') = '' or coalesce(settings.secret, '') = '' or jsonb_array_length(p_messages) = 0 then
    return 0;
  end if;
  select net.http_post(
    url := settings.url,
    body := jsonb_build_object('messages', p_messages),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', settings.secret),
    timeout_milliseconds := 30000
  ) into request;
  insert into push_batches (request_id) values (request) on conflict (request_id) do update set sent_at = now();
  return jsonb_array_length(p_messages);
end $$;

create or replace function public.push_remind(p_now timestamptz default now()) returns int
language sql security definer set search_path = public as $$
  select push_post(coalesce(jsonb_agg(jsonb_build_object(
    'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'title', m.title, 'body', m.body)), '[]'::jsonb))
  from push_due(p_now) m join push_subscriptions d on d.user_id = m.user_id
$$;

create or replace function public.push_test(p_email text) returns int
language sql security definer set search_path = public as $$
  select push_post(coalesce(jsonb_agg(jsonb_build_object(
    'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth,
    'title', 'Reminders work', 'body', 'This is a test from the kitchen app.')), '[]'::jsonb))
  from profiles p join push_subscriptions d on d.user_id = p.id where lower(p.email) = lower(trim(p_email))
$$;

-- Removes devices that the push service says no longer exist (app deleted,
-- reminders turned off in the phone's settings). Anything unclear is kept.
create or replace function public.push_clean() returns int
language plpgsql security definer set search_path = public as $$
declare
  batch   record;
  removed int := 0;
  n       int;
begin
  for batch in
    select b.request_id, b.sent_at, r.content
    from push_batches b join net._http_response r on r.id = b.request_id
    where r.status_code = 200 and r.created >= b.sent_at - interval '1 minute'
  loop
    begin
      delete from push_subscriptions
      where created_at <= batch.sent_at -- turned on again since then: keep
        and endpoint in (select jsonb_array_elements_text(batch.content::jsonb -> 'gone'));
      get diagnostics n = row_count;
      removed := removed + n;
    exception when others then
      null; -- not an answer we understand
    end;
    delete from push_batches where request_id = batch.request_id;
  end loop;
  delete from push_batches where sent_at < now() - interval '1 day';
  return removed;
end $$;

revoke all on function public.push_ready(), public.push_subscribe(text, text, text), public.push_connect(text, text),
  public.push_due(timestamptz), public.push_post(jsonb), public.push_remind(timestamptz), public.push_test(text),
  public.push_clean() from public, anon, authenticated;
grant execute on function public.push_ready(), public.push_subscribe(text, text, text) to authenticated;

-- ─── Schedule ───────────────────────────────────────────────────────────────
-- Cron runs in UTC: 17:00 and 18:00 in Denmark are 15 and 16 in summer, 16 and
-- 17 in winter. push_due only answers at the right Danish hour.
select cron.schedule('push-sunday', '0 15,16,17 * * 0', 'select public.push_remind()');
select cron.schedule('push-clean',  '10 * * * 0',       'select public.push_clean()');
