-- Online store add-on: one store per client site. Products with variants and stock, discount codes, orders, returns,
-- shopper accounts (email code sign-in handled by the `store` edge function). Owners and admins manage through RLS;
-- shoppers only go through the edge function.
create table if not exists public.st_stores (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  public_key text not null unique default encode(gen_random_bytes(12), 'hex'),
  name text not null,
  active boolean not null default true,
  accepting boolean not null default true,
  stripe_account text,
  charges_enabled boolean not null default false,
  settings jsonb not null default '{}'::jsonb,   -- shipping, pickup, local delivery, tax, returns, low stock, emails
  next_number int not null default 1001,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists st_stores_client on public.st_stores(client_id);

create table if not exists public.st_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null, description text, sort int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists st_categories_store on public.st_categories(store_id);

create table if not exists public.st_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  category_id uuid references public.st_categories(id) on delete set null,
  name text not null, slug text not null, description text,
  images jsonb not null default '[]'::jsonb,          -- ["https://..."]
  price_cents int not null default 0 check (price_cents >= 0),
  compare_at_cents int check (compare_at_cents is null or compare_at_cents >= 0),
  kind text not null default 'physical' check (kind in ('physical','digital')),
  digital_path text,                                  -- private file in the store-files bucket
  option_names jsonb not null default '[]'::jsonb,    -- ["Size","Color"]
  track_stock boolean not null default true,
  active boolean not null default true, featured boolean not null default false, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (store_id, slug)
);
create index if not exists st_products_store on public.st_products(store_id);

create table if not exists public.st_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.st_products(id) on delete cascade,
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null default 'Default',              -- "M / Blue"
  options jsonb not null default '{}'::jsonb,         -- {"Size":"M","Color":"Blue"}
  sku text, price_cents int check (price_cents is null or price_cents >= 0),
  stock int not null default 0, low_stock int,        -- low_stock null = store default
  active boolean not null default true, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists st_variants_product on public.st_variants(product_id);
create index if not exists st_variants_store on public.st_variants(store_id);

create table if not exists public.st_promos (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  code text not null, kind text not null default 'percent' check (kind in ('percent','amount','free_shipping')),
  value numeric(10,2) not null default 0 check (value >= 0), min_cents int not null default 0,
  starts_at timestamptz, ends_at timestamptz, max_uses int, uses int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, code)
);

create table if not exists public.st_customers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  email text not null, name text, phone text, address jsonb,
  login_code text, login_code_expires timestamptz, login_tries int not null default 0,
  created_at timestamptz not null default now(), last_login_at timestamptz,
  unique (store_id, email)
);

create table if not exists public.st_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  customer_id uuid references public.st_customers(id) on delete set null,
  number int not null,
  token text not null default encode(gen_random_bytes(12), 'hex'),
  fulfillment text not null check (fulfillment in ('ship','pickup','delivery','digital')),
  status text not null default 'pending_payment' check (status in ('pending_payment','paid','processing','shipped','ready_for_pickup','out_for_delivery','completed','cancelled','refunded','expired')),
  customer jsonb not null default '{}'::jsonb,        -- {name, email, phone}
  address jsonb, notes text,
  items jsonb not null default '[]'::jsonb,           -- [{product_id, variant_id, name, variant, sku, qty, unit_cents, line_cents, digital, image}]
  subtotal_cents int not null default 0, discount_cents int not null default 0, shipping_cents int not null default 0,
  tax_cents int not null default 0, total_cents int not null default 0, promo_code text,
  carrier text, tracking_number text, tracking_url text,
  stripe_session text, payment_intent text, refunded_cents int not null default 0, stock_applied boolean not null default false,
  paid_at timestamptz, shipped_at timestamptz, completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists st_orders_store_created on public.st_orders(store_id, created_at desc);
create index if not exists st_orders_status on public.st_orders(store_id, status);
create index if not exists st_orders_customer on public.st_orders(customer_id);

