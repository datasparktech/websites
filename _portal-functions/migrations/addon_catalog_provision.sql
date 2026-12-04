-- Add-ons in the price list + automatic switch-on when an order is paid (applied Dec 4, 2026).
insert into public.catalog (id, kind, name, title, price, every, grp, blurb, page, checklist, portal, service_order, active, sort, updated_at) values
('ordering','plan','Online Ordering for Restaurants','Online Ordering for Restaurants',69,'month','Grow','Take pickup, delivery, dine-in (table QR) and catering orders on your own website. Live order screen, receipt printing, menu editor, promo codes. No per-order fees; payments go straight to your bank.','online-ordering',
 '["Switches on automatically when paid (store + Order online page)","Help the client connect Stripe and add their menu if they ask","Check the Order online page after the site rebuilds"]'::jsonb, true, true, true, 29, now()),
('online_store','plan','Online Store','Online Store',39,'month','Website','Sell products on your own website: variants and stock, shipping, local pickup and delivery, digital downloads, discount codes, returns and customer accounts. Payments go straight to your bank.','online-store',
 '["Switches on automatically when paid (store + Shop page)","Help the client connect Stripe and add products if they ask (or sell the Online Store Build service)","Check the Shop page after the site rebuilds"]'::jsonb, true, true, true, 42, now())
on conflict (id) do update set price = excluded.price, blurb = excluded.blurb, page = excluded.page, checklist = excluded.checklist, portal = true, active = true, updated_at = now();
update public.catalog set price = 29, blurb = 'Answers your customers 24/7 on your website and by email, books appointments, checks orders, captures leads and hands off to you when needed. 300 conversations a month included, extra conversations $0.10 each. Free with the Pro plan.', page = 'ai-support', updated_at = now() where id = 'assistant';
update public.site_assistants set overage_cents = 10 where overage_cents is null;
alter table public.site_assistants alter column overage_cents set default 10;

create or replace function public.service_orders_provision() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.item in ('ordering','online_store','assistant') and new.status in ('paid','included') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform net.http_post(url := 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/addon-provision', headers := public.cron_headers(), body := jsonb_build_object('order_id', new.id), timeout_milliseconds := 60000);
  end if;
  return new;
end $$;
revoke all on function public.service_orders_provision() from public, anon, authenticated;
drop trigger if exists service_orders_provision on public.service_orders;
create trigger service_orders_provision after insert or update of status on public.service_orders for each row execute function public.service_orders_provision();
