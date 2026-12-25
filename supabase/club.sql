-- ─── El Club: perfil, amigos y publicaciones ──────────────────────────────
-- No lee ni toca entrenos, rutinas, ajustes ni diario. Nadie accede a estas
-- tablas directamente: solo las funciones de abajo, que miran quién llama. Un
-- amigo solo ve tu nombre y lo que publicas, y solo si los dos habéis aceptado,
-- tenéis el Club encendido y no hay bloqueo. Al borrar la cuenta se borra todo.
-- Usa can_invite() (invitaciones.sql) para saber quién revisa las denuncias.
-- Se puede ejecutar varias veces.

create table if not exists public.club_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  -- Sin caracteres invisibles, que sirven para hacerse pasar por otro.
  name       text not null check (name = btrim(name) and length(name) between 1 and 30 and name !~ '[[:cntrl:]\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]'),
  active     boolean not null default true,
  show_kg    boolean not null default false, -- cómo sale «Kilos» al publicar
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

-- Una copia de lo que se eligió enseñar. No apunta al entreno ni se puede llegar a él.
create table if not exists public.club_posts (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references public.club_profiles(user_id) on delete cascade,
  day       date not null,               -- de qué entreno es. Solo lo sabe su autor
  workout   int not null,
  at        timestamptz not null,
  title     text not null,
  minutes   int check (minutes between 1 and 1440),
  note      text,
  records   int check (records between 0 and 50),
  exercises jsonb not null,              -- [{ name, sets, record?, kg?: [[kg, reps], …] }]
  unique (user_id, day, workout)
);
create index if not exists club_posts_at on public.club_posts (user_id, at desc);
create table if not exists public.club_likes (
  post_id bigint not null references public.club_posts(id) on delete cascade,
  user_id uuid not null references public.club_profiles(user_id) on delete cascade,
  primary key (post_id, user_id)
);
create index if not exists club_likes_user on public.club_likes (user_id);
create table if not exists public.club_reports (
  id         bigint generated always as identity primary key,
  post_id    bigint references public.club_posts(id) on delete set null,
  reporter   uuid references auth.users(id) on delete set null,
  reported   uuid not null references auth.users(id) on delete cascade,
  reason     text not null check (reason in ('ofensivo', 'spam', 'otro')),
  content    jsonb not null,             -- lo que decía: queda aunque el autor lo borre
  created_at timestamptz not null default now(),
  closed_at  timestamptz,
  unique (post_id, reporter)
);
create index if not exists club_reports_reporter on public.club_reports (reporter);
create index if not exists club_reports_reported on public.club_reports (reported);

alter table public.club_profiles enable row level security;
alter table public.club_friends enable row level security;
alter table public.club_blocks enable row level security;
alter table public.club_posts enable row level security;
alter table public.club_likes enable row level security;
alter table public.club_reports enable row level security;
revoke all on public.club_profiles, public.club_friends, public.club_blocks, public.club_posts, public.club_likes, public.club_reports from anon, authenticated;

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

-- ¿Puede p_me ver lo que publica p_owner? Lo suyo, y lo de sus amigos con el Club encendido y sin bloqueo.
create or replace function public.club_sees(p_me uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me = p_owner or (public.club_state(p_me, p_owner) = 'friend' and not public.club_blocked(p_me, p_owner)
    and exists (select 1 from public.club_profiles p where p.user_id = p_owner and p.active));
$$;

-- Un texto en una línea, sin caracteres que engañen y recortado. Nulo si queda vacío.
create or replace function public.club_clean(p_text text, p_max int) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(regexp_replace(p_text, '[\s[:cntrl:]\u2028\u2029]+', ' ', 'g'),
    '[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g')), p_max)), '');
$$;

-- ─── Tu perfil ────────────────────────────────────────────────────────────

-- Nulo si nunca has entrado en el Club.
create or replace function public.club_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'active', p.active, 'code', p.code, 'kg', p.show_kg, 'admin', public.can_invite())
  from public.club_profiles p where p.user_id = (select auth.uid());
$$;

