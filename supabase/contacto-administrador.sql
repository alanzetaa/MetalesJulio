-- "Contactá a un administrador": consultas con fotos de los miembros a HQ
-- Metales. Ver reglas.md, "Contactá a un administrador".
--
-- Cómo se instala (después de comunidad-abierta.sql):
--   1. Supabase Dashboard > Edge Functions > "New function", con el nombre
--      notificar-consulta, pegando tal cual
--      supabase/functions/notificar-consulta/index.ts (usa el mismo secret
--      RESEND_API_KEY que las otras: no hay que cargar nada).
--   2. SQL Editor > New query > pegar este archivo completo > Run.
-- Va todo dentro de una transacción: si algo falla, no queda nada a medias
-- (la base vuelve a estar exactamente como antes). Se puede volver a correr
-- sin romper nada.
--
-- Lo mismo está también en supabase-schema.sql (para que una corrida completa
-- de ese archivo deje la base igual).
--
-- Qué hace:
--   1. Crea la tabla consultas_admin: la charla de cada miembro con "el
--      administrador". No toca la tabla de mensajes ni sus reglas.
--      Solo escribe quien tiene cuenta y perfil (así se sabe quién escribe).
--      Hasta 2 fotos por mensaje (las mismas que deja subir una publicación),
--      con el filtro de lenguaje ofensivo de siempre y un tope de 4 consultas
--      cada 24 horas por persona.
--   2. Crea la carpeta de fotos "consultas-fotos", PRIVADA (a diferencia de
--      las fotos de publicaciones): cada foto la ven solo la persona que
--      escribió y HQ Metales. Hasta 5MB por foto y solo imágenes.
--   3. Crea las dos funciones de HQ: ver todas las consultas y contestarlas.
--      Solo responden a súper admins.
--   4. Crea el aviso por mail, copiando el de las denuncias (mismas casillas:
--      la de cada súper admin). Al revés, cuando HQ contesta, le avisa a la
--      persona igual que con un mensaje nuevo.

begin;

-- Si alguna tabla está ocupada, que espere como mucho 5 segundos y corte (sin
-- cambiar nada) en lugar de dejar el sitio esperando. Si pasa, volver a
-- correrlo en un rato.
set local lock_timeout = '5s';

-- 0) Chequeo previo: si la base no tiene lo que este archivo espera, se corta
-- acá con un mensaje claro y no se cambia nada.
do $$
declare
  faltan text[] := '{}';
begin
  if to_regprocedure('public.es_super_admin()') is null then faltan := array_append(faltan, 'la función es_super_admin'); end if;
  if to_regprocedure('public.contiene_insulto(text)') is null then faltan := array_append(faltan, 'la función contiene_insulto'); end if;
  if to_regclass('public.profiles') is null then faltan := array_append(faltan, 'la tabla profiles'); end if;
  if to_regclass('public.denuncias') is null then faltan := array_append(faltan, 'la tabla denuncias'); end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'suspendido_hasta'
  ) then
    faltan := array_append(faltan, 'la columna profiles.suspendido_hasta');
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types'
  ) then
    faltan := array_append(faltan, 'los topes de tamaño y tipo de las carpetas de fotos (storage.buckets)');
  end if;
  -- El aviso por mail se arma copiando el de las denuncias (ver el punto 4).
  if to_regclass('public.denuncias') is not null and not exists (
    select 1 from pg_trigger t
    where t.tgrelid = to_regclass('public.denuncias') and not t.tgisinternal
      and pg_get_triggerdef(t.oid) like '%/functions/v1/notificar-denuncia%'
  ) then
    faltan := array_append(faltan, 'el aviso por mail de las denuncias (para copiarlo)');
  end if;
  if cardinality(faltan) > 0 then
    raise exception 'No se cambió nada: falta %.', array_to_string(faltan, ', ');
  end if;
end $$;

-- 1) La charla con el administrador.
-- Una fila por mensaje. usuario_id es SIEMPRE el miembro de la charla (haya
-- escrito él o le haya contestado HQ); de_admin dice quién escribió. Cada
-- miembro tiene una sola charla con el administrador.
create table if not exists public.consultas_admin (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users (id) on delete cascade,
  de_admin boolean not null default false,
  cuerpo text not null,
  foto_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  leido_at timestamptz
);

create index if not exists consultas_admin_usuario_idx on public.consultas_admin (usuario_id, created_at);

alter table public.consultas_admin enable row level security;

