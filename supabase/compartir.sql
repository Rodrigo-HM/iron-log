-- ─── Compartir una rutina con un enlace ───────────────────────────────────
-- Guarda una copia de la rutina tal como está al crear el enlace. La ve quien
-- tenga cuenta y el enlace; cada uno solo puede apagar los suyos. Al borrar la
-- rutina o la cuenta, sus enlaces dejan de valer. No toca ninguna otra tabla.
-- Se puede ejecutar varias veces.

create table if not exists public.shared_routines (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  token_hash text not null unique,        -- el enlace no se guarda, solo su huella
  name       text not null check (length(name) between 1 and 80),
  days       jsonb not null check (jsonb_typeof(days) = 'array' and length(days::text) <= 60000),
  created_at timestamptz not null default now()
);
create index if not exists shared_routines_routine on public.shared_routines (routine_id);
create index if not exists shared_routines_user on public.shared_routines (user_id);

-- Directamente solo se puede mirar si una rutina tuya tiene enlace, y quitarlo.
alter table public.shared_routines enable row level security;
revoke all on public.shared_routines from anon, authenticated;
grant select (routine_id), delete on public.shared_routines to authenticated;
drop policy if exists "ver las mías" on public.shared_routines;
create policy "ver las mías" on public.shared_routines for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "apagar las mías" on public.shared_routines;
create policy "apagar las mías" on public.shared_routines for delete to authenticated using (user_id = (select auth.uid()));

-- Devuelve el código del enlace. Es la única vez que se puede ver.
create or replace function public.share_routine(p_routine_id uuid, p_name text, p_days jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from public.routines r where r.id = p_routine_id and r.user_id = (select auth.uid())) then
    raise exception 'esa rutina no es tuya' using errcode = '42501';
  end if;
  if (select count(*) from public.shared_routines s where s.user_id = (select auth.uid())) >= 50 then
    raise exception 'demasiados enlaces abiertos';
  end if;
  insert into public.shared_routines (user_id, routine_id, token_hash, name, days)
  values ((select auth.uid()), p_routine_id, encode(sha256(v_token::bytea), 'hex'), p_name, p_days);
  return v_token;
end $$;

-- La rutina de un enlace, sin decir de quién es. Nulo si ya no vale.
create or replace function public.shared_routine(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.name, 'days', s.days) from public.shared_routines s
  where s.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and (select auth.uid()) is not null;
$$;

revoke all on function public.share_routine(uuid, text, jsonb), public.shared_routine(text) from public, anon, authenticated;
grant execute on function public.share_routine(uuid, text, jsonb), public.shared_routine(text) to authenticated;

-- Que la app lo vea ya, sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: las dos deben decir BIEN.
select case when (select relrowsecurity from pg_class where oid = 'public.shared_routines'::regclass)
             and not has_table_privilege('anon', 'public.shared_routines', 'select')
             and not has_table_privilege('authenticated', 'public.shared_routines', 'insert, update')
       then 'BIEN' else 'MAL' end as tabla,
  case when has_function_privilege('authenticated', 'public.shared_routine(text)', 'execute')
             and has_function_privilege('authenticated', 'public.share_routine(uuid, text, jsonb)', 'execute')
             and not has_function_privilege('anon', 'public.shared_routine(text)', 'execute')
             and not has_function_privilege('anon', 'public.share_routine(uuid, text, jsonb)', 'execute')
       then 'BIEN' else 'MAL' end as funciones;
