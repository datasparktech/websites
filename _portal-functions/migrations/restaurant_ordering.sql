-- Restaurant ordering add-on: one store per client site. Menu, promos and orders.
-- Owners (client members) and admins manage everything through RLS; customers only go through the `ordering` edge function.
create table if not exists public.ro_stores (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  public_key text not null unique default encode(gen_random_bytes(12), 'hex'),
  name text not null,
  active boolean not null default true,          -- add-on switched on (subscription)
  accepting boolean not null default true,       -- owner can pause online orders
  stripe_account text,                           -- Stripe Connect account (acct_...)
  charges_enabled boolean not null default false,
  settings jsonb not null default '{}'::jsonb,   -- hours, timezone, order types, delivery zips/fee/min, tax, tips, prep, catering, emails
  next_number int not null default 1001,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ro_stores_client on public.ro_stores(client_id);

create table if not exists public.ro_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ro_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null, description text, sort int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists ro_categories_store on public.ro_categories(store_id);

create table if not exists public.ro_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ro_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  category_id uuid references public.ro_categories(id) on delete set null,
  name text not null, description text, price_cents int not null default 0 check (price_cents >= 0),
  image text, active boolean not null default true, sold_out boolean not null default false, sort int not null default 0,
  options jsonb not null default '[]'::jsonb,    -- [{name, required, max, choices:[{name, price_cents}]}]
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ro_items_store on public.ro_items(store_id);

create table if not exists public.ro_promos (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ro_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  code text not null, kind text not null default 'percent' check (kind in ('percent','amount')),
  value numeric(10,2) not null check (value > 0), min_cents int not null default 0,
  starts_at timestamptz, ends_at timestamptz, max_uses int, uses int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, code)
);

create table if not exists public.ro_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ro_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  number int not null,
  token text not null default encode(gen_random_bytes(12), 'hex'),   -- lets the customer see their own order
  type text not null check (type in ('pickup','delivery','dinein','catering')),
  status text not null default 'pending_payment' check (status in ('pending_payment','new','accepted','ready','completed','cancelled','refunded','expired')),
  customer jsonb not null default '{}'::jsonb,   -- {name, phone, email}
  table_label text, scheduled_for timestamptz, address jsonb, notes text,
  items jsonb not null default '[]'::jsonb,      -- [{item_id, name, qty, unit_cents, options:[{group, choice, price_cents}], note, line_cents}]
  subtotal_cents int not null default 0, discount_cents int not null default 0, delivery_cents int not null default 0,
  tax_cents int not null default 0, tip_cents int not null default 0, total_cents int not null default 0,
  promo_code text, stripe_session text, payment_intent text, refunded_cents int not null default 0,
  prep_minutes int, accepted_at timestamptz, ready_at timestamptz, completed_at timestamptz, paid_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ro_orders_store_created on public.ro_orders(store_id, created_at desc);
create index if not exists ro_orders_status on public.ro_orders(store_id, status);

-- next order number for a store (atomic)
create or replace function public.ro_next_number(p_store uuid) returns int language sql security definer set search_path = '' as $$
  update public.ro_stores set next_number = next_number + 1 where id = p_store returning next_number - 1;
$$;
revoke all on function public.ro_next_number(uuid) from public, anon, authenticated;

alter table public.ro_stores enable row level security;
alter table public.ro_categories enable row level security;
alter table public.ro_items enable row level security;
alter table public.ro_promos enable row level security;
alter table public.ro_orders enable row level security;

do $$ declare t text; begin
  foreach t in array array['ro_categories','ro_items','ro_promos'] loop
    execute format('drop policy if exists %1$s_manage on public.%1$s', t);
    execute format('create policy %1$s_manage on public.%1$s for all to authenticated using (public.is_admin() or client_id in (select public.my_client_ids())) with check (public.is_admin() or client_id in (select public.my_client_ids()))', t);
  end loop;
end $$;
-- stores: owners read + edit their settings; creating/removing a store and the Stripe fields are admin / edge function only
drop policy if exists ro_stores_read on public.ro_stores;
create policy ro_stores_read on public.ro_stores for select to authenticated using (public.is_admin() or client_id in (select public.my_client_ids()));
drop policy if exists ro_stores_update on public.ro_stores;
create policy ro_stores_update on public.ro_stores for update to authenticated using (public.is_admin() or client_id in (select public.my_client_ids())) with check (public.is_admin() or client_id in (select public.my_client_ids()));
drop policy if exists ro_stores_admin on public.ro_stores;
create policy ro_stores_admin on public.ro_stores for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- orders: owners read and move orders along (accept / ready / complete); payments and refunds go through the edge function
drop policy if exists ro_orders_read on public.ro_orders;
create policy ro_orders_read on public.ro_orders for select to authenticated using (public.is_admin() or client_id in (select public.my_client_ids()));
drop policy if exists ro_orders_update on public.ro_orders;
create policy ro_orders_update on public.ro_orders for update to authenticated using (public.is_admin() or client_id in (select public.my_client_ids())) with check (public.is_admin() or client_id in (select public.my_client_ids()));

-- owners must not change Stripe fields or numbering on their own store
create or replace function public.ro_stores_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() and coalesce(auth.role(), '') = 'authenticated' then
    new.stripe_account := old.stripe_account; new.charges_enabled := old.charges_enabled; new.next_number := old.next_number;
    new.active := old.active; new.client_id := old.client_id; new.public_key := old.public_key;
  end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists ro_stores_guard on public.ro_stores;
create trigger ro_stores_guard before update on public.ro_stores for each row execute function public.ro_stores_guard();
-- owners may only move order status / prep time, never money fields
create or replace function public.ro_orders_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() and coalesce(auth.role(), '') = 'authenticated' then
    if new.status not in ('new','accepted','ready','completed') or old.status in ('pending_payment','cancelled','refunded','expired') then raise exception 'Use Cancel & refund for this order'; end if;
    new.total_cents := old.total_cents; new.subtotal_cents := old.subtotal_cents; new.tip_cents := old.tip_cents; new.tax_cents := old.tax_cents;
    new.discount_cents := old.discount_cents; new.delivery_cents := old.delivery_cents; new.refunded_cents := old.refunded_cents;
    new.items := old.items; new.customer := old.customer; new.stripe_session := old.stripe_session; new.payment_intent := old.payment_intent; new.paid_at := old.paid_at;
    new.client_id := old.client_id; new.store_id := old.store_id; new.token := old.token; new.number := old.number;
  end if;
  if new.status = 'accepted' and old.status <> 'accepted' then new.accepted_at := now(); end if;
  if new.status = 'ready' and old.status <> 'ready' then new.ready_at := now(); end if;
  if new.status = 'completed' and old.status <> 'completed' then new.completed_at := now(); end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists ro_orders_guard on public.ro_orders;
create trigger ro_orders_guard before update on public.ro_orders for each row execute function public.ro_orders_guard();
