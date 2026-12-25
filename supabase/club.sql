-- ─── El Club: perfil y amigos ─────────────────────────────────────────────
-- No lee ni toca entrenos, rutinas, ajustes ni diario. Nadie accede a estas
-- tablas directamente: solo las funciones de abajo, que miran quién llama. Un
-- amigo solo ve tu nombre, y solo si los dos habéis aceptado, tenéis el Club
-- encendido y no hay bloqueo. Al borrar la cuenta se borra todo.
-- Se puede ejecutar varias veces.

create table if not exists public.club_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  -- Sin caracteres invisibles, que sirven para hacerse pasar por otro.
  name       text not null check (name = btrim(name) and length(name) between 1 and 30 and name !~ '[[:cntrl:]\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]'),
  active     boolean not null default true,
  -- El código de «mi enlace»: solo sirve para pedir amistad, y se puede cambiar.
  code       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create table if not exists public.club_friends (
  id          bigint generated always as identity primary key,
  asker       uuid not null references public.club_profiles(user_id) on delete cascade,
  asked       uuid not null references public.club_profiles(user_id) on delete cascade,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,               -- vacío: petición sin contestar
  check (asker <> asked)
);
create unique index if not exists club_friends_pair on public.club_friends (least(asker, asked), greatest(asker, asked));
create index if not exists club_friends_asked on public.club_friends (asked);
create index if not exists club_friends_asker on public.club_friends (asker);
create table if not exists public.club_blocks (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.club_profiles(user_id) on delete cascade,
  -- A la cuenta y no al perfil: borrarlo y hacer otro no quita el bloqueo.
  blocked    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, blocked)
);
create index if not exists club_blocks_blocked on public.club_blocks (blocked);

alter table public.club_profiles enable row level security;
alter table public.club_friends enable row level security;
alter table public.club_blocks enable row level security;
revoke all on public.club_profiles, public.club_friends, public.club_blocks from anon, authenticated;

-- ─── Para las demás funciones ─────────────────────────────────────────────

create or replace function public.club_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_blocks x where (x.user_id = a and x.blocked = b) or (x.user_id = b and x.blocked = a));
$$;

-- Quien llama, si tiene el Club encendido.
create or replace function public.club_caller() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  select p.user_id into v_me from public.club_profiles p where p.user_id = (select auth.uid()) and p.active;
  if v_me is null then raise exception 'el Club está apagado' using errcode = '42501'; end if;
  return v_me;
end $$;

-- 'me', 'friend', 'sent' (se lo has pedido), 'asks' (te lo ha pedido) o 'none'.
create or replace function public.club_state(p_me uuid, p_other uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_me = p_other then 'me' else coalesce((
    select case when f.accepted_at is not null then 'friend' when f.asker = p_me then 'sent' else 'asks' end
    from public.club_friends f
    where least(f.asker, f.asked) = least(p_me, p_other) and greatest(f.asker, f.asked) = greatest(p_me, p_other)), 'none') end;
$$;

-- De quién es un enlace, o nulo si no vale, tiene el Club apagado o hay bloqueo.
create or replace function public.club_owner(p_code text) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.user_id from public.club_profiles p
  where p.code = p_code and p.active and not public.club_blocked(p.user_id, (select auth.uid()));
$$;

-- ─── Tu perfil ────────────────────────────────────────────────────────────

-- Nulo si nunca has entrado en el Club.
create or replace function public.club_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'active', p.active, 'code', p.code)
  from public.club_profiles p where p.user_id = (select auth.uid());
$$;

