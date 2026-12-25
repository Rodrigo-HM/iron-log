-- ─── Borrar la cuenta desde la app ────────────────────────────────────────
-- Ajustes → Borrar mi cuenta. Cada uno solo puede borrar la suya. Se borra todo a
-- la vez o, si algo falla, nada; repetirlo no hace daño (la respuesta se pudo perder).
-- Necesita invitaciones.sql. Se puede ejecutar varias veces.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_email text; t record;
begin
  if v_me is null then raise exception 'hay que entrar' using errcode = '42501'; end if;
  -- Sin administrador nadie podría invitar ni revisar denuncias.
  if public.can_invite() then raise exception 'la cuenta que administra no se borra desde la app' using errcode = 'P0001', hint = 'admin'; end if;
  select u.email into v_email from auth.users u where u.id = v_me;
  -- Toda tabla con user_id, también las que se creen después: no dependen de que alguien se acuerde.
  for t in select c.relname from pg_catalog.pg_class c
           join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id' and a.atttypid = 'uuid'::regtype and not a.attisdropped
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition loop
    execute format('delete from public.%I where user_id = $1', t.relname) using v_me;
  end loop;
  -- La invitación guarda su correo.
  delete from public.invites i where i.email = public.invite_email(v_email);
  delete from auth.users u where u.id = v_me;
end $$;
revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
notify pgrst, 'reload schema';

-- Comprobación: las dos deben decir BIEN. No borra nada.
select case when has_function_privilege('authenticated', 'public.delete_account()', 'execute')
             and not has_function_privilege('anon', 'public.delete_account()', 'execute')
             and has_table_privilege(current_user, 'auth.users', 'delete')
       then 'BIEN' else 'MAL' end as permisos,
  -- Lo que apunte a una cuenta con otro nombre de columna tiene que borrarse o soltarse solo.
  coalesce((select 'MAL: ' || string_agg(k.conrelid::regclass::text, ', ') from pg_constraint k
    join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    where k.contype = 'f' and k.confrelid = 'auth.users'::regclass and k.connamespace = 'public'::regnamespace
      and k.confdeltype not in ('c', 'n') and a.attname <> 'user_id'), 'BIEN') as tablas;
