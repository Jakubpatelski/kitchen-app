-- ════════════════════════════════════════════════════════════════════════════
--  Kitchen app — run this once in Supabase → SQL Editor → New query → Run.
--  Made for a fresh project. (Ran an older version? See RESET at the bottom.)
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. Settings: invite code + payment details (one row) ───────────────────
create table public.kitchen_settings (
  id                int primary key default 1 check (id = 1),
  invite_code       text not null,
  collector_id      uuid,               -- who receives MobilePay payments
  mobilepay_number  text not null default '',
  default_amount    int  not null default 15 check (default_amount > 0)
);
-- 👇 CHANGE THIS to your own secret code and share it only with your kitchen.
insert into public.kitchen_settings (invite_code) values ('change-me-123');

-- ─── 2. Rooms (edit these to your real rooms) ───────────────────────────────
create table public.rooms (
  name     text primary key,
  position int  not null default 0
);
insert into public.rooms (name, position) values
  ('Room 1', 1), ('Room 2', 2), ('Room 3', 3), ('Room 4', 4), ('Room 5', 5),
  ('Room 6', 6), ('Room 7', 7), ('Room 8', 8), ('Room 9', 9), ('Room 10', 10),
  ('Room 11', 11);

-- ─── 3. Profiles: one per person who has joined the kitchen ─────────────────
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  room       text not null references public.rooms (name) on update cascade,
  email      text not null default '',
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.kitchen_settings
  add constraint collector_fk foreign key (collector_id) references public.profiles (id) on delete set null;

-- ─── 4. Weekly cleaning sign-ups (week_start = Monday of the ISO/Danish week)
create table public.signups (
  week_start date primary key,
  user_id    uuid references public.profiles (id) on delete set null,
  room       text not null references public.rooms (name) on update cascade,
  name       text not null,
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

-- ─── 5. Cleaning guide sections ─────────────────────────────────────────────
create table public.sections (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 1 and 80),
  notes      text not null default '',
  image_urls text[] not null default '{}',
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ─── 6. Payments (people report a MobilePay transfer, the collector confirms)
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles (id) on delete set null,
  name         text not null,
  room         text not null references public.rooms (name) on update cascade,
  amount       int  not null check (amount between 1 and 10000),  -- whole kroner
  note         text not null default '' check (char_length(note) <= 120),
  status       text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  created_at   timestamptz not null default now()
);

-- ─── Helper functions ───────────────────────────────────────────────────────
create function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create function public.is_collector() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kitchen_settings where collector_id = auth.uid())
$$;

-- Join the kitchen with the invite code. The very first person becomes admin
-- and the payment collector.
create function public.join_kitchen(p_code text, p_name text, p_room text) returns void
language plpgsql security definer set search_path = public as $$
declare
  first_member boolean;
begin
  if auth.uid() is null then
    raise exception 'Not logged in';
  end if;
  if not exists (select 1 from kitchen_settings where invite_code = p_code) then
    raise exception 'Wrong kitchen code';
  end if;
  first_member := not exists (select 1 from profiles);
  insert into profiles (id, name, room, email, is_admin)
  values (auth.uid(), trim(p_name), p_room,
          coalesce((select email from auth.users where id = auth.uid()), ''),
          first_member)
  on conflict (id) do update set name = excluded.name, room = excluded.room;
  if first_member then
    update kitchen_settings set collector_id = auth.uid() where id = 1;
  end if;
end $$;

