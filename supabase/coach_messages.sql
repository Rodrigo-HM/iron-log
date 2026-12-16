-- ─── Mensajes del entrenador en Iron Log ──────────────────────────────────
-- El entrenador (tareas programadas de Claude Code) escribe aquí con su token
-- (tabla coach_access); la app los lee y guarda la respuesta a las propuestas.
-- Se puede ejecutar varias veces sin romper nada.

create table if not exists public.coach_messages (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  kind          text not null check (kind in ('session', 'weekly', 'proposal', 'info')),
  ref_date      date,
  title         text not null,
  body          text not null default '',
  proposal_ref  text,
  status        text check (status in ('pending', 'accepted', 'rejected', 'applied', 'expired')),
  response_note text,
  responded_at  timestamptz,
  applied_note  text,
  read_at       timestamptz
);
create index if not exists coach_messages_user_created on public.coach_messages (user_id, created_at desc);

alter table public.coach_messages enable row level security;

drop policy if exists coach_messages_select_own on public.coach_messages;
create policy coach_messages_select_own on public.coach_messages
  for select to authenticated using (user_id = auth.uid());

drop policy if exists coach_messages_update_own on public.coach_messages;
create policy coach_messages_update_own on public.coach_messages
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Desde la app solo se puede leer y cambiar: leído, respuesta y nota.
revoke all on public.coach_messages from anon, authenticated;
grant select on public.coach_messages to authenticated;
grant update (read_at, status, response_note, responded_at) on public.coach_messages to authenticated;

-- Desde la app, una propuesta solo pasa a aceptada o rechazada (y se puede
-- cambiar de idea hasta que el entrenador la aplique).
create or replace function public.coach_messages_guard() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and new.status is distinct from old.status then
    if old.status not in ('pending', 'accepted', 'rejected') or new.status not in ('accepted', 'rejected') then
      raise exception 'Cambio de estado no permitido';
    end if;
    new.responded_at := now();
  end if;
  return new;
end $$;

drop trigger if exists coach_messages_guard on public.coach_messages;
create trigger coach_messages_guard before update on public.coach_messages
  for each row execute function public.coach_messages_guard();

-- ─── Funciones del entrenador (con su token) ──────────────────────────────

create or replace function public.coach_post_message(
  p_token text, p_kind text, p_title text, p_body text,
  p_ref_date date default null, p_proposal_ref text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_id bigint;
begin
  select user_id into v_user from coach_access where token = p_token;
  if v_user is null then raise exception 'token no válido'; end if;
  insert into coach_messages (user_id, kind, title, body, ref_date, proposal_ref, status)
  values (v_user, p_kind, p_title, coalesce(p_body, ''), p_ref_date, p_proposal_ref,
          case when p_kind = 'proposal' then 'pending' end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.coach_messages_list(p_token text, p_since timestamptz default '2000-01-01')
returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(m) - 'user_id'
  from coach_messages m join coach_access c on c.user_id = m.user_id
  where c.token = p_token and m.created_at >= p_since
  order by m.created_at;
$$;

-- Cierra una propuesta: applied (aplicada) o expired (caducada), con una nota.
create or replace function public.coach_close_proposal(p_token text, p_id bigint, p_status text, p_note text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if p_status not in ('applied', 'expired') then raise exception 'estado no válido'; end if;
  select user_id into v_user from coach_access where token = p_token;
  if v_user is null then raise exception 'token no válido'; end if;
  update coach_messages set status = p_status, applied_note = p_note
  where id = p_id and user_id = v_user and kind = 'proposal';
  return found;
end $$;

-- Rutinas: el entrenador las lee y, al aplicar una propuesta aceptada, cambia los días.
create or replace function public.coach_routines(p_token text)
returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(r) - 'user_id'
  from routines r join coach_access c on c.user_id = r.user_id
  where c.token = p_token
  order by r.created_at;
$$;

create or replace function public.coach_update_routine_days(p_token text, p_routine_id text, p_days jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
    raise exception 'días no válidos';
  end if;
  select user_id into v_user from coach_access where token = p_token;
  if v_user is null then raise exception 'token no válido'; end if;
  update routines set days = p_days where id::text = p_routine_id and user_id = v_user;
  return found;
end $$;

revoke all on function public.coach_post_message(text, text, text, text, date, text) from public;
revoke all on function public.coach_messages_list(text, timestamptz) from public;
revoke all on function public.coach_close_proposal(text, bigint, text, text) from public;
revoke all on function public.coach_routines(text) from public;
revoke all on function public.coach_update_routine_days(text, text, jsonb) from public;
grant execute on function public.coach_post_message(text, text, text, text, date, text) to anon;
grant execute on function public.coach_messages_list(text, timestamptz) to anon;
grant execute on function public.coach_close_proposal(text, bigint, text, text) to anon;
grant execute on function public.coach_routines(text) to anon;
grant execute on function public.coach_update_routine_days(text, text, jsonb) to anon;

-- Comprobación: debe salir 1 rutina o más.
select count(*) as rutinas_visibles
from public.routines r join public.coach_access c on c.user_id = r.user_id;
