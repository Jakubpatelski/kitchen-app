-- Something's broken: reports from flatmates, shown on the Kitchen page.
-- Run in the Supabase SQL Editor after schema.sql. Safe to run more than once.

create table if not exists public.problems (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles (id) on delete set null,
  name       text not null,
  title      text not null check (char_length(btrim(title)) between 1 and 80),
  note       text not null default '' check (char_length(note) <= 500),
  -- File name in the "guides" bucket, never a full address
  photo      text check (photo ~ '^[0-9a-f-]{36}\.jpg$'),
  created_at timestamptz not null default now(),
  fixed      boolean not null default false,
  fixed_by   uuid references public.profiles (id) on delete set null,
  fixed_name text,
  fixed_at   timestamptz
);

create index if not exists problems_fixed_at on public.problems (fixed, fixed_at desc);

-- The database fills in who reported it, so nobody can use someone else's name.
create or replace function public.problem_set_reporter() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select id, name into new.user_id, new.name from profiles where id = auth.uid();
  if new.user_id is null then
    raise exception 'Join the kitchen first';
  end if;
  new.created_at := now();
  new.fixed := false;
  new.fixed_by := null;
  new.fixed_name := null;
  new.fixed_at := null;
  return new;
end $$;

-- Marking as fixed stamps who did it and when. Reopening clears it.
create or replace function public.problem_stamp_fixed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.fixed is distinct from old.fixed then
    new.fixed_by   := case when new.fixed then auth.uid() end;
    new.fixed_name := case when new.fixed then (select name from profiles where id = auth.uid()) end;
    new.fixed_at   := case when new.fixed then now() end;
  end if;
  return new;
end $$;

revoke all on function public.problem_set_reporter(), public.problem_stamp_fixed() from public, anon, authenticated;

create or replace trigger problems_set_reporter before insert on public.problems
  for each row execute function public.problem_set_reporter();
create or replace trigger problems_stamp_fixed before update on public.problems
  for each row execute function public.problem_stamp_fixed();

-- ─── Who can do what ────────────────────────────────────────────────────────
alter table public.problems enable row level security;

-- Only these columns can be written from the app: the text can't be changed later.
revoke all on public.problems from anon, authenticated;
grant select, delete on public.problems to authenticated;
grant insert (title, note, photo) on public.problems to authenticated;
grant update (fixed) on public.problems to authenticated;

drop policy if exists "problems: read"   on public.problems;
drop policy if exists "problems: insert" on public.problems;
drop policy if exists "problems: update" on public.problems;
drop policy if exists "problems: delete" on public.problems;
create policy "problems: read"   on public.problems for select to authenticated using (public.is_member());
create policy "problems: insert" on public.problems for insert to authenticated with check (public.is_member());
create policy "problems: update" on public.problems for update to authenticated using (public.is_member()) with check (public.is_member());
create policy "problems: delete" on public.problems for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ─── Live updates ───────────────────────────────────────────────────────────
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'problems') then
    alter publication supabase_realtime add table public.problems;
  end if;
end $$;