-- Cada miembro ve solo su charla. HQ Metales la ve por admin_listar_consultas().
drop policy if exists "select_consulta_propia" on public.consultas_admin;
create policy "select_consulta_propia"
  on public.consultas_admin for select
  to authenticated
  using (auth.uid() = usuario_id);

-- Escribir: solo en nombre propio, nunca como administrador, con perfil (así
-- se sabe quién escribe), sin estar suspendido y sin lenguaje ofensivo. A
-- diferencia de los mensajes, no pide haber aceptado los Términos: es el
-- canal para consultar justamente eso, o cualquier problema.
drop policy if exists "insert_consulta_propia" on public.consultas_admin;
create policy "insert_consulta_propia"
  on public.consultas_admin for insert
  to authenticated
  with check (
    auth.uid() = usuario_id
    and not de_admin
    and not public.contiene_insulto(cuerpo)
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (p.suspendido_hasta is null or p.suspendido_hasta <= now())
    )
  );

-- Marcar como leídas las respuestas de HQ: solo esa columna (no se puede
-- reescribir ningún mensaje), y solo en la charla propia.
drop policy if exists "marcar_leida_consulta" on public.consultas_admin;
create policy "marcar_leida_consulta"
  on public.consultas_admin for update
  to authenticated
  using (auth.uid() = usuario_id and de_admin)
  with check (auth.uid() = usuario_id and de_admin);

revoke all on public.consultas_admin from anon, authenticated;
grant select, insert on public.consultas_admin to authenticated;
grant update (leido_at) on public.consultas_admin to authenticated;

-- Controles de cada mensaje nuevo (de la persona o de HQ):
--   - La fecha la pone la base, y un mensaje nuevo nunca llega "leído".
--   - Texto obligatorio, de hasta 5.000 letras (mismo tope que los mensajes).
--   - Hasta 2 fotos, todas de la carpeta de esa persona en consultas-fotos.
--   - Como mucho 4 consultas cada 24 horas por persona (las respuestas de
--     HQ no cuentan), para que nadie llene la carpeta de fotos ni la casilla
--     de HQ a propósito.
create or replace function public.controlar_consulta_admin()
returns trigger
language plpgsql
as $$
declare
  v_recientes integer;
begin
  new.created_at := now();
  new.leido_at := null;
  new.foto_paths := coalesce(new.foto_paths, '{}');

  if new.cuerpo is null or btrim(new.cuerpo) = '' then
    raise exception 'Escribí tu consulta.';
  end if;
  if char_length(new.cuerpo) > 5000 then
    raise exception 'El texto es demasiado largo.';
  end if;

  -- Van en "if" separados: array_position no acepta listas de 2 dimensiones.
  if array_ndims(new.foto_paths) > 1 then
    raise exception 'Las fotos no son válidas.';
  end if;
  if array_position(new.foto_paths, null) is not null then
    raise exception 'Las fotos no son válidas.';
  end if;
  if cardinality(new.foto_paths) > 2 then
    raise exception 'Se pueden mandar hasta 2 fotos por mensaje.';
  end if;
  if exists (
    select 1 from unnest(new.foto_paths) as f(p)
    where char_length(f.p) > 500
      or f.p !~ ('^' || new.usuario_id::text || '/[^/]+$')
  ) then
    raise exception 'Las fotos no son válidas.';
  end if;

  if not new.de_admin then
    select count(*) into v_recientes
    from public.consultas_admin c
    where c.usuario_id = new.usuario_id
      and not c.de_admin
      and c.created_at > now() - interval '24 hours';
    if v_recientes >= 4 then
      raise exception 'Llegaste al límite de 4 consultas en 24 horas. Esperá la respuesta del equipo o probá más tarde.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trigger_controlar_consulta_admin on public.consultas_admin;
create trigger trigger_controlar_consulta_admin
  before insert on public.consultas_admin
  for each row execute function public.controlar_consulta_admin();

-- 2) Fotos de las consultas: carpeta PRIVADA. Se ven con un link firmado que
-- vence a la hora, y solo lo pueden pedir la persona (su carpeta) y HQ.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('consultas-fotos', 'consultas-fotos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ¿La usa algún mensaje? Es security definer porque cada uno solo ve su
-- propia charla, y HQ tiene que poder contestar sin que se le borre nada que
-- ya esté en un mensaje. Solo responde sí o no.
create or replace function public.foto_consulta_en_uso(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.consultas_admin c where p_path = any(c.foto_paths));
$$;

revoke all on function public.foto_consulta_en_uso(text) from public, anon;
grant execute on function public.foto_consulta_en_uso(text) to authenticated;

-- Subir: cada persona en su carpeta ({user_id}/foto); HQ, en la carpeta de
-- la persona a la que le contesta. Un solo nivel de carpeta.
drop policy if exists "consultas_insert_foto" on storage.objects;
create policy "consultas_insert_foto" on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'consultas-fotos'
    and array_length(storage.foldername(name), 1) = 1
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_super_admin())
  );

