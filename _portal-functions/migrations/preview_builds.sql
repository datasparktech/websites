-- Preview Studio versions (one row per chat message or restore)
create table public.preview_builds (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  version int not null default 0,
  prompt text not null,
  summary text,
  missing jsonb default '[]'::jsonb,
  config jsonb,
  sources jsonb default '[]'::jsonb,
  commit_sha text,
  status text not null default 'working' check (status in ('working','done','failed')),
  error text,
  tokens jsonb,
  restored_from uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index preview_builds_site on public.preview_builds(site_id, created_at desc);
alter table public.preview_builds enable row level security;
create policy preview_builds_admin_read on public.preview_builds for select
  using ((select is_admin()) and (auth.jwt() ->> 'aal') = 'aal2');
