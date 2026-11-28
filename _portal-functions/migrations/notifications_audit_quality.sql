-- ============ notifications (bell) ============
create table if not exists public.notifications (
  id bigint generated always as identity primary key, created_at timestamptz not null default now(),
  audience text not null check (audience in ('admin', 'client')), client_id uuid references public.clients(id) on delete cascade,
  kind text not null, title text not null, body text, link text, billing boolean not null default false);
create index if not exists notifications_aud_idx on public.notifications (audience, client_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated using (
  ((select public.is_admin()) and audience = 'admin')
  or (audience = 'client' and client_id in (select public.my_client_ids())
      and (not billing or client_id in (select public.my_owned_client_ids()) or exists (select 1 from public.client_members m where m.client_id = notifications.client_id and m.user_id = (select auth.uid()) and m.role = 'billing'))));
revoke all on public.notifications from anon;
revoke insert, update, delete, truncate, trigger, references on public.notifications from authenticated;

alter table public.profiles add column if not exists notif_seen_at timestamptz not null default now();
create or replace function public.mark_notifications_seen() returns timestamptz language sql security definer set search_path = '' as $$
  update public.profiles set notif_seen_at = now() where id = (select auth.uid()) returning notif_seen_at $$;
revoke all on function public.mark_notifications_seen() from public, anon;
grant execute on function public.mark_notifications_seen() to authenticated;

create or replace function public.notify(p_aud text, p_client uuid, p_kind text, p_title text, p_body text, p_link text, p_billing boolean default false)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (audience, client_id, kind, title, body, link, billing) values (p_aud, p_client, p_kind, left(p_title, 160), left(p_body, 400), p_link, p_billing) $$;
revoke all on function public.notify(text, uuid, text, text, text, text, boolean) from public, anon, authenticated;

create or replace function public.biz(p uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select business_name from public.clients where id = p), 'A client') $$;
revoke all on function public.biz(uuid) from public, anon, authenticated;

