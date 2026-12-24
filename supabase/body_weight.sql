-- ─── Cuentas nuevas sin peso inventado ────────────────────────────────────
-- La app ya no pone un peso por defecto; esto quita el que pudiera poner la
-- tabla. No cambia ningún peso guardado. Se puede ejecutar varias veces.
alter table public.settings
  alter column body_weight drop default,
  alter column body_weight drop not null;