-- Crea el perfil o cambia lo que se le pase (nulo: se queda igual).
create or replace function public.club_save(p_name text default null, p_active boolean default null, p_new_code boolean default false, p_kg boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'hay que entrar' using errcode = '42501'; end if;
  update public.club_profiles p set
    name = coalesce(p_name, p.name), active = coalesce(p_active, p.active), show_kg = coalesce(p_kg, p.show_kg),
    code = case when p_new_code then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else p.code end
  where p.user_id = v_me;
  if not found then
    insert into public.club_profiles (user_id, name) values (v_me, p_name)
    on conflict (user_id) do update set name = excluded.name, active = true;
  end if;
  return public.club_me();
end $$;

-- Borra tu perfil, tus amigos, tus peticiones, lo que has publicado y a quién tenías bloqueado.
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

-- ─── Publicaciones ────────────────────────────────────────────────────────

-- Publica un entreno. Guarda solo los campos de aquí, venga lo que venga. Repetirlo (sin red se reintenta) no lo duplica.
create or replace function public.club_publish(p_day date, p_workout int, p_at timestamptz, p_title text, p_minutes int, p_note text, p_records int, p_exercises jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller(); v_id bigint;
begin
  select p.id into v_id from public.club_posts p where p.user_id = v_me and p.day = p_day and p.workout = p_workout;
  if v_id is not null then return v_id; end if;
  if (select count(*) from public.club_posts p where p.user_id = v_me and p.at > now() - interval '1 day') >= 10 then
    raise exception 'demasiadas publicaciones hoy';
  end if;
  insert into public.club_posts (user_id, day, workout, at, title, minutes, note, records, exercises)
  values (v_me, p_day, p_workout, least(now(), greatest(p_at, now() - interval '7 days')),
    coalesce(public.club_clean(p_title, 60), 'Entreno'), p_minutes, public.club_clean(p_note, 200), p_records,
    (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'name', public.club_clean(e->>'name', 80),
        'sets', least(greatest((e->>'sets')::int, 1), 50),
        'record', case when e->'record' = 'true'::jsonb then true end,
        'kg', (select jsonb_agg(jsonb_build_array(least(greatest((s->>0)::numeric, -500), 2000), least(greatest((s->>1)::int, 0), 999)) order by j)
               from jsonb_array_elements(case when jsonb_typeof(e->'kg') = 'array' then e->'kg' else '[]'::jsonb end) with ordinality k(s, j) where j <= 50)
      )) order by i), '[]'::jsonb)
     from jsonb_array_elements(coalesce(p_exercises, '[]'::jsonb)) with ordinality x(e, i)
     where i <= 30 and public.club_clean(e->>'name', 80) is not null))
  on conflict (user_id, day, workout) do nothing returning id into v_id;
  return v_id;
end $$;

-- Tu publicación de un entreno, o nulo. Con el Club apagado también: sirve para borrarla.
create or replace function public.club_post_of(p_day date, p_workout int) returns bigint
language sql stable security definer set search_path = '' as $$
  select p.id from public.club_posts p where p.user_id = (select auth.uid()) and p.day = p_day and p.workout = p_workout;
$$;
create or replace function public.club_unpublish(p_post bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.club_posts p where p.id = p_post and p.user_id = (select auth.uid());
  return found;
end $$;

-- Lo tuyo y lo de tus amigos, de 20 en 20 y de lo último a lo más antiguo. `p_friend`: solo de ese amigo (su id en club_list).
-- Quién ha dado me gusta solo lo sabe el autor. Lo que has denunciado ya no te sale.
create or replace function public.club_feed(p_before timestamptz default null, p_friend bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc, x.id desc), '[]'::jsonb) from (
    select p.id, w.name, p.user_id = v_me as mine, f.id as friend, p.at, p.title, p.minutes, p.note, p.records, p.exercises,
      (select count(*) from public.club_likes l where l.post_id = p.id and public.club_sees(p.user_id, l.user_id)) as likes,
      exists (select 1 from public.club_likes l where l.post_id = p.id and l.user_id = v_me) as liked,
      case when p.user_id = v_me then (select coalesce(jsonb_agg(n.name order by n.name), '[]'::jsonb) from public.club_likes l
        join public.club_profiles n on n.user_id = l.user_id
        where l.post_id = p.id and public.club_sees(v_me, l.user_id)) end as likers
    from public.club_posts p
    join public.club_profiles w on w.user_id = p.user_id
    left join public.club_friends f on least(f.asker, f.asked) = least(v_me, p.user_id) and greatest(f.asker, f.asked) = greatest(v_me, p.user_id)
    where public.club_sees(v_me, p.user_id) and (p_before is null or p.at < p_before) and (p_friend is null or f.id = p_friend)
      and not exists (select 1 from public.club_reports r where r.post_id = p.id and r.reporter = v_me)
    order by p.at desc, p.id desc limit 20) x);
end $$;

