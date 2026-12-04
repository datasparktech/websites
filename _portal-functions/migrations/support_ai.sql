-- AI support tool (upgrade of the Sparky chat assistant): conversations-based usage with monthly overage billing,
-- live hand-off inbox, email channel, appointment booking, order lookup, website + document knowledge.

-- assistants: new settings and usage counters
alter table public.site_assistants
  add column if not exists conversations_this_month int not null default 0,
  add column if not exists free_conversations int not null default 300,
  add column if not exists overage_cents int,                         -- price per extra conversation; null = counted, not billed
  add column if not exists max_conversations int not null default 2000, -- safety cap per month
  add column if not exists tone text,
  add column if not exists instructions text,                          -- owner's extra rules ("never quote prices for roofs")
  add column if not exists site_knowledge text,                        -- learned from the live website
  add column if not exists site_knowledge_at timestamptz,
  add column if not exists handoff jsonb not null default '{"enabled": true}'::jsonb,   -- {enabled, emails[]}
  add column if not exists booking jsonb not null default '{"mode": "off"}'::jsonb,    -- {mode: off|link|calendar, url, minutes, days{}, lead_hours, max_days, timezone, services[]}
  add column if not exists email_enabled boolean not null default false,
  add column if not exists email_token text,
  add column if not exists email_signature text,
  add column if not exists order_lookup boolean not null default true;
update public.site_assistants set email_token = encode(gen_random_bytes(6), 'hex') where email_token is null;
alter table public.site_assistants alter column email_token set default encode(gen_random_bytes(6), 'hex');
create unique index if not exists site_assistants_email_token on public.site_assistants(email_token);

-- conversations
alter table public.chat_sessions
  add column if not exists channel text not null default 'web' check (channel in ('web','email')),
  add column if not exists visitor jsonb not null default '{}'::jsonb,     -- {name, email, phone}
  add column if not exists status text not null default 'bot' check (status in ('bot','waiting','live','closed')),
  add column if not exists handoff_at timestamptz,
  add column if not exists needs_attention boolean not null default false,
  add column if not exists email_subject text,
  add column if not exists email_msgid text,
  add column if not exists counted_month text,
  add column if not exists client_id uuid references public.clients(id) on delete cascade;
update public.chat_sessions s set client_id = a.client_id from public.site_assistants a where a.id = s.assistant_id and s.client_id is null;
create index if not exists chat_sessions_assistant_last on public.chat_sessions(assistant_id, last_at desc);

alter table public.chat_messages drop constraint if exists chat_messages_role_check;
alter table public.chat_messages add constraint chat_messages_role_check check (role in ('user','assistant','agent','note'));
alter table public.chat_messages add column if not exists author text;
create index if not exists chat_messages_session_created on public.chat_messages(session_id, created_at);

-- uploaded documents (text extracted once, used as knowledge)
create table if not exists public.assistant_docs (
  id uuid primary key default gen_random_uuid(),
  assistant_id uuid not null references public.site_assistants(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null, path text, chars int not null default 0, text text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists assistant_docs_assistant on public.assistant_docs(assistant_id);

-- appointments booked by the assistant
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  assistant_id uuid references public.site_assistants(id) on delete set null,
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  session_id text references public.chat_sessions(id) on delete set null,
  name text not null, email text, phone text, service text, notes text,
  starts_at timestamptz not null, minutes int not null default 60,
  status text not null default 'requested' check (status in ('requested','confirmed','cancelled','done')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists appointments_client_start on public.appointments(client_id, starts_at);

-- monthly usage history and overage invoices
create table if not exists public.assistant_usage (
  assistant_id uuid not null references public.site_assistants(id) on delete cascade,
  month text not null,
  client_id uuid not null references public.clients(id) on delete cascade,
  conversations int not null default 0, free int not null default 300, overage int not null default 0,
  overage_cents int, invoice_id uuid references public.invoices(id) on delete set null,
  primary key (assistant_id, month)
);

-- count a conversation once (first visitor message); handles month rollover. Returns the month count.
create or replace function public.assistant_count_conversation(p_assistant uuid, p_session text) returns int
language plpgsql security definer set search_path = '' as $$
declare cur text := to_char(now() at time zone 'America/Chicago', 'YYYY-MM'); n int; a record;
begin
  update public.chat_sessions set counted_month = cur where id = p_session and counted_month is null;
  if not found then select conversations_this_month into n from public.site_assistants where id = p_assistant; return n; end if;
  update public.site_assistants
     set conversations_this_month = case when month = cur then conversations_this_month + 1 else 1 end,
         messages_this_month = case when month = cur then messages_this_month else 0 end,
         month = cur
   where id = p_assistant returning * into a;
  insert into public.assistant_usage (assistant_id, month, client_id, conversations, free, overage_cents)
    values (p_assistant, cur, a.client_id, 1, a.free_conversations, a.overage_cents)
    on conflict (assistant_id, month) do update set conversations = public.assistant_usage.conversations + 1, free = excluded.free, overage_cents = excluded.overage_cents;
  update public.assistant_usage set overage = greatest(0, conversations - free) where assistant_id = p_assistant and month = cur;
  return a.conversations_this_month;
end $$;
revoke all on function public.assistant_count_conversation(uuid, text) from public, anon, authenticated;

-- RLS: owners/members read their conversations, docs, appointments and usage; writes go through the edge function
alter table public.assistant_docs enable row level security;
alter table public.appointments enable row level security;
alter table public.assistant_usage enable row level security;
drop policy if exists chat_sessions_client_read on public.chat_sessions;
create policy chat_sessions_client_read on public.chat_sessions for select to authenticated using (client_id in (select public.my_client_ids()));
drop policy if exists chat_messages_client_read on public.chat_messages;
create policy chat_messages_client_read on public.chat_messages for select to authenticated using (exists (select 1 from public.chat_sessions s where s.id = chat_messages.session_id and s.client_id in (select public.my_client_ids())));
do $$ declare t text; begin
  foreach t in array array['assistant_docs','appointments','assistant_usage'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_admin() or client_id in (select public.my_client_ids()))', t);
  end loop;
end $$;

-- private bucket for uploaded knowledge documents (owners upload under <assistant id>/...)
insert into storage.buckets (id, name, public, file_size_limit) values ('assistant-docs', 'assistant-docs', false, 20971520) on conflict (id) do nothing;
drop policy if exists assistant_docs_owner_write on storage.objects;
create policy assistant_docs_owner_write on storage.objects for insert to authenticated with check (bucket_id = 'assistant-docs' and (public.is_admin() or ((storage.foldername(name))[1])::uuid in (select id from public.site_assistants where client_id in (select public.my_client_ids()))));

-- visitor presence, alert throttle, summary
alter table public.chat_sessions add column if not exists visitor_seen_at timestamptz, add column if not exists notified_at timestamptz, add column if not exists summary text;
