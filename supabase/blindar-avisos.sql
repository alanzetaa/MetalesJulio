-- Blindar los avisos por mail (28/12/2026). Ver reglas.md, "Avisos por mail
-- blindados".
--
-- Las 3 Edge Functions de aviso (notificar-mensaje, notificar-denuncia,
-- notificar-consulta) se pueden llamar desde afuera: la clave pública del
-- sitio alcanza. Desde la v2, cada función vuelve a leer la fila de la base
-- por su id y la marca en avisado_at antes de mandar el mail; si ya estaba
-- marcada, no manda nada. Así nadie puede repetir un aviso a mano ni
-- inventar uno.
--
-- Orden: correr ESTE archivo primero (SQL Editor > New query > pegar > Run) y
-- recién después pegar las 3 funciones nuevas. Las funciones viejas siguen
-- andando igual con la columna nueva (no la usan); las nuevas sin la columna
-- no mandan nada.
--
-- Se puede volver a correr entero sin romper nada.

-- 1) La marca de "ya se avisó". La pone solo la Edge Function (con la
--    service_role key). Los miembros no la pueden cambiar: en mensajes y
--    consultas_admin solo pueden modificar leido_at (permiso por columna) y
--    en denuncias no hay ninguna política de update.
alter table public.mensajes add column if not exists avisado_at timestamptz;
alter table public.denuncias add column if not exists avisado_at timestamptz;
alter table public.consultas_admin add column if not exists avisado_at timestamptz;

-- 2) Al crear la fila, la marca siempre arranca vacía: si alguien la mandara
--    ya cargada (por la API), apagaría el aviso de su propio mensaje.
create or replace function public.limpiar_avisado_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.avisado_at := null;
  return new;
end;
$$;

revoke all on function public.limpiar_avisado_at() from public, anon, authenticated;

drop trigger if exists trigger_limpiar_avisado_at on public.mensajes;
create trigger trigger_limpiar_avisado_at
  before insert on public.mensajes
  for each row execute function public.limpiar_avisado_at();

drop trigger if exists trigger_limpiar_avisado_at on public.denuncias;
create trigger trigger_limpiar_avisado_at
  before insert on public.denuncias
  for each row execute function public.limpiar_avisado_at();

drop trigger if exists trigger_limpiar_avisado_at on public.consultas_admin;
create trigger trigger_limpiar_avisado_at
  before insert on public.consultas_admin
  for each row execute function public.limpiar_avisado_at();

-- 3) Control (solo lee): las 3 columnas y los 3 triggers tienen que dar "bien".
select 'columna avisado_at en ' || t.tabla as control,
       case when exists (
         select 1 from information_schema.columns c
         where c.table_schema = 'public' and c.table_name = t.tabla and c.column_name = 'avisado_at'
       ) then 'bien' else 'PROBLEMA' end as resultado
from (values ('mensajes'), ('denuncias'), ('consultas_admin')) as t(tabla)
union all
select 'trigger que la limpia en ' || t.tabla,
       case when exists (
         select 1 from pg_trigger g
         where g.tgrelid = ('public.' || t.tabla)::regclass and g.tgname = 'trigger_limpiar_avisado_at' and not g.tgisinternal
       ) then 'bien' else 'PROBLEMA' end
from (values ('mensajes'), ('denuncias'), ('consultas_admin')) as t(tabla);
