-- ============ 1) Built-in visitor analytics (cookie-free) ============
create table if not exists public.site_visits_daily (
  site_id uuid not null references public.sites(id) on delete cascade, day date not null,
  views int not null default 0, visitors int not null default 0, primary key (site_id, day));
create table if not exists public.site_pages_daily (
  site_id uuid not null references public.sites(id) on delete cascade, day date not null,
  path text not null, views int not null default 0, primary key (site_id, day, path));
create table if not exists public.site_sources_daily (
  site_id uuid not null references public.sites(id) on delete cascade, day date not null,
  source text not null, visits int not null default 0, primary key (site_id, day, source));
-- one-way daily visitor hashes, deleted after 2 days (no cookies, no IPs stored)
create table if not exists public.visit_hashes (
  site_id uuid not null references public.sites(id) on delete cascade, day date not null,
  h text not null, views int not null default 1, primary key (site_id, day, h));

alter table public.site_visits_daily enable row level security;
alter table public.site_pages_daily enable row level security;
alter table public.site_sources_daily enable row level security;
alter table public.visit_hashes enable row level security;

do $$ declare t text; begin
  foreach t in array array['site_visits_daily','site_pages_daily','site_sources_daily'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format($p$create policy %1$s_read on public.%1$s for select to authenticated using ((select public.is_admin()) or site_id in (select s.id from public.sites s where s.client_id in (select public.my_client_ids())))$p$, t);
    execute format('revoke insert, update, delete on public.%s from anon, authenticated', t);
  end loop;
end $$;
revoke all on public.visit_hashes from anon, authenticated;

create or replace function public.track_visit(p_site uuid, p_path text, p_source text, p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'America/Chicago')::date; v_new boolean; v_views int;
begin
  insert into public.visit_hashes (site_id, day, h) values (p_site, d, p_hash)
  on conflict (site_id, day, h) do update set views = public.visit_hashes.views + 1
  returning (xmax = 0), views into v_new, v_views;
  if v_views > 300 then return; end if; -- ignore runaway reloads / abuse
  insert into public.site_visits_daily (site_id, day, views, visitors) values (p_site, d, 1, case when v_new then 1 else 0 end)
  on conflict (site_id, day) do update set views = public.site_visits_daily.views + 1, visitors = public.site_visits_daily.visitors + excluded.visitors;
  insert into public.site_pages_daily (site_id, day, path, views) values (p_site, d, left(coalesce(nullif(p_path, ''), '/'), 200), 1)
  on conflict (site_id, day, path) do update set views = public.site_pages_daily.views + 1;
  if v_new then
    insert into public.site_sources_daily (site_id, day, source, visits) values (p_site, d, left(coalesce(nullif(p_source, ''), 'Direct'), 120), 1)
    on conflict (site_id, day, source) do update set visits = public.site_sources_daily.visits + 1;
  end if;
end $$;
revoke all on function public.track_visit(uuid, text, text, text) from public, anon, authenticated;

-- ============ 2) Client emails (outbox + opt-out) ============
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  client_id uuid references public.clients(id) on delete cascade, to_email text not null, kind text not null,
  data jsonb not null default '{}', dedupe_key text unique,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','skipped')),
  attempts int not null default 0, last_error text, sent_at timestamptz, provider_id text);
create index if not exists email_outbox_status_idx on public.email_outbox (status, created_at);
alter table public.email_outbox enable row level security;
drop policy if exists email_outbox_admin on public.email_outbox;
create policy email_outbox_admin on public.email_outbox for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.email_outbox from anon;

create table if not exists public.email_optouts (email text primary key, created_at timestamptz not null default now());
alter table public.email_optouts enable row level security;
revoke all on public.email_optouts from anon, authenticated;

-- updates & monthly reports are optional; everything about money, the preview, suspension and domains always sends
create or replace function public.email_optional(k text) returns boolean language sql immutable set search_path = '' as $$
  select k in ('site_live', 'monthly_report') $$;

create or replace function public.queue_client_email(p_client uuid, p_kind text, p_data jsonb, p_key text)
returns int language plpgsql security definer set search_path = '' as $$
declare n int; v_biz text;
begin
  select business_name into v_biz from public.clients where id = p_client;
  if v_biz is null then return 0; end if;
  with r as (
    select lower(trim(c.email)) e from public.clients c where c.id = p_client and c.email is not null
    union select lower(trim(p.email)) from public.clients c join public.profiles p on p.id = c.owner_user where c.id = p_client
    union select lower(trim(m.email)) from public.client_members m where m.client_id = p_client and (m.role = 'billing' or public.email_optional(p_kind))
  )
  insert into public.email_outbox (client_id, to_email, kind, data, dedupe_key)
  select p_client, e, p_kind, coalesce(p_data, '{}'::jsonb) || jsonb_build_object('business', v_biz), p_key || ':' || e
  from r where e like '%_@_%.__%'
    and (not public.email_optional(p_kind) or e not in (select email from public.email_optouts))
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.queue_client_email(uuid, text, jsonb, text) from public, anon, authenticated;