-- Ver (pedir el link firmado): la persona, su carpeta; HQ, todas.
drop policy if exists "consultas_select_foto" on storage.objects;
create policy "consultas_select_foto" on storage.objects for select
  to authenticated
  using (
    bucket_id = 'consultas-fotos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_super_admin())
  );

-- Borrar: solo una foto que no quedó en ningún mensaje (la que se subió
-- justo antes de un envío que falló). Lo que ya se mandó no se borra.
drop policy if exists "consultas_delete_foto" on storage.objects;
create policy "consultas_delete_foto" on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'consultas-fotos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_super_admin())
    and not public.foto_consulta_en_uso(name)
  );

-- 3) HQ Metales: todas las consultas (para la tabla "Mensajes de la
-- comunidad") y la respuesta. El nombre va completo, como en el resto de HQ.
-- Si a alguien le borraron el perfil, su charla sigue apareciendo (sin nombre).
create or replace function public.admin_listar_consultas()
returns table (
  id uuid,
  created_at timestamptz,
  usuario_id uuid,
  usuario_nombre text,
  usuario_apellido text,
  de_admin boolean,
  cuerpo text,
  foto_paths text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.created_at, c.usuario_id, p.nombre, p.apellido, c.de_admin, c.cuerpo, c.foto_paths
  from public.consultas_admin c
  left join public.profiles p on p.id = c.usuario_id
  where public.es_super_admin()
  order by c.created_at desc;
$$;

revoke all on function public.admin_listar_consultas() from public, anon;
grant execute on function public.admin_listar_consultas() to authenticated;

-- Contestar: solo a quien ya escribió (HQ no le escribe de la nada a nadie
-- por acá). Los controles de la tabla (texto, fotos de su carpeta) rigen
-- igual.
create or replace function public.admin_responder_consulta(p_usuario uuid, p_cuerpo text, p_foto_paths text[] default '{}')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado.';
  end if;
  if not exists (select 1 from public.consultas_admin c where c.usuario_id = p_usuario and not c.de_admin) then
    raise exception 'Esa persona no le escribió al administrador.';
  end if;
  insert into public.consultas_admin (usuario_id, de_admin, cuerpo, foto_paths)
  values (p_usuario, true, p_cuerpo, coalesce(p_foto_paths, '{}'));
end;
$$;

revoke all on function public.admin_responder_consulta(uuid, text, text[]) from public, anon;
grant execute on function public.admin_responder_consulta(uuid, text, text[]) to authenticated;

-- 4) Aviso por mail (Edge Function notificar-consulta). El trigger se arma
-- copiando el de las denuncias, que ya funciona (mismo método que se usó para
-- las denuncias, ver reglas.md): así la dirección y la clave del pedido no
-- quedan escritas en ningún archivo. Si ya está, no se toca.
do $$
declare
  v_def text;
  v_nueva text;
begin
  if exists (
    select 1 from pg_trigger t
    where t.tgrelid = 'public.consultas_admin'::regclass and not t.tgisinternal
      and pg_get_triggerdef(t.oid) like '%/functions/v1/notificar-consulta%'
  ) then
    return;
  end if;

  select pg_get_triggerdef(t.oid) into v_def
  from pg_trigger t
  where t.tgrelid = 'public.denuncias'::regclass and not t.tgisinternal
    and pg_get_triggerdef(t.oid) like '%/functions/v1/notificar-denuncia%'
  order by t.tgname
  limit 1;

  v_nueva := regexp_replace(v_def, '^CREATE TRIGGER ("[^"]+"|\S+) ', 'CREATE TRIGGER "notificar-consulta" ');
  v_nueva := replace(v_nueva, ' ON public.denuncias ', ' ON public.consultas_admin ');
  v_nueva := replace(v_nueva, '/functions/v1/notificar-denuncia', '/functions/v1/notificar-consulta');

  if v_nueva is null
    or v_nueva not like 'CREATE TRIGGER "notificar-consulta" %'
    or v_nueva not like '% ON public.consultas_admin %'
    or v_nueva not like '%/functions/v1/notificar-consulta%'
    or v_nueva like '%denuncia%'
  then
    raise exception 'No se cambió nada: no se pudo armar el aviso por mail de las consultas.';
  end if;

  execute v_nueva;
end $$;

commit;
