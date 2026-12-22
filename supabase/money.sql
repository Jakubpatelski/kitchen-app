-- ════════════════════════════════════════════════════════════════════════════
--  Kitchen money and shopping list
--  Run this in the Supabase SQL Editor, after schema.sql.
--  Safe to run more than once: it only adds things and keeps all your data.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Tables ─────────────────────────────────────────────────────────────────
-- What was in the pot before people started using the app. Always one row.
create table if not exists public.kitchen_money (
  id               int primary key default 1 check (id = 1),
  starting_balance int not null default 0 check (starting_balance between -100000 and 100000)  -- whole kroner
);
insert into public.kitchen_money (id) values (1) on conflict (id) do nothing;

create table if not exists public.purchases (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles (id) on delete set null,
  name         text not null,
  item         text not null check (char_length(trim(item)) between 1 and 120),
  amount       int  not null check (amount between 1 and 100000),  -- whole kroner
  bought_on    date not null default current_date,
  receipt_path text,  -- file in the private "receipts" bucket
  created_at   timestamptz not null default now()
);

create table if not exists public.shopping_items (
  id          uuid primary key default gen_random_uuid(),
  item        text not null check (char_length(trim(item)) between 1 and 80),
  added_by    uuid references public.profiles (id) on delete set null,
  added_name  text not null,
  bought      boolean not null default false,
  bought_by   uuid references public.profiles (id) on delete set null,
  bought_name text,
  bought_at   timestamptz,
  created_at  timestamptz not null default now()
);

-- ─── Who did it: always filled in from your own profile ─────────────────────
create or replace function public.set_purchase_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := null;
  select id, name into new.user_id, new.name from profiles where id = auth.uid();
  if new.user_id is null then
    raise exception 'Join the kitchen first';
  end if;
  if new.receipt_path is not null and split_part(new.receipt_path, '/', 1) <> auth.uid()::text then
    raise exception 'That receipt belongs to someone else';
  end if;
  return new;
end $$;
create or replace trigger purchases_set_owner before insert on public.purchases
  for each row execute function public.set_purchase_owner();

create or replace function public.stamp_shopping_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    if me.id is null then
      raise exception 'Join the kitchen first';
    end if;
    new.added_by := me.id;
    new.added_name := me.name;
    new.bought := false;
    new.bought_by := null;
    new.bought_name := null;
    new.bought_at := null;
  elsif new.bought is distinct from old.bought then
    new.bought_by := case when new.bought then me.id end;
    new.bought_name := case when new.bought then me.name end;
    new.bought_at := case when new.bought then now() end;
  end if;
  return new;
end $$;
create or replace trigger shopping_items_stamp before insert or update on public.shopping_items
  for each row execute function public.stamp_shopping_item();

-- ─── What's left = starting balance + confirmed payments - purchases ────────
create or replace function public.kitchen_balance()
returns table (starting int, paid_in bigint, spent bigint)
language sql stable security definer set search_path = public as $$
  select m.starting_balance,
         (select coalesce(sum(amount), 0) from payments where status = 'confirmed'),
         (select coalesce(sum(amount), 0) from purchases)
  from kitchen_money m
  where m.id = 1 and is_member()
$$;
revoke all on function public.kitchen_balance() from public, anon;
grant execute on function public.kitchen_balance() to authenticated;

-- ─── Who can do what ────────────────────────────────────────────────────────
alter table public.kitchen_money  enable row level security;
alter table public.purchases      enable row level security;
alter table public.shopping_items enable row level security;

revoke all on public.kitchen_money, public.purchases, public.shopping_items from anon, authenticated;
grant select on public.kitchen_money to authenticated;
grant update (starting_balance) on public.kitchen_money to authenticated;
grant select, insert, delete on public.purchases, public.shopping_items to authenticated;
grant update (bought) on public.shopping_items to authenticated;

drop policy if exists "kitchen_money: read" on public.kitchen_money;
create policy "kitchen_money: read" on public.kitchen_money for select to authenticated using (public.is_member());
drop policy if exists "kitchen_money: update" on public.kitchen_money;
create policy "kitchen_money: update" on public.kitchen_money for update to authenticated
  using (public.is_collector() or public.is_admin());

-- Purchases: everyone sees all, you add your own, the author, collector or an admin can delete
drop policy if exists "purchases: read" on public.purchases;
create policy "purchases: read" on public.purchases for select to authenticated using (public.is_member());
drop policy if exists "purchases: insert" on public.purchases;
create policy "purchases: insert" on public.purchases for insert to authenticated with check (public.is_member());
drop policy if exists "purchases: delete" on public.purchases;
create policy "purchases: delete" on public.purchases for delete to authenticated
  using (public.is_member() and (user_id = auth.uid() or public.is_collector() or public.is_admin()));

-- Shopping list: shared, any member can add, tick off and remove
drop policy if exists "shopping: read" on public.shopping_items;
create policy "shopping: read" on public.shopping_items for select to authenticated using (public.is_member());
drop policy if exists "shopping: insert" on public.shopping_items;
create policy "shopping: insert" on public.shopping_items for insert to authenticated with check (public.is_member());
drop policy if exists "shopping: update" on public.shopping_items;
create policy "shopping: update" on public.shopping_items for update to authenticated using (public.is_member());
drop policy if exists "shopping: delete" on public.shopping_items;
create policy "shopping: delete" on public.shopping_items for delete to authenticated using (public.is_member());

-- ─── Live updates ───────────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array['kitchen_money', 'purchases', 'shopping_items'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ─── Receipt photos ─────────────────────────────────────────────────────────
-- Private bucket: receipts can show card details. The app makes a link that
-- stops working after a few minutes. Each person uploads into their own folder.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;

drop policy if exists "receipts: members read" on storage.objects;
create policy "receipts: members read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_member());
drop policy if exists "receipts: upload own" on storage.objects;
create policy "receipts: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_member() and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "receipts: delete" on storage.objects;
create policy "receipts: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_member()
         and (split_part(name, '/', 1) = auth.uid()::text or public.is_collector() or public.is_admin()));
