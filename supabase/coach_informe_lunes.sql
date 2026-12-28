-- Informe del lunes del entrenador, a su hora.
--
-- Los horarios de GitHub Actions llegan con horas de retraso o no llegan (el 28/12/2026
-- no salió ninguno de los dos intentos en toda la mañana). Aquí es Supabase quien lanza
-- el workflow "Informe del lunes" del repo entrenador (.github/workflows/informe-lunes.yml).
-- El horario de GitHub sigue de respaldo: si el informe de la semana ya está, no hace nada.
--
-- Usa el mismo token que coach_aviso_github.sql (secreto github_dispatch_token, en Vault).
--
-- Prueba (hace el informe entero sin publicar nada):
--   select public.coach_informe_lunes(true);
-- Para quitarlo:
--   select cron.unschedule(jobid) from cron.job where jobname like 'coach-informe-lunes%';

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.coach_informe_lunes(p_prueba boolean default false)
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
    url := 'https://api.github.com/repos/Rodrigo-HM/entrenador/actions/workflows/informe-lunes.yml/dispatches',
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

revoke all on function public.coach_informe_lunes(boolean) from public, anon, authenticated;

-- Lunes a las 7:17 en invierno (8:17 en verano; la hora de aquí es UTC) y, por si fallara, dos horas después.
select cron.unschedule(jobid) from cron.job where jobname like 'coach-informe-lunes%';
select cron.schedule('coach-informe-lunes', '17 6 * * 1', 'select public.coach_informe_lunes()');
select cron.schedule('coach-informe-lunes-2', '17 8 * * 1', 'select public.coach_informe_lunes()');
