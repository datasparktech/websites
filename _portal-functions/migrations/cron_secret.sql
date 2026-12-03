-- Background jobs: the timer sends a secret header; functions refuse cron-only actions without it.
-- The secret is random, lives only in Vault, and is never readable through the API.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret', 'Shared secret for pg_cron -> edge function calls');
  end if;
end $$;

create or replace function public.cron_ok(p text) returns boolean
language sql security definer set search_path = '' stable as $$
  select coalesce(length(p) >= 32 and p = (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), false);
$$;
revoke all on function public.cron_ok(text) from public, anon, authenticated;
grant execute on function public.cron_ok(text) to service_role;

create or replace function public.cron_headers() returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'));
$$;
revoke all on function public.cron_headers() from public, anon, authenticated;

-- Re-point every timer that calls an edge function to send the header.
do $$ declare r record; begin
  for r in select jobid, jobname, command from cron.job where command like '%functions/v1/%' loop
    perform cron.alter_job(r.jobid, command := case when r.command ~ 'headers\s*:=' then
      regexp_replace(r.command, 'headers\s*:=\s*''[^'']*''::jsonb', 'headers := public.cron_headers()')
    else
      regexp_replace(r.command, '(net\.http_post\(url\s*:=\s*''[^'']+'')', '\1, headers := public.cron_headers()')
    end);
  end loop;
end $$;