-- Settings that every member may read (no invite code unless you're admin).
create function public.get_settings()
returns table (invite_code text, collector_id uuid, collector_name text, mobilepay_number text, default_amount int)
language sql stable security definer set search_path = public as $$
  select case when is_admin() then s.invite_code end,
         s.collector_id, p.name, s.mobilepay_number, s.default_amount
  from kitchen_settings s
  left join profiles p on p.id = s.collector_id
  where is_member()
$$;

create function public.update_settings(p_invite_code text, p_collector_id uuid, p_mobilepay_number text, p_default_amount int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only admins can change settings';
  end if;
  update kitchen_settings set
    invite_code      = coalesce(nullif(trim(p_invite_code), ''), invite_code),
    collector_id     = p_collector_id,
    mobilepay_number = trim(p_mobilepay_number),
    default_amount   = p_default_amount
  where id = 1; -- Supabase rejects updates without a where
end $$;

-- Taking a week / reporting a payment: fill in who you are from your profile.
create function public.set_owner_from_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select id, name, room into new.user_id, new.name, new.room
  from profiles where id = auth.uid();
  if new.user_id is null then
    raise exception 'Join the kitchen first';
  end if;
  if tg_table_name = 'signups' then
    new.done := false;
  else
    new.status := 'pending';
    new.confirmed_by := null;
    new.confirmed_at := null;
  end if;
  return new;
end $$;

create trigger signups_set_owner  before insert on public.signups  for each row execute function public.set_owner_from_profile();
create trigger payments_set_owner before insert on public.payments for each row execute function public.set_owner_from_profile();

-- Confirming / rejecting a payment stamps who did it and when.
create function public.stamp_payment_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.confirmed_by := case when new.status = 'pending' then null else auth.uid() end;
    new.confirmed_at := case when new.status = 'pending' then null else now() end;
  end if;
  return new;
end $$;
create trigger payments_stamp before update on public.payments for each row execute function public.stamp_payment_review();

-- Removing someone frees the weeks they had taken from today on.
create function public.free_future_weeks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from signups where user_id = old.id and week_start >= date_trunc('week', now())::date;
  return old;
end $$;
create trigger profiles_free_weeks before delete on public.profiles for each row execute function public.free_future_weeks();

-- ─── Row level security (who can do what) ───────────────────────────────────
alter table public.kitchen_settings enable row level security; -- read only through get_settings()
alter table public.rooms            enable row level security;
alter table public.profiles         enable row level security;
alter table public.signups          enable row level security;
alter table public.sections         enable row level security;
alter table public.payments         enable row level security;

revoke all on all tables in schema public from anon;

-- Newer Supabase projects don't give API access to new tables by default.
-- The policies below still decide which rows each person can touch.
revoke all on public.kitchen_settings from authenticated;
grant select on public.rooms to authenticated;
grant select, delete on public.profiles to authenticated;
grant select, insert, delete on public.signups, public.sections, public.payments to authenticated;
grant execute on function public.is_member(), public.is_admin(), public.is_collector(),
  public.join_kitchen(text, text, text), public.get_settings(),
  public.update_settings(text, uuid, text, int) to authenticated;

-- Rooms: any logged-in user (needed for the join form)
create policy "rooms: read" on public.rooms for select to authenticated using (true);

-- Profiles: members see each other, edit only their own name/room, admins remove people
create policy "profiles: read"   on public.profiles for select to authenticated using (public.is_member());
create policy "profiles: update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: delete" on public.profiles for delete to authenticated using (public.is_admin() and id <> auth.uid());
revoke insert, update on public.profiles from authenticated;
grant update (name, room) on public.profiles to authenticated;

-- Sign-ups: members see all, take a week for themselves, owner/admin can tick or give up
create policy "signups: read"   on public.signups for select to authenticated using (public.is_member());
create policy "signups: insert" on public.signups for insert to authenticated with check (public.is_member());
create policy "signups: update" on public.signups for update to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "signups: delete" on public.signups for delete to authenticated using (user_id = auth.uid() or public.is_admin());
revoke update on public.signups from authenticated;
grant update (done) on public.signups to authenticated;

-- Guide sections: members see and add, creator/admin can delete
create policy "sections: read"   on public.sections for select to authenticated using (public.is_member());
create policy "sections: insert" on public.sections for insert to authenticated with check (public.is_member() and created_by = auth.uid());
create policy "sections: delete" on public.sections for delete to authenticated using (created_by = auth.uid() or public.is_admin());

-- Payments: everyone sees all (transparent), you report your own,
-- only the collector or an admin can confirm/reject, you can delete your own pending one
create policy "payments: read"   on public.payments for select to authenticated using (public.is_member());
create policy "payments: insert" on public.payments for insert to authenticated with check (public.is_member());
create policy "payments: review" on public.payments for update to authenticated using (public.is_collector() or public.is_admin());
create policy "payments: delete" on public.payments for delete to authenticated
  using ((user_id = auth.uid() and status = 'pending') or public.is_admin());
revoke update on public.payments from authenticated;
grant update (status) on public.payments to authenticated;

-- ─── Live updates ───────────────────────────────────────────────────────────
alter publication supabase_realtime add table public.signups, public.sections, public.profiles, public.payments;

-- ─── Photo storage ──────────────────────────────────────────────────────────
-- Public bucket: photos load fast; file names are random so they can't be guessed.
insert into storage.buckets (id, name, public)
values ('guides', 'guides', true)
on conflict (id) do nothing;

create policy "guides: members upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'guides' and public.is_member());


-- ════════════════════════════════════════════════════════════════════════════
--  RESET — only if you already ran an older version of this file.
--  Run this block first (it deletes all app data), then the whole file above:
--
--  drop table if exists public.payments, public.signups, public.sections,
--    public.profiles, public.rooms, public.kitchen_settings cascade;
--  drop function if exists public.is_member, public.is_admin, public.is_collector,
--    public.join_kitchen, public.get_invite_code, public.get_settings,
--    public.update_settings, public.set_signup_owner, public.set_owner_from_profile,
--    public.stamp_payment_review, public.free_future_weeks cascade;
--  drop policy if exists "anyone can upload guide photos" on storage.objects;
--  drop policy if exists "guides: members upload" on storage.objects;
-- ════════════════════════════════════════════════════════════════════════════