create or replace function public.get_email_updates() returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.email_optouts where email = lower((select auth.email()))) $$;
create or replace function public.set_email_updates(p_on boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare e text := lower((select auth.email()));
begin
  if e is null then raise exception 'Not signed in'; end if;
  if p_on then delete from public.email_optouts where email = e; else insert into public.email_optouts (email) values (e) on conflict do nothing; end if;
  return p_on;
end $$;
revoke all on function public.get_email_updates() from public, anon;
revoke all on function public.set_email_updates(boolean) from public, anon;
grant execute on function public.get_email_updates() to authenticated;
grant execute on function public.set_email_updates(boolean) to authenticated;

-- worker claims a batch safely (no double sends)
create or replace function public.claim_emails(p_n int) returns setof public.email_outbox language sql security definer set search_path = '' as $$
  update public.email_outbox set status = 'sending', attempts = attempts + 1
  where id in (select id from public.email_outbox
               where status = 'queued' or (status = 'sending' and created_at < now() - interval '15 minutes' and attempts < 5)
               order by created_at limit p_n for update skip locked)
  returning * $$;
revoke all on function public.claim_emails(int) from public, anon, authenticated;

-- ============ 3) Autopay ============
alter table public.sites add column if not exists autopay boolean not null default false;
alter table public.sites add column if not exists autopay_since timestamptz;

create or replace function public.site_on_autopay(p_site uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select autopay and subscription_status = 'active' from public.sites where id = p_site), false) $$;
revoke all on function public.site_on_autopay(uuid) from public, anon;

-- ============ triggers that queue emails ============
create or replace function public.t_invoice_emails() returns trigger language plpgsql security definer set search_path = '' as $$
declare auto boolean := new.site_id is not null and new.source = 'recurring' and public.site_on_autopay(new.site_id);
begin
  if tg_op = 'INSERT' and new.status = 'due' then
    perform public.queue_client_email(new.client_id, case when auto then 'invoice_autopay' else 'invoice_new' end,
      jsonb_build_object('number', new.number, 'description', new.description, 'total', new.total, 'due_date', new.due_date, 'invoice_id', new.id), 'inv:' || new.id);
  elsif tg_op = 'UPDATE' and new.status = 'paid' and old.status is distinct from 'paid' then
    perform public.queue_client_email(new.client_id, 'receipt',
      jsonb_build_object('number', new.number, 'description', new.description, 'total', new.total, 'paid_at', coalesce(new.paid_at, now()), 'autopay', auto), 'paid:' || new.id);
  end if;
  return null;
end $$;
drop trigger if exists t_invoice_emails on public.invoices;
create trigger t_invoice_emails after insert or update of status on public.invoices for each row execute function public.t_invoice_emails();

create or replace function public.t_site_emails() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'preview' and new.preview_url is not null and new.preview_url is distinct from old.preview_url then
    perform public.queue_client_email(new.client_id, 'preview_ready', jsonb_build_object('site', new.name, 'url', new.preview_url), 'preview:' || new.id || ':' || md5(new.preview_url));
  end if;
  if new.status = 'live' and old.status is distinct from 'live' then
    if old.status = 'suspended' then
      perform public.queue_client_email(new.client_id, 'site_restored', jsonb_build_object('site', new.name, 'url', coalesce(new.live_url, new.domain)), 'restored:' || new.id || ':' || extract(epoch from now())::bigint);
    else
      perform public.queue_client_email(new.client_id, 'site_live', jsonb_build_object('site', new.name, 'url', coalesce(new.live_url, new.domain)), 'live:' || new.id);
    end if;
  end if;
  if new.status = 'suspended' and old.status is distinct from 'suspended' then
    perform public.queue_client_email(new.client_id, 'site_suspended', jsonb_build_object('site', new.name, 'reason', new.suspended_reason), 'susp:' || new.id || ':' || extract(epoch from now())::bigint);
  end if;
  return null;
end $$;
drop trigger if exists t_site_emails on public.sites;
create trigger t_site_emails after update of status, preview_url on public.sites for each row execute function public.t_site_emails();

