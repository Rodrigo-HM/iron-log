-- ─── Perfil: historial de peso, objetivo de peso y marcas ─────────────────
-- Una columna en `settings`, con la misma protección que ya tiene la tabla.
-- Se puede ejecutar varias veces sin romper nada.
alter table public.settings add column if not exists profile jsonb not null default '{}'::jsonb;
