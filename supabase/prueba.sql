-- ─── Quién sigue usando la app ────────────────────────────────────────────
-- Para el administrador: de cada invitado, cuántos días entrena en cada semana
-- desde que creó su cuenta (la última va a medias). Solo cuenta días: ni pesos,
-- ni ejercicios, ni diario. Necesita invitaciones.sql. Se puede ejecutar varias veces.
create or replace function public.invite_usage() returns table (id bigint, weeks int[])
language sql stable security definer set search_path = '' as $$
  select i.id, array(
    select (select count(distinct s.date)::int from public.sessions s
            where s.user_id = u.id and s.date::date between d.day + 7 * w and d.day + 7 * w + 6)
    from generate_series(0, least(7, greatest(0, (current_date - d.day) / 7))) w
    order by w)
  from public.invites i
  join auth.users u on public.invite_email(u.email) = i.email
  cross join lateral (select i.used_at::date as day) d
  where public.can_invite() and i.used_at is not null;
$$;
revoke all on function public.invite_usage() from public, anon, authenticated;
grant execute on function public.invite_usage() to authenticated;

-- Comprobación: con permisos solo para quien ha entrado.
select case when has_function_privilege('authenticated', 'public.invite_usage()', 'execute')
             and not has_function_privilege('anon', 'public.invite_usage()', 'execute')
       then 'BIEN' else 'MAL' end as contador;