-- ============ daily emails: reminders, overdue, domains, monthly report ============
create or replace function public.daily_emails() returns void language plpgsql security definer set search_path = '' as $$
declare r record; m_from date; m_to date; lbl text;
begin
  for r in select i.* from public.invoices i where i.status = 'due' and i.due_date in (current_date + 3, current_date - 1, current_date - 7) loop
    if r.source = 'recurring' and r.site_id is not null and public.site_on_autopay(r.site_id) then continue; end if;
    perform public.queue_client_email(r.client_id, case when r.due_date > current_date then 'invoice_reminder' else 'invoice_overdue' end,
      jsonb_build_object('number', r.number, 'description', r.description, 'total', r.total, 'due_date', r.due_date, 'days_late', greatest(current_date - r.due_date, 0)),
      'rem:' || r.id || ':' || r.due_date || ':' || current_date);
    update public.invoices set last_reminded_at = now(), reminder_count = coalesce(reminder_count, 0) + 1 where id = r.id;
  end loop;

  for r in select d.* from public.domains d where d.status in ('active', 'expiring') and d.expires_on in (current_date + 30, current_date + 7) loop
    perform public.queue_client_email(r.client_id, 'domain_renewal',
      jsonb_build_object('domain', r.domain, 'expires_on', r.expires_on, 'managed', r.purchased_by = 'dataspark' and r.auto_renew, 'price', r.renewal_price, 'days', r.expires_on - current_date),
      'dom:' || r.id || ':' || r.expires_on || ':' || (r.expires_on - current_date));
  end loop;

  if extract(day from current_date) = 1 then
    m_from := (date_trunc('month', current_date) - interval '1 month')::date; m_to := (date_trunc('month', current_date) - interval '1 day')::date;
    lbl := to_char(m_from, 'FMMonth YYYY');
    for r in select c.id,
        (select coalesce(sum(v.visitors), 0) from public.site_visits_daily v join public.sites s on s.id = v.site_id where s.client_id = c.id and v.day between m_from and m_to) visitors,
        (select coalesce(sum(v.views), 0) from public.site_visits_daily v join public.sites s on s.id = v.site_id where s.client_id = c.id and v.day between m_from and m_to) views,
        (select count(*) from public.client_leads l where l.client_id = c.id and l.status <> 'spam' and l.created_at::date between m_from and m_to) leads,
        (select round(100.0 * sum(u.ok) / nullif(sum(u.checks), 0), 1) from public.uptime_daily u join public.sites s on s.id = u.site_id where s.client_id = c.id and u.day between m_from and m_to) uptime
      from public.clients c where exists (select 1 from public.sites s where s.client_id = c.id and s.status = 'live') loop
      perform public.queue_client_email(r.id, 'monthly_report',
        jsonb_build_object('month', lbl, 'visitors', r.visitors, 'views', r.views, 'leads', r.leads, 'uptime', r.uptime), 'report:' || r.id || ':' || m_from);
    end loop;
  end if;
end $$;
revoke all on function public.daily_emails() from public, anon, authenticated;

-- ============ hook into the daily job ============
create or replace function public.daily_billing()
 returns void language plpgsql security definer set search_path to '' as $function$
declare r record; v_new uuid;
begin
  -- 1) recurring invoices
  for r in select * from public.invoices where recurring <> 'none' and next_issue_date is not null and next_issue_date <= current_date and status <> 'void' loop
    insert into public.invoices (client_id, site_id, description, amount, tax, due_date, status, recurring_parent, source)
    values (r.client_id, r.site_id, r.description, r.amount, r.tax, current_date + 7, 'due', r.id, 'recurring') returning id into v_new;
    update public.invoices set next_issue_date = next_issue_date + case when r.recurring = 'monthly' then interval '1 month' else interval '1 year' end where id = r.id;
    insert into public.activity (client_id, site_id, action, detail) values (r.client_id, r.site_id, 'recurring_invoice_created', jsonb_build_object('amount', r.amount + r.tax));
  end loop;
  -- 2) domain renewals we resell: invoice 30 days before expiry
  for r in select * from public.domains where purchased_by = 'dataspark' and renewal_price is not null and auto_renew and status in ('active','expiring')
           and expires_on is not null and expires_on <= current_date + 30 and (last_invoiced_expiry is distinct from expires_on) loop
    insert into public.invoices (client_id, site_id, description, amount, tax, due_date, status, source)
    values (r.client_id, r.site_id, 'Domain renewal: ' || r.domain || ' (1 year)', r.renewal_price, 0, greatest(current_date + 7, r.expires_on - 7), 'due', 'domain_renewal');
    update public.domains set last_invoiced_expiry = r.expires_on, status = 'expiring' where id = r.id;
    insert into public.activity (client_id, site_id, action, detail) values (r.client_id, r.site_id, 'domain_renewal_invoiced', jsonb_build_object('domain', r.domain));
  end loop;
  -- 3) expire old quotes
  update public.quotes set status = 'expired' where status = 'sent' and valid_until is not null and valid_until < current_date;
  -- 4) clean logs
  delete from public.intake_log where created_at < now() - interval '7 days';
  delete from public.visit_hashes where day < current_date - 1;
  delete from public.email_outbox where created_at < now() - interval '180 days';
  -- 5) client emails: reminders, overdue notices, domain renewals, monthly report
  perform public.daily_emails();
end $function$;

-- send queued emails every 5 minutes
select cron.unschedule(jobid) from cron.job where jobname = 'send-emails-every-5-min';
select cron.schedule('send-emails-every-5-min', '*/5 * * * *',
  $c$ select net.http_post(url := 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/send-emails', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $c$);
