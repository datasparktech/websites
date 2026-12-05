-- 14-day preview clean-up.
-- A preview that gets no response within 14 days of being sent (or of being built, if it was never sent)
-- has its GitHub repo deleted (GitHub keeps it restorable for 90 days) and its Cloudflare Pages project removed.
-- The last site.config.json is saved in preview_archive first, so the preview can be rebuilt.

alter table public.sites add column if not exists preview_keep_until timestamptz;
alter table public.sites add column if not exists preview_warned_at timestamptz;
alter table public.sites add column if not exists preview_removed_at timestamptz;

create table if not exists public.preview_archive (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites(id) on delete set null,
  client_id uuid,
  business text,
  repo text,
  pages_project text,
  staging_url text,
  config jsonb,
  github_result text,
  cloudflare_result text,
  removed_at timestamptz default now()
);
alter table public.preview_archive enable row level security;

-- One row per preview site with a repo: when its 14-day clock started and the latest sign of a response.
create or replace function public.preview_cleanup_candidates()
returns table (site_id uuid, client_id uuid, business text, email text, repo text, pages_project text, staging_url text,
               clock_start timestamptz, sent boolean, last_response timestamptz, response_kind text, keep_until timestamptz, warned_at timestamptz)
language sql stable security definer set search_path to ''
as $$
  with s as (
    select s.*, c.business_name, c.email cemail, c.status cstatus, c.agreement_signed_on,
           coalesce(s.preview_intro_sent_at, s.created_at) clock
    from public.sites s join public.clients c on c.id = s.client_id
    where s.status = 'preview' and s.repo is not null and s.preview_removed_at is null
  ), r as (
    select s.id, x.at, x.kind from s cross join lateral (
      select max((l.details->>'last_reply_at')::timestamptz) at, 'replied to an email' kind from public.leads l where l.client_id = s.client_id
      union all select max(l.updated_at), 'lead marked ' || max(l.stage) from public.leads l where l.client_id = s.client_id and l.stage in ('approved','won')
      union all select max(u.last_sign_in_at), 'signed in to the portal' from auth.users u where lower(u.email) = lower(s.cemail)
      union all select max(a.signed_at), 'signed the agreement' from public.approvals a where a.client_id = s.client_id
      union all select max(p.created_at), 'made a payment' from public.payments p where p.client_id = s.client_id
      union all select max(rq.created_at), 'sent a request' from public.requests rq where rq.client_id = s.client_id
      union all select max(m.created_at), 'replied in a request' from public.request_messages m join public.requests rq on rq.id = m.request_id where rq.client_id = s.client_id and not m.from_admin
      union all select max(t.created_at), 'opened a support ticket' from public.support_tickets t where t.client_id = s.client_id or lower(t.email) = lower(s.cemail)
    ) x where x.at is not null and x.at >= s.clock
  ), best as (
    select distinct on (id) id, at, kind from r order by id, at desc
  )
  select s.id, s.client_id, s.business_name, s.cemail, s.repo, s.pages_project, s.staging_url,
         s.clock, s.preview_intro_sent_at is not null, b.at,
         case when s.cstatus <> 'lead' then 'client is ' || s.cstatus
              when s.agreement_signed_on is not null then 'signed the agreement'
              when s.paid_in_full or s.stripe_subscription_id is not null then 'paid'
              when exists (select 1 from public.leads l where l.client_id = s.client_id and l.details->>'replied' = 'true') then coalesce(b.kind, 'replied to an email')
              else b.kind end,
         -- an open special offer (e.g. the $49.99 launch offer, 30 days) keeps the preview until the offer ends
         greatest(s.preview_keep_until, (select (max(o.valid_until) + 1)::timestamptz from public.offers o where o.client_id = s.client_id and o.status = 'sent' and o.valid_until >= current_date)), s.preview_warned_at
  from s left join best b on b.id = s.id;
$$;
revoke all on function public.preview_cleanup_candidates() from public, anon, authenticated;

-- Daily at 13:41 UTC (7:41 AM Dallas).
select cron.unschedule('preview-cleanup-daily') where exists (select 1 from cron.job where jobname = 'preview-cleanup-daily');
select cron.schedule('preview-cleanup-daily', '41 13 * * *',
  $c$ select net.http_post(url := 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/preview-cleanup', headers := public.cron_headers(), body := '{"action":"run"}'::jsonb, timeout_milliseconds := 120000) $c$);
