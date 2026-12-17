-- Foto del ticket guardada junto al gasto. Reusa el bucket privado «evidence» de los pagos manuales
-- (mismas políticas de Storage). Solo agrega una columna opcional: Android no la lee ni se rompe.

alter table public.transactions add column evidence_path text;

-- Las políticas de Storage exigen la carpeta <hogar>/<dueño>/; aquí se exige lo mismo al gasto.
alter table public.transactions add constraint tx_evidence_prefix check (
  evidence_path is null
  or evidence_path like household_id::text || '/' || owner_id::text || '/%'
);