create or replace function public.t_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_client uuid;
begin
  case tg_table_name
  when 'leads' then
    if tg_op = 'INSERT' then perform public.notify('admin', null, 'lead', 'New lead: ' || coalesce(nullif(new.business, ''), new.name, 'someone'), coalesce(new.source, '') || coalesce(' · ' || new.city, ''), '#leads'); end if;
  when 'requests' then
    if tg_op = 'INSERT' then perform public.notify('admin', new.client_id, 'request', public.biz(new.client_id) || ' opened a request', new.subject, '#requests'); end if;
  when 'request_messages' then
    select client_id, subject into r from public.requests where id = new.request_id;
    if new.from_admin then perform public.notify('client', r.client_id, 'reply', 'New reply from DataSpark', r.subject, '#requests');
    else perform public.notify('admin', r.client_id, 'reply', public.biz(r.client_id) || ' replied', r.subject, '#requests'); end if;
  when 'approvals' then
    perform public.notify('admin', new.client_id, 'approval', public.biz(new.client_id) || ' approved & signed', new.price_text, '#client/' || new.client_id || '/overview');
  when 'payments' then
    if tg_op = 'INSERT' and new.event_type in ('PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED', 'MANUAL.PAYMENT') and coalesce(new.amount, 0) > 0 then
      perform public.notify('admin', new.client_id, 'payment', 'Payment received: $' || to_char(new.amount, 'FM999,990.00'), case when new.client_id is null then 'Unmatched payment - check Payments' else public.biz(new.client_id) end, '#payments');
      if new.client_id is not null then perform public.notify('client', new.client_id, 'payment', 'Payment received - thank you', '$' || to_char(new.amount, 'FM999,990.00'), '#billing', true); end if;
    end if;
  when 'invoices' then
    if tg_op = 'INSERT' and new.status = 'due' then perform public.notify('client', new.client_id, 'invoice', 'New invoice ' || coalesce(new.number, ''), coalesce(new.description, '') || ' · $' || to_char(new.total, 'FM999,990.00'), '#billing', true); end if;
  when 'quotes' then
    if tg_op = 'UPDATE' and new.status is distinct from old.status then
      if new.status = 'sent' then perform public.notify('client', new.client_id, 'quote', 'New quote: ' || coalesce(new.title, new.number), '$' || to_char(new.total, 'FM999,990.00'), '#quotes', true);
      elsif new.status in ('accepted', 'declined') then perform public.notify('admin', new.client_id, 'quote', public.biz(new.client_id) || ' ' || new.status || ' quote ' || coalesce(new.number, ''), new.title, '#quotes'); end if;
    elsif tg_op = 'INSERT' and new.status = 'sent' then perform public.notify('client', new.client_id, 'quote', 'New quote: ' || coalesce(new.title, new.number), '$' || to_char(new.total, 'FM999,990.00'), '#quotes', true);
    end if;
  when 'content_drafts' then
    select client_id into v_client from public.sites where id = new.site_id;
    if new.status = 'submitted' and (tg_op = 'INSERT' or old.status is distinct from 'submitted') then perform public.notify('admin', v_client, 'edit', public.biz(v_client) || ' submitted content edits', null, '#edits');
    elsif new.status = 'published' and tg_op = 'UPDATE' and old.status is distinct from 'published' then perform public.notify('client', v_client, 'edit', 'Your website changes are live', null, '#edit');
    elsif new.status = 'rejected' and tg_op = 'UPDATE' and old.status is distinct from 'rejected' then perform public.notify('client', v_client, 'edit', 'Your edit needs a change', new.admin_note, '#edit'); end if;
  when 'documents' then
    if tg_op = 'INSERT' and new.uploaded_by_client then perform public.notify('admin', new.client_id, 'file', public.biz(new.client_id) || ' uploaded a file', new.name, '#client/' || new.client_id || '/notes');
    elsif (tg_op = 'INSERT' and new.shared_with_client) or (tg_op = 'UPDATE' and new.shared_with_client and not coalesce(old.shared_with_client, false)) then perform public.notify('client', new.client_id, 'file', 'New document shared with you', new.name, '#files'); end if;
  when 'client_leads' then
    if tg_op = 'INSERT' then perform public.notify('client', new.client_id, 'lead', 'New lead from your website: ' || coalesce(new.name, 'someone'), coalesce(new.service, left(new.message, 80)), '#leads'); end if;
  when 'sites' then
    if new.status = 'preview' and new.preview_url is not null and new.preview_url is distinct from old.preview_url then perform public.notify('client', new.client_id, 'preview', 'Your website preview is ready', 'Review and approve it', '#overview'); end if;
    if new.status is distinct from old.status then
      if new.status = 'live' then perform public.notify('client', new.client_id, 'live', case when old.status = 'suspended' then 'Your website is back online' else 'Your website is live!' end, new.name, '#overview'); end if;
      if new.status = 'suspended' then perform public.notify('client', new.client_id, 'suspended', 'Your website is paused', 'Open Billing to restore it', '#billing', true);
        perform public.notify('admin', new.client_id, 'suspended', public.biz(new.client_id) || ' site suspended', coalesce(new.suspended_reason, ''), '#client/' || new.client_id || '/sites'); end if;
    end if;
    if new.last_check_ok is false and old.last_check_ok is distinct from false and new.status = 'live' then perform public.notify('admin', new.client_id, 'down', public.biz(new.client_id) || ' website is DOWN', coalesce(new.live_url, new.name) || ' · HTTP ' || coalesce(new.last_check_code::text, '?'), '#client/' || new.client_id || '/sites'); end if;
    if new.subscription_status = 'payment_failed' and old.subscription_status is distinct from 'payment_failed' then perform public.notify('admin', new.client_id, 'autopay', public.biz(new.client_id) || ' autopay payment failed', null, '#client/' || new.client_id || '/billing'); end if;
  else null;
  end case;
  return null;
end $$;
revoke all on function public.t_notify() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['leads','requests','request_messages','approvals','payments','invoices','quotes','content_drafts','documents','client_leads','sites'] loop
    execute format('drop trigger if exists t_notify on public.%I', t);
    execute format('create trigger t_notify after insert or update on public.%I for each row execute function public.t_notify()', t);
  end loop;
end $$;

-- ============ audit log ============
create table if not exists public.audit_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  actor uuid, actor_email text, actor_role text, tbl text not null, row_id text, action text not null, changes jsonb);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
drop policy if exists audit_admin_read on public.audit_log;
create policy audit_admin_read on public.audit_log for select to authenticated using ((select public.is_admin()));
revoke all on public.audit_log from anon;
revoke insert, update, delete, truncate, trigger, references on public.audit_log from authenticated;

create or replace function public.t_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  skip text[] := array['updated_at','content','raw','last_check_at','last_check_ok','last_check_code','last_check_ms','checks_total','checks_ok','secret_id','notif_seen_at']; d jsonb := '{}'; k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if not (k = any(skip)) and (o -> k) is distinct from (n -> k) then d := d || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k)); end if;
    end loop;
    if d = '{}'::jsonb then return null; end if;
  elsif tg_op = 'INSERT' then d := n - skip; else d := o - skip; end if;
  insert into public.audit_log (actor, actor_email, actor_role, tbl, row_id, action, changes)
  values ((select auth.uid()), (select auth.email()), case when (select auth.uid()) is null then 'system' when public.is_admin() then 'admin' else 'client' end,
          tg_table_name, coalesce(n ->> 'id', o ->> 'id'), lower(tg_op), d);
  return null;
