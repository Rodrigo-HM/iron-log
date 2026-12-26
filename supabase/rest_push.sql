-- Iron Log · aviso de fin de descanso por Web Push (iPhone / web).
--
-- Cómo funciona:
--   1. La app web guarda en rest_pushes cuándo termina el descanso (una fila
--      por usuario; se reescribe con cada descanso y se borra al saltarlo).
--   2. Cada 2 segundos pg_cron ejecuta dispatch_rest_pushes(): marca como
--      enviados los avisos que vencen y llama a la Edge Function "rest-push"
--      con las suscripciones del usuario. La función cifra y entrega el aviso.
--   3. Las suscripciones caducadas (404/410) se borran al leer la respuesta.
--
-- Antes de ejecutar este archivo, guarda el secreto compartido con la función
-- en Vault (el mismo valor que PUSH_SECRET en los secretos de la función):
--   select vault.create_secret('<secreto>', 'rest_push_secret');
-- Se puede ejecutar más de una vez.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ─── Suscripciones push (una por navegador / iPhone) ───────────────────────
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
-- El servidor manda el aviso a esta dirección: solo se admiten las de los servicios
-- push de Apple, Google, Mozilla y Microsoft. Sin esto, cualquiera con cuenta podría
-- hacer que Supabase llamara a la web que quisiera.
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_ok;
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_ok check (
  length(endpoint) < 1000 and length(p256dh) < 200 and length(auth) < 100
  and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/');
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions propias" on public.push_subscriptions;
create policy "push_subscriptions propias" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── Descanso en curso (una fila por usuario) ───────────────────────────────
create table if not exists public.rest_pushes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  end_at timestamptz not null,
  title text,
  body text,
  sent boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.rest_pushes enable row level security;
drop policy if exists "rest_pushes propios" on public.rest_pushes;
create policy "rest_pushes propios" on public.rest_pushes
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions, public.rest_pushes to authenticated;
revoke all on public.push_subscriptions, public.rest_pushes from anon;

-- ─── Peticiones a la función pendientes de revisar (uso interno) ────────────
create table if not exists public.rest_push_requests (
  id bigint primary key,
  created_at timestamptz not null default now()
);
alter table public.rest_push_requests enable row level security;
revoke all on public.rest_push_requests from anon, authenticated;

-- ─── Envío ──────────────────────────────────────────────────────────────────
create or replace function public.dispatch_rest_pushes()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  due jsonb;
  secret text;
  req bigint;
begin
  -- Suscripciones caducadas según las respuestas de envíos anteriores.
  begin
    delete from public.push_subscriptions s
    using public.rest_push_requests q
    join net._http_response r on r.id = q.id
    cross join lateral jsonb_array_elements(
      case when r.status_code = 200 and r.content like '{%' then coalesce(r.content::jsonb -> 'results', '[]'::jsonb)
           else '[]'::jsonb end) e
    where e ->> 'endpoint' = s.endpoint and e ->> 'status' in ('404', '410');

    delete from public.rest_push_requests q
    where q.created_at < now() - interval '10 minutes'
       or exists (select 1 from net._http_response r where r.id = q.id);
  exception when others then
    null; -- la limpieza nunca debe impedir el envío
  end;

  -- Avisos que vencen (se mandan ~1 s antes para compensar la entrega).
  with d as (
    update public.rest_pushes p
    set sent = true
    where not p.sent and p.end_at <= now() + interval '1 second'
    returning p.user_id, p.end_at, p.title, p.body
  )
  select jsonb_agg(jsonb_build_object(
           'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
           'title', left(d.title, 120), 'body', left(d.body, 240), 'end_at', d.end_at))
  into due
  from d
  cross join lateral (
    select * from public.push_subscriptions ps
    where ps.user_id = d.user_id
    order by ps.created_at desc
    limit 5
  ) s
  where d.end_at > now() - interval '2 minutes'; -- los muy viejos no se mandan

  if due is null then
    return;
  end if;

  select decrypted_secret into secret
  from vault.decrypted_secrets where name = 'rest_push_secret' limit 1;
  if secret is null then
    raise warning 'Falta el secreto rest_push_secret en Vault';
    return;
  end if;

  req := net.http_post(
    url := 'https://gjyfttaymjefvzulrbia.supabase.co/functions/v1/rest-push',
    body := jsonb_build_object('pushes', due),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    timeout_milliseconds := 10000
  );
  insert into public.rest_push_requests (id) values (req) on conflict do nothing;
end;
$$;

revoke execute on function public.dispatch_rest_pushes() from public, anon, authenticated;

-- ─── Programación (cada 2 s) y limpieza del historial de pg_cron ────────────
select cron.unschedule(jobid) from cron.job
where jobname in ('ironlog-rest-push', 'ironlog-rest-push-limpieza');

select cron.schedule('ironlog-rest-push', '2 seconds', 'select public.dispatch_rest_pushes()');

select cron.schedule('ironlog-rest-push-limpieza', '17 * * * *', $$
  delete from cron.job_run_details
  where jobid = (select jobid from cron.job where jobname = 'ironlog-rest-push')
    and end_time < now() - interval '1 hour'
$$);
