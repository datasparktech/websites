-- AI sales assistant: email sequences for prospects, settings, and an activity log.
-- Prospects themselves live in public.leads (source = 'prospecting').

create table if not exists public.agent_settings (
  id int primary key default 1 check (id = 1),
  sender_name text not null default 'The DataSpark team',
  postal_address text,                       -- required by CAN-SPAM; sending stays locked while empty
  offer text not null default 'Free website for our first 3 clients (they only pay for their domain, and hosting if needed). After that, a $99 intro price.',
  daily_limit int not null default 20 check (daily_limit between 1 and 100),
  followup_days int[] not null default '{4,10}',
  paused boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.agent_settings (id) values (1) on conflict do nothing;

create table if not exists public.outreach (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  step int not null check (step between 1 and 3),
  to_email text,
  subject text not null,
  body text not null,
  status text not null default 'draft' check (status in ('draft','approved','sending','sent','skipped','failed','cancelled')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  provider_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, step)
);
create index if not exists outreach_due on public.outreach (status, scheduled_for);

create table if not exists public.agent_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete set null,
  action text not null,
  detail jsonb
);

alter table public.agent_settings enable row level security;
alter table public.outreach enable row level security;
alter table public.agent_log enable row level security;

-- Admins (with two-step verification) can read everything; all writes go through the sales-agent function.
do $$ begin
  create policy agent_settings_admin_read on public.agent_settings for select to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') and (auth.jwt()->>'aal') = 'aal2');
  create policy outreach_admin_read on public.outreach for select to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') and (auth.jwt()->>'aal') = 'aal2');
  create policy agent_log_admin_read on public.agent_log for select to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') and (auth.jwt()->>'aal') = 'aal2');
exception when duplicate_object then null; end $$;

-- Claim due, approved emails atomically so nothing is sent twice.
create or replace function public.claim_outreach(p_n int)
returns setof public.outreach language sql security definer set search_path = public as $$
  update public.outreach o set status = 'sending', updated_at = now()
  where o.id in (
    select id from public.outreach
    where status = 'approved' and scheduled_for <= now()
    order by scheduled_for limit p_n for update skip locked)
  returning o.*;
$$;
revoke all on function public.claim_outreach(int) from public, anon, authenticated;