end $$;
revoke all on function public.t_audit() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['clients','sites','invoices','payments','quotes','credentials','domains','expenses','expense_payments','client_members','profiles','time_entries','integrations','documents'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists t_audit on public.%I', t);
      execute format('create trigger t_audit after insert or update or delete on public.%I for each row execute function public.t_audit()', t);
    end if;
  end loop;
end $$;

-- ============ site quality (speed / SEO scores, checked daily) ============
create table if not exists public.site_quality (
  id bigint generated always as identity primary key, checked_at timestamptz not null default now(),
  kind text not null check (kind in ('ours', 'demo', 'client')), label text not null, url text not null,
  site_id uuid references public.sites(id) on delete cascade,
  performance int, seo int, accessibility int, best_practices int, lcp_ms int, cls numeric, tbt_ms int, tips jsonb not null default '[]');
create index if not exists site_quality_url_idx on public.site_quality (url, checked_at desc);
alter table public.site_quality enable row level security;
drop policy if exists site_quality_read on public.site_quality;
create policy site_quality_read on public.site_quality for select to authenticated using ((select public.is_admin()) or site_id in (select s.id from public.sites s where s.client_id in (select public.my_client_ids())));
revoke all on public.site_quality from anon;
revoke insert, update, delete, truncate, trigger, references on public.site_quality from authenticated;

-- public proof numbers for the homepage: quality always; business counts only once they're meaningful (>= 5)
create or replace function public.public_stats() returns jsonb language sql stable security definer set search_path = '' as $$
  with ours as (select * from public.site_quality where kind = 'ours' order by checked_at desc limit 1),
  demo as (select distinct on (url) * from public.site_quality where kind = 'demo' and checked_at > now() - interval '14 days' order by url, checked_at desc),
  live as (select count(*) n from public.sites where status = 'live'),
  up as (select sum(ok)::numeric s_ok, sum(checks) s_checks, avg(avg_ms) ms from public.uptime_daily where day > current_date - 30),
  leads as (select count(*) n from public.client_leads where status <> 'spam')
  select jsonb_build_object(
    'ours', (select jsonb_build_object('performance', performance, 'seo', seo, 'accessibility', accessibility, 'best_practices', best_practices, 'lcp_ms', lcp_ms, 'checked_at', checked_at) from ours),
    'demo_performance', (select round(avg(performance)) from demo), 'demo_count', (select count(*) from demo),
    'uptime', (select case when s_checks >= 100 then round(100 * s_ok / s_checks, 2) end from up),
    'response_ms', (select case when s_checks >= 100 then round(ms) end from up),
    'sites_live', (select case when n >= 5 then n end from live),
    'leads_delivered', (select case when n >= 5 then n end from leads))
$$;
revoke all on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated;

-- ============ onboarding checklist + staging previews ============
alter table public.clients add column if not exists onboarding jsonb not null default '{}';
alter table public.sites add column if not exists staging_url text;
alter table public.sites add column if not exists pages_project text;

create or replace function public.set_onboarding(p_key text, p_value boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c uuid; o jsonb;
begin
  if p_key not in ('no_logo', 'no_photos', 'details_ok', 'services_ok', 'gbp_none', 'domain_later') then raise exception 'Unknown step'; end if;
  select id into c from public.clients where id in (select public.my_owned_client_ids()) limit 1;
  if c is null then select m.client_id into c from public.client_members m where m.user_id = (select auth.uid()) and m.role = 'billing' limit 1; end if;
  if c is null then raise exception 'Only the account owner can update this'; end if;
  update public.clients set onboarding = case when p_value then onboarding || jsonb_build_object(p_key, true) else onboarding - p_key end where id = c returning onboarding into o;
  return o;
end $$;
revoke all on function public.set_onboarding(text, boolean) from public, anon;
grant execute on function public.set_onboarding(text, boolean) to authenticated;

-- daily quality check (2:23 AM Central) + more often for a fresh first score
select cron.unschedule(jobid) from cron.job where jobname = 'quality-check-daily';
select cron.schedule('quality-check-daily', '23 8 * * *',
  $c$ select net.http_post(url := 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/quality-check', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 300000) $c$);
