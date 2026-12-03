-- New-domain scan (edge function domain-scan). Applied 2026-12-03.
create table public.domain_candidates (
  id bigint generated always as identity primary key,
  domain text not null unique,
  list_date date not null,
  score int not null default 0,
  trade text,
  status text not null default 'new' check (status in ('new','no_site','parked','no_email','lead','skipped','drafted')),
  email text, email_source text, title text, description text, phone text, city text,
  dfw boolean not null default false,
  lead_id uuid, draft_id text, note text,
  created_at timestamptz not null default now(),
  checked_at timestamptz
);
create index domain_candidates_status on public.domain_candidates(status, list_date desc);
alter table public.domain_candidates enable row level security;
create policy domain_candidates_admin on public.domain_candidates for select using ((select is_admin()) and (auth.jwt() ->> 'aal') = 'aal2');
-- Timers (pg_cron):
-- select cron.schedule('domain-scan-daily', '5 12 * * *', $$select net.http_post(url := '<SUPABASE_URL>/functions/v1/domain-scan', headers := public.cron_headers(), body := '{"action":"run","limit":200}'::jsonb, timeout_milliseconds := 20000)$$);
-- select cron.schedule('domain-scan-checks', '* * * * *', $$select net.http_post(url := '<SUPABASE_URL>/functions/v1/domain-scan', headers := public.cron_headers(), body := '{"action":"check"}'::jsonb, timeout_milliseconds := 20000) where exists (select 1 from public.domain_candidates where status = 'new')$$);