-- Crea el perfil o cambia lo que se le pase (nulo: se queda igual).
create or replace function public.club_save(p_name text default null, p_active boolean default null, p_new_code boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'hay que entrar' using errcode = '42501'; end if;
  update public.club_profiles p set
    name = coalesce(p_name, p.name), active = coalesce(p_active, p.active),
    code = case when p_new_code then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else p.code end
  where p.user_id = v_me;
  if not found then
    insert into public.club_profiles (user_id, name) values (v_me, p_name)
    on conflict (user_id) do update set name = excluded.name, active = true;
  end if;
  return public.club_me();
end $$;

-- Borra tu perfil, tus amigos, tus peticiones y a quién tenías bloqueado.
create or replace function public.club_delete() returns void
language sql security definer set search_path = '' as $$
  delete from public.club_profiles where user_id = (select auth.uid());
$$;

-- ─── Amigos ───────────────────────────────────────────────────────────────

-- Amigos y peticiones. Quien ha apagado el Club no sale; al encenderlo, vuelve.
create or replace function public.club_list() returns table (id bigint, name text, state text, since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  return query
    select f.id, p.name, public.club_state(v_me, p.user_id), coalesce(f.accepted_at, f.created_at)
    from public.club_friends f
    join public.club_profiles p on p.user_id = case when f.asker = v_me then f.asked else f.asker end
    where v_me in (f.asker, f.asked) and p.active and not public.club_blocked(v_me, p.user_id);
end $$;

-- De quién es el enlace y cómo estáis: { name, state }. Nulo si no vale. Se puede mirar sin tener el Club.
create or replace function public.club_peek(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'state', public.club_state((select auth.uid()), p.user_id))
  from public.club_profiles p where p.user_id = public.club_owner(p_code) and (select auth.uid()) is not null;
$$;

-- Pide amistad con un enlace. Si esa persona ya te la había pedido, sois amigos. Devuelve cómo queda, o nulo si no vale.
create or replace function public.club_ask(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller(); v_other uuid := public.club_owner(p_code);
begin
  if v_other is null then return null; end if;
  if v_other = v_me then return 'me'; end if;
  update public.club_friends f set accepted_at = now() where f.asker = v_other and f.asked = v_me and f.accepted_at is null;
  if not found then
    if public.club_state(v_me, v_other) = 'none'
       and (select count(*) from public.club_friends f where f.asker = v_me and f.accepted_at is null) >= 20 then
      raise exception 'demasiadas peticiones sin contestar';
    end if;
    insert into public.club_friends (asker, asked) values (v_me, v_other) on conflict do nothing;
  end if;
  return public.club_state(v_me, v_other);
end $$;

-- Acepta una petición que te han hecho. false: ya no está.
create or replace function public.club_accept(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  update public.club_friends f set accepted_at = now()
  where f.id = p_id and f.asked = v_me and f.accepted_at is null and not public.club_blocked(v_me, f.asker);
  return found;
end $$;

-- Quita un amigo, rechaza una petición o retira la tuya. No avisa a nadie.
create or replace function public.club_remove(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  delete from public.club_friends f where f.id = p_id and v_me in (f.asker, f.asked);
  return found;
end $$;

-- Quita y además impide volver a encontrarse, en los dos sentidos.
create or replace function public.club_block(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller(); v_other uuid;
begin
  delete from public.club_friends f where f.id = p_id and v_me in (f.asker, f.asked)
  returning case when f.asker = v_me then f.asked else f.asker end into v_other;
  if v_other is null then return false; end if;
  insert into public.club_blocks (user_id, blocked) values (v_me, v_other) on conflict do nothing;
  return true;
end $$;

-- A quién tienes bloqueado (sin nombre si ha borrado su perfil).
create or replace function public.club_block_list() returns table (id bigint, name text)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  return query select b.id, p.name from public.club_blocks b
    left join public.club_profiles p on p.user_id = b.blocked where b.user_id = v_me order by b.id;
end $$;

create or replace function public.club_unblock(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  delete from public.club_blocks b where b.id = p_id and b.user_id = v_me;
  return found;
end $$;

-- ─── Permisos: solo con cuenta, y las de apoyo para nadie ─────────────────

revoke all on function public.club_blocked(uuid, uuid), public.club_caller(), public.club_state(uuid, uuid), public.club_owner(text),
  public.club_me(), public.club_save(text, boolean, boolean), public.club_delete(), public.club_list(), public.club_peek(text), public.club_ask(text),
  public.club_accept(bigint), public.club_remove(bigint), public.club_block(bigint), public.club_block_list(), public.club_unblock(bigint)
  from public, anon, authenticated;
grant execute on function public.club_me(), public.club_save(text, boolean, boolean), public.club_delete(), public.club_list(), public.club_peek(text), public.club_ask(text),
  public.club_accept(bigint), public.club_remove(bigint), public.club_block(bigint), public.club_block_list(), public.club_unblock(bigint)
  to authenticated;

-- Que la app lo vea ya, sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: las dos deben decir BIEN.
select case when (select bool_and(relrowsecurity) and count(*) = 3 from pg_class where relnamespace = 'public'::regnamespace and relname in ('club_profiles', 'club_friends', 'club_blocks'))
             and not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['club_profiles', 'club_friends', 'club_blocks']) t
                             where has_table_privilege(r, 'public.' || t, 'select, insert, update, delete'))
       then 'BIEN' else 'MAL' end as tablas,
  case when not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'club\_%' and has_function_privilege('anon', oid, 'execute'))
             and (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'club\_%' and has_function_privilege('authenticated', oid, 'execute')) = 11
       then 'BIEN' else 'MAL' end as funciones;