-- Dar o quitar me gusta a lo de un amigo. false: ya no se puede ver.
create or replace function public.club_like(p_post bigint, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller(); v_owner uuid;
begin
  select p.user_id into v_owner from public.club_posts p where p.id = p_post;
  if v_owner is null or v_owner = v_me or not public.club_sees(v_me, v_owner) then return false; end if;
  if p_on then insert into public.club_likes (post_id, user_id) values (p_post, v_me) on conflict do nothing;
  else delete from public.club_likes l where l.post_id = p_post and l.user_id = v_me; end if;
  return true;
end $$;

-- ─── Denuncias ────────────────────────────────────────────────────────────

create or replace function public.club_report(p_post bigint, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.club_caller();
begin
  insert into public.club_reports (post_id, reporter, reported, reason, content)
  select p.id, v_me, p.user_id, p_reason, jsonb_build_object('name', w.name, 'title', p.title, 'note', p.note, 'exercises', p.exercises)
  from public.club_posts p join public.club_profiles w on w.user_id = p.user_id
  where p.id = p_post and p.user_id <> v_me and public.club_sees(v_me, p.user_id)
  on conflict do nothing;
  return found;
end $$;

-- Las que están por mirar. Solo para el administrador, y sin decir quién denuncia.
create or replace function public.club_report_list() returns table (id bigint, reason text, since timestamptz, content jsonb, still boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.reason, r.created_at, r.content, r.post_id is not null from public.club_reports r
  where public.can_invite() and r.closed_at is null order by r.id limit 50;
$$;
-- Cierra una denuncia, borrando la publicación o dejándola.
create or replace function public.club_report_close(p_id bigint, p_delete boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_post bigint;
begin
  if not public.can_invite() then raise exception 'solo el administrador' using errcode = '42501'; end if;
  update public.club_reports r set closed_at = now() where r.id = p_id and r.closed_at is null returning r.post_id into v_post;
  if not found then return false; end if;
  if p_delete then
    update public.club_reports r set closed_at = now() where r.post_id = v_post and r.closed_at is null;
    delete from public.club_posts p where p.id = v_post;
  end if;
  return true;
end $$;

-- ─── Permisos: solo con cuenta, y las de apoyo para nadie ─────────────────

revoke all on function public.club_blocked(uuid, uuid), public.club_caller(), public.club_state(uuid, uuid), public.club_owner(text), public.club_sees(uuid, uuid), public.club_clean(text, int),
  public.club_me(), public.club_save(text, boolean, boolean, boolean), public.club_delete(), public.club_list(), public.club_peek(text), public.club_ask(text),
  public.club_accept(bigint), public.club_remove(bigint), public.club_block(bigint), public.club_block_list(), public.club_unblock(bigint),
  public.club_publish(date, int, timestamptz, text, int, text, int, jsonb), public.club_post_of(date, int), public.club_unpublish(bigint), public.club_feed(timestamptz, bigint),
  public.club_like(bigint, boolean), public.club_report(bigint, text), public.club_report_list(), public.club_report_close(bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.club_me(), public.club_save(text, boolean, boolean, boolean), public.club_delete(), public.club_list(), public.club_peek(text), public.club_ask(text),
  public.club_accept(bigint), public.club_remove(bigint), public.club_block(bigint), public.club_block_list(), public.club_unblock(bigint),
  public.club_publish(date, int, timestamptz, text, int, text, int, jsonb), public.club_post_of(date, int), public.club_unpublish(bigint), public.club_feed(timestamptz, bigint),
  public.club_like(bigint, boolean), public.club_report(bigint, text), public.club_report_list(), public.club_report_close(bigint, boolean)
  to authenticated;

-- Que la app lo vea ya, sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: las dos deben decir BIEN.
select case when (select bool_and(relrowsecurity) and count(*) = 6 from pg_class where relnamespace = 'public'::regnamespace and relname in ('club_profiles', 'club_friends', 'club_blocks', 'club_posts', 'club_likes', 'club_reports'))
             and not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['club_profiles', 'club_friends', 'club_blocks', 'club_posts', 'club_likes', 'club_reports']) t
                             where has_table_privilege(r, 'public.' || t, 'select, insert, update, delete'))
       then 'BIEN' else 'MAL' end as tablas,
  case when not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'club\_%' and has_function_privilege('anon', oid, 'execute'))
             and (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'club\_%' and has_function_privilege('authenticated', oid, 'execute')) = 19
       then 'BIEN' else 'MAL' end as funciones;
