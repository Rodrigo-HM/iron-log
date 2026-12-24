-- ─── Cuentas nuevas solo con invitación ───────────────────────────────────
-- El administrador crea un enlace en la app (Ajustes → Invitaciones). Quien lo
-- abre dice con qué correo va a entrar, y solo ese correo puede crear UNA cuenta.
-- Lo impone la base de datos (trigger en auth.users): da igual si alguien se
-- salta la app. Quien ya tiene cuenta entra como siempre.
-- Se puede ejecutar varias veces.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.invites (
  id         bigint generated always as identity primary key,
  token_hash text not null unique,        -- el enlace no se guarda, solo su huella
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  email      text,                        -- con qué correo se va a entrar
  used_at    timestamptz
);
-- Nadie las lee directamente: solo las funciones de abajo.
alter table public.admins enable row level security;
alter table public.invites enable row level security;
revoke all on public.admins, public.invites from anon, authenticated;

-- El administrador es quien ya tiene entrenador: Rodrigo.
insert into public.admins (user_id) select distinct user_id from public.coach_access on conflict do nothing;

-- El mismo buzón escrito de otra forma: mayúsculas y, en Gmail, puntos y "+algo".
create or replace function public.invite_email(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case when split_part(e, '@', 2) in ('gmail.com', 'googlemail.com')
              then replace(split_part(split_part(e, '@', 1), '+', 1), '.', '') || '@gmail.com'
              else e end
  from (select lower(btrim(p_email)) as e) x;
$$;

create or replace function public.can_invite() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- Devuelve el código del enlace. Es la única vez que se puede ver.
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.can_invite() then raise exception 'solo el administrador' using errcode = '42501'; end if;
  if (select count(*) from public.invites where used_at is null and expires_at > now()) >= 10 then
    raise exception 'demasiadas invitaciones abiertas';
  end if;
  insert into public.invites (token_hash) values (encode(sha256(v_token::bytea), 'hex'));
  return v_token;
end $$;

create or replace function public.list_invites()
returns table (id bigint, email text, created_at timestamptz, expires_at timestamptz, used_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.email, i.created_at, i.expires_at, i.used_at from public.invites i
  where public.can_invite() and (i.used_at is not null or i.expires_at > now())
  order by i.created_at desc limit 50;
$$;

create or replace function public.cancel_invite(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_invite() then raise exception 'solo el administrador' using errcode = '42501'; end if;
  delete from public.invites where id = p_id and used_at is null;
  return found;
end $$;

-- Quien abre el enlace apunta su correo. Se puede corregir hasta que se use.
create or replace function public.claim_invite(p_token text, p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_email is null or length(p_email) > 254 or btrim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return false; end if;
  update public.invites set email = public.invite_email(p_email)
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and used_at is null and expires_at > now();
  return found;
end $$;

-- La puerta: sin invitación para ese correo, la cuenta no se crea. Gasta una
-- invitación en la misma operación, así que no valen dos cuentas a la vez.
create or replace function public.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set used_at = now()
  where id = (select i.id from public.invites i
              where i.email = public.invite_email(new.email) and i.used_at is null and i.expires_at > now()
              order by i.id limit 1 for update)
    and used_at is null;
  if not found then raise exception 'Hace falta una invitación'; end if;
  return new;
end $$;

drop trigger if exists require_invite on auth.users;
create trigger require_invite before insert on auth.users
  for each row execute function public.require_invite();

revoke all on function public.invite_email(text), public.can_invite(), public.create_invite(), public.list_invites(),
  public.cancel_invite(bigint), public.claim_invite(text, text), public.require_invite() from public, anon, authenticated;
grant execute on function public.can_invite(), public.create_invite(), public.list_invites(), public.cancel_invite(bigint) to authenticated;
grant execute on function public.claim_invite(text, text) to anon, authenticated;

-- Comprobación: 1 administrador y la puerta puesta.
select (select count(*) from public.admins) as administradores,
  case when exists (select 1 from pg_trigger where tgname = 'require_invite' and tgrelid = 'auth.users'::regclass and tgenabled <> 'D')
       then 'BIEN' else 'MAL' end as puerta;
