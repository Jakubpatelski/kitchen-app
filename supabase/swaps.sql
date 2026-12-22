-- ════════════════════════════════════════════════════════════════════════════
--  Week swaps and the photo on a finished week.
--  Run after schema.sql: Supabase → SQL Editor → New query → Run.
--  Only adds things, and is safe to run more than once.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Photo of the clean kitchen (optional) ──────────────────────────────────
-- Holds the file name in the "guides" bucket, never a full link.
alter table public.signups add column if not exists done_photo text
  check (done_photo ~ '^[0-9a-f-]{36}\.jpg$');
grant update (done_photo) on public.signups to authenticated;

-- A week that isn't done has no photo.
create or replace function public.tidy_done_photo() returns trigger
language plpgsql set search_path = public as $$
begin
  if not new.done then
    new.done_photo := null;
  end if;
  return new;
end $$;
create or replace trigger signups_tidy_photo before insert or update on public.signups
  for each row execute function public.tidy_done_photo();

-- ─── Swap requests ──────────────────────────────────────────────────────────
-- from_user gives from_week and wants to_week, which to_user has.
create table if not exists public.week_swaps (
  id          uuid primary key default gen_random_uuid(),
  from_week   date not null,
  to_week     date not null,
  from_user   uuid not null references public.profiles (id) on delete cascade,
  to_user     uuid not null references public.profiles (id) on delete cascade,
  from_name   text not null,
  to_name     text not null,
  -- closed = one of the weeks was given up, finished or swapped with someone else
  status      text not null default 'open' check (status in ('open', 'accepted', 'declined', 'cancelled', 'closed')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
create unique index if not exists week_swaps_one_open on public.week_swaps (from_week, to_week) where status = 'open';

-- You only see requests you sent or got. All changes go through the functions below.
alter table public.week_swaps enable row level security;
revoke all on public.week_swaps from public, anon, authenticated;
grant select on public.week_swaps to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'week_swaps' and policyname = 'week_swaps: read') then
    create policy "week_swaps: read" on public.week_swaps for select to authenticated
      using (public.is_member() and auth.uid() in (from_user, to_user));
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'week_swaps') then
    alter publication supabase_realtime add table public.week_swaps;
  end if;
end $$;

-- A week changes hands, is given up or is finished: open requests on it no longer count.
create or replace function public.close_week_swaps() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' or new.done or new.user_id is distinct from old.user_id then
    update week_swaps set status = 'closed', answered_at = now()
    where status = 'open' and old.week_start in (from_week, to_week);
  end if;
  return null;
end $$;
create or replace trigger signups_close_swaps after update or delete on public.signups
  for each row execute function public.close_week_swaps();

-- Ask the person who has p_to to trade it for your own week p_from.
create or replace function public.ask_swap(p_from date, p_to date) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  this_week date := date_trunc('week', now() at time zone 'Europe/Copenhagen')::date;
  mine      signups%rowtype;
  theirs    signups%rowtype;
  new_id    uuid;
begin
  if not is_member() then
    raise exception 'Join the kitchen first';
  end if;
  perform 1 from signups where week_start in (p_from, p_to) order by week_start for update;
  select * into mine   from signups where week_start = p_from;
  select * into theirs from signups where week_start = p_to;
  if mine.user_id is distinct from auth.uid() then
    raise exception 'You can only swap your own week';
  end if;
  if theirs.user_id is null or theirs.user_id = auth.uid() then
    raise exception 'Nobody else has that week';
  end if;
  if mine.done or theirs.done or p_from < this_week or p_to < this_week then
    raise exception 'Weeks that are over or done can’t be swapped';
  end if;
  if exists (select 1 from week_swaps where status = 'open'
             and ((from_week = p_from and to_week = p_to) or (from_week = p_to and to_week = p_from))) then
    raise exception 'There is already a request to swap these weeks';
  end if;
  insert into week_swaps (from_week, to_week, from_user, to_user, from_name, to_name)
  values (p_from, p_to, mine.user_id, theirs.user_id, mine.name, theirs.name)
  returning id into new_id;
  return new_id;
end $$;

-- Accept or decline a request you got. Accepting trades both weeks in one go.
create or replace function public.answer_swap(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  this_week date := date_trunc('week', now() at time zone 'Europe/Copenhagen')::date;
  s         week_swaps%rowtype;
  a         signups%rowtype;
  b         signups%rowtype;
begin
  select * into s from week_swaps where id = p_id and to_user = auth.uid();
  if s.id is null then
    raise exception 'This request isn’t for you';
  end if;
  -- Weeks first, then the request: every path locks in this order
  perform 1 from signups where week_start in (s.from_week, s.to_week) order by week_start for update;
  select * into s from week_swaps where id = p_id for update;
  if s.status <> 'open' then
    raise exception 'This request is no longer open';
  end if;

  if p_accept is not true then
    update week_swaps set status = 'declined', answered_at = now() where id = p_id;
    return;
  end if;

  select * into a from signups where week_start = s.from_week;
  select * into b from signups where week_start = s.to_week;
  if a.user_id is distinct from s.from_user or b.user_id is distinct from s.to_user
     or a.done or b.done or s.from_week < this_week or s.to_week < this_week then
    raise exception 'These weeks can’t be swapped any more';
  end if;

  update week_swaps set status = 'accepted', answered_at = now() where id = p_id;
  -- The trigger above closes every other open request on the two weeks
  update signups set user_id = b.user_id, room = b.room, name = b.name where week_start = a.week_start;
  update signups set user_id = a.user_id, room = a.room, name = a.name where week_start = b.week_start;
end $$;

-- Take back a request you sent.
create or replace function public.cancel_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update week_swaps set status = 'cancelled', answered_at = now()
  where id = p_id and from_user = auth.uid() and status = 'open';
  if not found then
    raise exception 'This request is no longer open';
  end if;
end $$;

revoke all on function public.tidy_done_photo(), public.close_week_swaps(),
  public.ask_swap(date, date), public.answer_swap(uuid, boolean), public.cancel_swap(uuid) from public, anon, authenticated;
grant execute on function public.ask_swap(date, date), public.answer_swap(uuid, boolean), public.cancel_swap(uuid) to authenticated;

-- Make the new table and column available to the app right away.
notify pgrst, 'reload schema';
