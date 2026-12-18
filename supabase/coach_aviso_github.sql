-- Comentario del entrenador al guardar el entreno.
--
-- Cuando llega a Supabase una sesión con su diario (o se le añade el diario
-- después), se avisa a GitHub para que lance el workflow "Comentario de la noche"
-- del repo entrenador (.github/workflows/comentario-noche.yml). El comentario sale
-- en uno o dos minutos. El workflow programado de la noche sigue de respaldo
-- (sesiones sin diario o si falla el aviso); no se comenta dos veces el mismo día.
--
-- Antes de ejecutar este archivo, una vez, guarda en Vault el token de GitHub
-- (fine-grained, solo el repo entrenador, permiso Actions: Read and write):
--   select vault.create_secret('<token de GitHub>', 'github_dispatch_token');
-- Para cambiarlo más adelante:
--   select vault.update_secret(id, '<token nuevo>') from vault.secrets where name = 'github_dispatch_token';
--
-- Prueba (lanza el workflow en modo prueba, sin publicar nada):
--   select public.coach_github_dispatch_send(true);
-- y mira en GitHub → entrenador → Actions que aparece una ejecución nueva.

create extension if not exists pg_net;

create or replace function public.coach_github_dispatch_send(p_prueba boolean default false)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  tok text;
begin
  select decrypted_secret into tok
  from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if tok is null then
    raise warning 'Falta el secreto github_dispatch_token en Vault';
    return null;
  end if;
  return net.http_post(
    url := 'https://api.github.com/repos/Rodrigo-HM/entrenador/actions/workflows/comentario-noche.yml/dispatches',
    body := jsonb_build_object('ref', 'main',
                               'inputs', jsonb_build_object('prueba', case when p_prueba then 'true' else 'false' end)),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'iron-log',
      'Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );
end;
$$;

create or replace function public.coach_github_dispatch() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Solo para quien tiene entrenador y con una sesión que tenga ejercicios.
  if not exists (select 1 from coach_access where user_id = new.user_id) then
    return new;
  end if;
  if new.exercises is null or jsonb_typeof(new.exercises::jsonb) <> 'array'
     or jsonb_array_length(new.exercises::jsonb) = 0 then
    return new;
  end if;
  perform public.coach_github_dispatch_send(false);
  return new;
exception when others then
  -- Un fallo del aviso nunca debe impedir guardar la sesión.
  raise warning 'coach_github_dispatch: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.coach_github_dispatch_send(boolean) from public, anon, authenticated;
revoke all on function public.coach_github_dispatch() from public, anon, authenticated;

drop trigger if exists coach_github_dispatch_insert on public.sessions;
create trigger coach_github_dispatch_insert
  after insert on public.sessions
  for each row
  when (new.checkin is not null)
  execute function public.coach_github_dispatch();

drop trigger if exists coach_github_dispatch_checkin on public.sessions;
create trigger coach_github_dispatch_checkin
  after update of checkin on public.sessions
  for each row
  when (old.checkin is null and new.checkin is not null)
  execute function public.coach_github_dispatch();
