-- ─── Chat con el entrenador ───────────────────────────────────────────────
-- Una fila por pregunta, con su respuesta. La app escribe la pregunta; el
-- entrenador (workflow charla.yml del repo entrenador) la contesta con su token.
-- Solo puede preguntar quien tiene entrenador (tabla coach_access).
-- Antes hacen falta coach_messages.sql y coach_aviso_github.sql (usa el mismo
-- token de GitHub guardado en Vault). Se puede ejecutar varias veces.

create table if not exists public.coach_chat (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  asked_at   timestamptz not null default now(),   -- la última vez que se pidió (al reintentar cambia)
  question   text not null check (length(btrim(question)) between 1 and 1000),
  status     text not null default 'waiting' check (status in ('waiting', 'answered', 'failed')),
  answer     text,
  note       text,                                 -- lo que el entrenador recuerda para otros días
  read_at    timestamptz
);
create index if not exists coach_chat_user_created on public.coach_chat (user_id, created_at desc);

create or replace function public.has_coach() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coach_access where user_id = (select auth.uid()));
$$;

alter table public.coach_chat enable row level security;

drop policy if exists coach_chat_select_own on public.coach_chat;
create policy coach_chat_select_own on public.coach_chat
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists coach_chat_insert_own on public.coach_chat;
create policy coach_chat_insert_own on public.coach_chat
  for insert to authenticated with check (user_id = (select auth.uid()) and public.has_coach());

drop policy if exists coach_chat_update_own on public.coach_chat;
create policy coach_chat_update_own on public.coach_chat
  for update to authenticated
  using (user_id = (select auth.uid()) and public.has_coach())
  with check (user_id = (select auth.uid()));

-- Desde la app: preguntar, reintentar, marcar como leída y borrar lo recordado.
revoke all on public.coach_chat from anon, authenticated;
grant select on public.coach_chat to authenticated;
grant insert (user_id, question) on public.coach_chat to authenticated;
grant update (status, asked_at, note, read_at) on public.coach_chat to authenticated;

create or replace function public.coach_chat_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if new.status is distinct from old.status and not (old.status = 'failed' and new.status = 'waiting') then
      raise exception 'Cambio de estado no permitido';
    end if;
    if new.note is distinct from old.note and new.note is not null then
      raise exception 'La nota solo se puede borrar';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists coach_chat_guard on public.coach_chat;
create trigger coach_chat_guard before update on public.coach_chat
  for each row execute function public.coach_chat_guard();

-- ─── Aviso a GitHub: al preguntar y al reintentar ─────────────────────────

create or replace function public.coach_chat_dispatch() returns trigger
language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if tok is null then
    raise warning 'Falta el secreto github_dispatch_token en Vault';
    return new;
  end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/Rodrigo-HM/entrenador/actions/workflows/charla.yml/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'iron-log',
      'Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  -- Un fallo del aviso no impide guardar la pregunta: la app deja reintentar.
  raise warning 'coach_chat_dispatch: %', sqlerrm;
  return new;
end $$;

drop trigger if exists coach_chat_dispatch_insert on public.coach_chat;
create trigger coach_chat_dispatch_insert after insert on public.coach_chat
  for each row execute function public.coach_chat_dispatch();

drop trigger if exists coach_chat_dispatch_retry on public.coach_chat;
create trigger coach_chat_dispatch_retry after update of asked_at on public.coach_chat
  for each row when (new.status = 'waiting') execute function public.coach_chat_dispatch();

-- ─── Funciones del entrenador (con su token) ──────────────────────────────

create or replace function public.coach_chat_list(p_token text)
returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(q) - 'user_id'
  from coach_chat q join coach_access c on c.user_id = q.user_id
  where c.token = p_token
  order by q.created_at;
$$;

-- Guarda la respuesta. Sin respuesta (null), la pregunta queda como fallida.
create or replace function public.coach_chat_answer(p_token text, p_id bigint, p_answer text, p_note text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select user_id into v_user from coach_access where token = p_token;
  if v_user is null then raise exception 'token no válido'; end if;
  update coach_chat
  set answer = p_answer, note = p_note, status = case when p_answer is null then 'failed' else 'answered' end
  where id = p_id and user_id = v_user and status = 'waiting';
  return found;
end $$;

revoke all on function public.has_coach() from public, anon;
revoke all on function public.coach_chat_guard() from public, anon, authenticated;
revoke all on function public.coach_chat_dispatch() from public, anon, authenticated;
revoke all on function public.coach_chat_list(text) from public, authenticated;
revoke all on function public.coach_chat_answer(text, bigint, text, text) from public, authenticated;
grant execute on function public.has_coach() to authenticated;
grant execute on function public.coach_chat_list(text) to anon;
grant execute on function public.coach_chat_answer(text, bigint, text, text) to anon;

-- Que la app lo vea ya, sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: las tres deben decir BIEN.
select 'Tabla del chat protegida' as comprobacion,
  case when (select relrowsecurity from pg_class where oid = 'public.coach_chat'::regclass) then 'BIEN' else 'MAL' end as resultado
union all
select 'Tienes entrenador', case when exists (select 1 from public.coach_access) then 'BIEN' else 'MAL' end
union all
select 'Aviso a GitHub', case when exists (select 1 from vault.decrypted_secrets where name = 'github_dispatch_token') then 'BIEN' else 'MAL: falta el token' end;
