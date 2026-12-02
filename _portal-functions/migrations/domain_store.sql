-- Domain store (domain.datasparktech.com) + admin Domains tab synced with Dynadot
alter table public.domains add column if not exists source text default 'manual';       -- manual | admin | store | sync
alter table public.domains add column if not exists nameservers text[];
alter table public.domains add column if not exists customer_name text;
alter table public.domains add column if not exists customer_email text;
alter table public.domains add column if not exists order_id uuid;
alter table public.domains add column if not exists synced_at timestamptz;
alter table public.domains add column if not exists registered_on date;
create unique index if not exists domains_domain_lower_uidx on public.domains (lower(domain));

create table if not exists public.domain_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  domain text not null,
  years int not null default 1 check (years between 1 and 10),
  price numeric not null,            -- per year, what the customer pays
  total numeric not null,
  cost numeric,                      -- what Dynadot charges us per year
  addons jsonb not null default '[]',-- e.g. [{"kind":"email","provider":"zoho","users":1}]
  name text not null,
  email text not null,
  phone text,
  address jsonb,                     -- {org,line1,city,state,zip,country}
  paypal_order_id text unique,
  paypal_capture_id text,
  status text not null default 'created' check (status in ('created','paid','registered','failed','refunded','cancelled')),
  error text,
  registered_at timestamptz,
  expires_on date,
  ip_hash text
);
alter table public.domain_orders enable row level security;
drop policy if exists "admin all domain_orders" on public.domain_orders;
create policy "admin all domain_orders" on public.domain_orders for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

alter table public.leads drop constraint if exists leads_source_check;
alter table public.leads add constraint leads_source_check check (source = any (array['preview_form','contact','audit','call','chat','referral','manual','prospecting','domain_store','email_addon']));
