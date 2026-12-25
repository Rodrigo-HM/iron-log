-- ─── Seguridad y cuentas nuevas ───────────────────────────────────────────
-- 1. Las cuentas nuevas empiezan sin peso (no cambia ningún peso guardado).
-- 2. Repasa lo que podría dejar datos a la vista: todo debe decir BIEN.
-- Se puede ejecutar varias veces.
alter table public.settings
  alter column body_weight drop default,
  alter column body_weight drop not null;

select 'Peso por defecto quitado' as comprobacion,
  case when bool_and(column_default is null and is_nullable = 'YES') then 'BIEN' else 'MAL' end as resultado
from information_schema.columns
where table_schema = 'public' and table_name = 'settings' and column_name = 'body_weight'
union all
select 'Tablas sin protección por usuario (RLS)', coalesce('MAL: ' || string_agg(relname, ', '), 'BIEN')
from pg_class
where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity
union all
select 'Vistas que se saltan la protección', coalesce('MAL: ' || string_agg(relname, ', '), 'BIEN')
from pg_class
where relnamespace = 'public'::regnamespace
  and (relkind = 'm' or (relkind = 'v' and not coalesce(reloptions::text ~* 'security_invoker=(true|on|1)', false)))
  and (has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select'))
union all
select 'Reglas abiertas a todo el mundo', coalesce('MAL: ' || string_agg(tablename || ' (' || policyname || ')', ', '), 'BIEN')
from pg_policies
where schemaname = 'public' and permissive = 'PERMISSIVE' and (btrim(qual, '() ') = 'true' or btrim(with_check, '() ') = 'true')
union all
-- Las del entrenador piden su token y las de invitar, compartir, el Club y borrar la cuenta miran quién llama; cualquier otra con permisos de administrador sobra.
select 'Funciones con permisos de administrador a la vista', coalesce('REVISAR: ' || string_agg(proname, ', '), 'BIEN')
from pg_proc
where pronamespace = 'public'::regnamespace and prosecdef and prorettype <> 'trigger'::regtype
  and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))
  and proname not in ('coach_sessions', 'coach_post_message', 'coach_messages_list', 'coach_close_proposal',
                      'coach_routines', 'coach_update_routine_days',
                      'has_coach', 'coach_chat_list', 'coach_chat_answer',
                      'can_invite', 'create_invite', 'list_invites', 'cancel_invite', 'claim_invite', 'invite_usage',
                      'share_routine', 'shared_routine',
                      'club_me', 'club_save', 'club_delete', 'club_list', 'club_peek', 'club_ask', 'club_accept',
                      'club_remove', 'club_block', 'club_block_list', 'club_unblock',
                      'club_publish', 'club_post_of', 'club_unpublish', 'club_feed', 'club_like',
                      'club_report', 'club_report_list', 'club_report_close',
                      'delete_account')
union all
select 'Funciones de administrador sin ruta fija', coalesce('REVISAR: ' || string_agg(proname, ', '), 'BIEN')
from pg_proc
where pronamespace = 'public'::regnamespace and prosecdef and coalesce(proconfig::text, '') not like '%search_path%';