create table if not exists public.st_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.st_orders(id) on delete cascade,
  store_id uuid not null references public.st_stores(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,           -- [{line, qty}] (line = index in order.items)
  reason text not null, details text,
  status text not null default 'requested' check (status in ('requested','approved','rejected','refunded')),
  refund_cents int not null default 0, restocked boolean not null default false, owner_note text,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create index if not exists st_returns_store on public.st_returns(store_id, created_at desc);

-- next order number (atomic)
create or replace function public.st_next_number(p_store uuid) returns int language sql security definer set search_path = '' as $$
  update public.st_stores set next_number = next_number + 1 where id = p_store returning next_number - 1;
$$;
revoke all on function public.st_next_number(uuid) from public, anon, authenticated;

-- move stock for a list of {variant_id, qty} (negative qty = take out, positive = put back). Returns variants now at or under their low-stock level.
create or replace function public.st_move_stock(p_store uuid, p_lines jsonb) returns table(variant_id uuid, product text, title text, stock int, low int)
language plpgsql security definer set search_path = '' as $$
declare l jsonb; d int;
begin
  d := coalesce((select (settings->>'low_stock')::int from public.st_stores where id = p_store), 3);
  for l in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    update public.st_variants v set stock = v.stock + (l->>'qty')::int, updated_at = now()
      from public.st_products p where v.id = (l->>'variant_id')::uuid and v.store_id = p_store and p.id = v.product_id and p.track_stock;
  end loop;
  return query select v.id, p.name, v.title, v.stock, coalesce(v.low_stock, d) from public.st_variants v join public.st_products p on p.id = v.product_id
    where v.store_id = p_store and p.track_stock and v.id in (select (x->>'variant_id')::uuid from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x) and v.stock <= coalesce(v.low_stock, d);
end $$;
revoke all on function public.st_move_stock(uuid, jsonb) from public, anon, authenticated;

alter table public.st_stores enable row level security;
alter table public.st_categories enable row level security;
alter table public.st_products enable row level security;
alter table public.st_variants enable row level security;
alter table public.st_promos enable row level security;
alter table public.st_customers enable row level security;
alter table public.st_orders enable row level security;
alter table public.st_returns enable row level security;

do $$ declare t text; begin
  foreach t in array array['st_categories','st_products','st_variants','st_promos'] loop
    execute format('drop policy if exists %1$s_manage on public.%1$s', t);
    execute format('create policy %1$s_manage on public.%1$s for all to authenticated using (public.is_admin() or client_id in (select public.my_client_ids())) with check (public.is_admin() or client_id in (select public.my_client_ids()))', t);
  end loop;
  foreach t in array array['st_stores','st_customers','st_orders','st_returns'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_admin() or client_id in (select public.my_client_ids()))', t);
  end loop;
end $$;
-- owners edit their store settings and order notes; Stripe, money, stock moves and returns go through the edge function
drop policy if exists st_stores_update on public.st_stores;
create policy st_stores_update on public.st_stores for update to authenticated using (public.is_admin() or client_id in (select public.my_client_ids())) with check (public.is_admin() or client_id in (select public.my_client_ids()));
drop policy if exists st_stores_admin on public.st_stores;
create policy st_stores_admin on public.st_stores for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.st_stores_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() and coalesce(auth.role(), '') = 'authenticated' then
    new.stripe_account := old.stripe_account; new.charges_enabled := old.charges_enabled; new.next_number := old.next_number;
    new.active := old.active; new.client_id := old.client_id; new.public_key := old.public_key; new.site_id := old.site_id;
  end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists st_stores_guard on public.st_stores;
create trigger st_stores_guard before update on public.st_stores for each row execute function public.st_stores_guard();

-- keep ownership columns consistent: a product/variant/category/promo must belong to the store's client
create or replace function public.st_child_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  select client_id into c from public.st_stores where id = new.store_id;
  if c is null or c <> new.client_id then raise exception 'Store and client do not match'; end if;
  if tg_table_name = 'st_products' and (to_jsonb(new)->>'category_id') is not null and not exists (select 1 from public.st_categories where id = (to_jsonb(new)->>'category_id')::uuid and store_id = new.store_id) then raise exception 'Collection is in another store'; end if;
  if tg_table_name = 'st_variants' and not exists (select 1 from public.st_products where id = (to_jsonb(new)->>'product_id')::uuid and store_id = new.store_id) then raise exception 'Product is in another store'; end if;
  new.updated_at := now(); return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['st_products','st_variants'] loop
    execute format('drop trigger if exists %1$s_guard on public.%1$s', t);
    execute format('create trigger %1$s_guard before insert or update on public.%1$s for each row execute function public.st_child_guard()', t);
  end loop;
end $$;
create or replace function public.st_child_guard2() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  select client_id into c from public.st_stores where id = new.store_id;
  if c is null or c <> new.client_id then raise exception 'Store and client do not match'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['st_categories','st_promos'] loop
    execute format('drop trigger if exists %1$s_guard on public.%1$s', t);
    execute format('create trigger %1$s_guard before insert or update on public.%1$s for each row execute function public.st_child_guard2()', t);
  end loop;
end $$;

-- files for digital products (private; owners upload under <store id>/..., shoppers get short signed links from the edge function)
insert into storage.buckets (id, name, public, file_size_limit) values ('store-files', 'store-files', false, 104857600) on conflict (id) do nothing;
drop policy if exists store_files_owner_write on storage.objects;
create policy store_files_owner_write on storage.objects for insert to authenticated with check (bucket_id = 'store-files' and (public.is_admin() or ((storage.foldername(name))[1])::uuid in (select id from public.st_stores where client_id in (select public.my_client_ids()))));
drop policy if exists store_files_owner_read on storage.objects;
create policy store_files_owner_read on storage.objects for select to authenticated using (bucket_id = 'store-files' and (public.is_admin() or ((storage.foldername(name))[1])::uuid in (select id from public.st_stores where client_id in (select public.my_client_ids()))));

-- same ownership check for the restaurant ordering tables (an owner must not add rows to another client's store)
create or replace function public.ro_child_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  select client_id into c from public.ro_stores where id = new.store_id;
  if c is null or c <> new.client_id then raise exception 'Store and client do not match'; end if;
  if tg_table_name = 'ro_items' and (to_jsonb(new)->>'category_id') is not null and not exists (select 1 from public.ro_categories where id = (to_jsonb(new)->>'category_id')::uuid and store_id = new.store_id) then raise exception 'Section is in another store'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['ro_categories','ro_items','ro_promos'] loop
    execute format('drop trigger if exists %1$s_owner_guard on public.%1$s', t);
    execute format('create trigger %1$s_owner_guard before insert or update on public.%1$s for each row execute function public.ro_child_guard()', t);
  end loop;
end $$;

-- order page link for emails
alter table public.st_orders add column if not exists page_url text;
alter table public.st_orders add column if not exists low_alerted boolean not null default false;

-- trigger functions are not callable over the API
revoke all on function public.ro_child_guard(), public.ro_orders_guard(), public.ro_stores_guard(), public.st_child_guard(), public.st_child_guard2(), public.st_stores_guard() from public, anon, authenticated;
