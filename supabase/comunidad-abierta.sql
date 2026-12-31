-- Comunidad abierta a visitantes sin cuenta + estadísticas de visitas en HQ.
-- Ver reglas.md, "Comunidad abierta" y "Estadísticas de visitas".
--
-- Cómo se instala: Supabase Dashboard > SQL Editor > New query > pegar este
-- archivo completo > Run. Va todo dentro de una transacción: si algo falla,
-- no queda nada a medias (la base vuelve a estar exactamente como antes).
-- Se puede volver a correr sin romper nada.
--
-- Lo mismo está también en supabase-schema.sql (para que una corrida
-- completa de ese archivo deje la base igual). Este archivo existe para no
-- tener que volver a correr el esquema entero en producción.
--
-- Qué hace:
--   1. Vistas de miembros: saca whatsapp, instagram y contacto_email de
--      comunidad_publicaciones (seguían viajando por la API a cualquier
--      cuenta), deja del apellido solo la inicial (la regla de siempre, ahora
--      también en la base) y las deja de solo lectura. perfil_publico se podía
--      modificar a través de la API: con eso cualquier cuenta podía cambiar o
--      borrar perfiles ajenos, y hasta quedarse con el perfil de otra persona
--      y leer su DNI, mail, celular y dirección (lo urgente de esto ya se
--      arregló en producción el 27/12/2026; correrlo de nuevo no rompe nada).
--   2. Cierra trampas que la comunidad abierta vuelve más visibles: que
--      alguien suspendido se saque la suspensión solo, y que alguien le cambie
--      la fecha a una publicación vieja para que vuelva a salir arriba. Además
--      ya no se puede listar sin cuenta las carpetas de fotos. Las fechas (de
--      alta y de aceptación de los Términos) las pone la base, cada
--      publicación usa solo fotos propias y válidas (hasta 3), y los textos
--      tienen un tope de largo.
--   3. Términos y Condiciones: no cambia lo que se pide. Por decisión del
--      dueño nadie tiene que volver a aceptarlos: publicar, escribir y
--      denunciar siguen pidiendo la versión 2, como hasta ahora (el texto
--      nuevo lo aceptan quienes completen el perfil desde ahora).
--   4. Crea dos vistas de solo lectura para visitantes sin cuenta: las
--      publicaciones y el perfil público de quien publicó. Sin DNI, CUIT,
--      emails, teléfonos, Instagram ni dirección; del apellido, solo la
--      inicial. Se ven las mismas publicaciones que ve un miembro.
--   5. Crea el registro de visitas (tabla + función para anotar), con frenos
--      para que no se pueda llenar la base a propósito, y que se borra solo a
--      los 120 días.
--   6. Crea admin_estadisticas(), lo que lee la sección "Estadísticas" de HQ
--      Metales. Solo responde a súper admins.
--   7. A otra persona solo se llega por una publicación (decisión del dueño,
--      27/12/2026; va en las secciones 1, 2 y 3): el perfil de quien no tiene
--      publicaciones no lo ve nadie (solo HQ Metales), cada cuenta lee solo
--      sus propios me gusta (los totales siguen igual), y un mensaje tiene que
--      ser sobre una publicación de quien lo recibe, o la respuesta a quien
--      escribió primero.

begin;

-- Si alguna tabla está ocupada, que espere como mucho 5 segundos y corte (sin
-- cambiar nada) en lugar de dejar el sitio esperando. Si pasa, volver a
-- correrlo en un rato.
set local lock_timeout = '5s';

-- 0) Chequeo previo: si la base no tiene lo que este archivo espera, se corta
-- acá con un mensaje claro y no se cambia nada.
do $$
declare
  faltan text;
begin
  select string_agg(x.tabla || '.' || x.columna, ', ') into faltan
  from (values
    ('profiles', 'id'), ('profiles', 'nombre'), ('profiles', 'apellido'),
    ('profiles', 'provincia'), ('profiles', 'ciudad'), ('profiles', 'descripcion'),
    ('profiles', 'ubicacion'), ('profiles', 'whatsapp'), ('profiles', 'instagram'),
    ('profiles', 'contacto_email'),
    ('profiles', 'suspendido_hasta'), ('profiles', 'created_at'),
    ('profiles', 'terminos_version_aceptada'), ('profiles', 'terminos_aceptados_at'),
    ('publicaciones', 'id'), ('publicaciones', 'user_id'), ('publicaciones', 'titulo'),
    ('publicaciones', 'categoria'), ('publicaciones', 'descripcion'), ('publicaciones', 'tipo'),
    ('publicaciones', 'created_at'), ('publicaciones', 'deleted_at'), ('publicaciones', 'foto_paths'),
    ('publicacion_likes', 'publicacion_id'), ('publicacion_likes', 'created_at'),
    ('publicaciones_guardadas', 'publicacion_id'), ('publicaciones_guardadas', 'created_at'),
    ('mensajes', 'publicacion_id'), ('mensajes', 'remitente_id'), ('mensajes', 'destinatario_id'),
    ('mensajes', 'cuerpo'), ('mensajes', 'created_at'),
    ('denuncias', 'publicacion_id'), ('denuncias', 'denunciante_id'), ('denuncias', 'denunciado_id'),
    ('denuncias', 'comentario'), ('denuncias', 'created_at'),
    ('super_admins', 'user_id')
  ) as x(tabla, columna)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = x.tabla and c.column_name = x.columna
  );
  if faltan is not null then
    raise exception 'Falta en la base: %. No se cambió nada.', faltan;
  end if;
  -- Los textos con tope de largo (sección 2) tienen que ser de tipo texto. Si
  -- no, el control no fallaría acá sino recién al guardar, y trabaría el sitio.
  select string_agg(x.tabla || '.' || x.columna, ', ') into faltan
  from (values
    ('publicaciones', 'titulo'), ('publicaciones', 'categoria'), ('publicaciones', 'descripcion'),
    ('mensajes', 'cuerpo'), ('denuncias', 'comentario'),
    ('profiles', 'nombre'), ('profiles', 'apellido'), ('profiles', 'descripcion'),
    ('profiles', 'ciudad'), ('profiles', 'provincia'), ('profiles', 'ubicacion'),
    ('profiles', 'whatsapp'), ('profiles', 'instagram'), ('profiles', 'contacto_email')
  ) as x(tabla, columna)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = x.tabla and c.column_name = x.columna
      and c.data_type in ('text', 'character varying')
  );
  if faltan is not null then
    raise exception 'No son de tipo texto en la base: %. No se cambió nada.', faltan;
  end if;
  if to_regprocedure('public.es_super_admin()') is null then
    raise exception 'Falta la función public.es_super_admin(). No se cambió nada.';
  end if;
  if to_regprocedure('public.contiene_insulto(text)') is null then
    raise exception 'Falta la función public.contiene_insulto(text). No se cambió nada.';
  end if;
  if to_regclass('public.mensajes_detalle') is null or to_regclass('public.publicaciones_likes_count') is null then
    raise exception 'Faltan las vistas mensajes_detalle / publicaciones_likes_count. No se cambió nada.';
  end if;
  if to_regclass('storage.objects') is null then
    raise exception 'Falta storage.objects. No se cambió nada.';
  end if;
  if to_regclass('public.visitas_eventos') is not null and not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'visitas_eventos' and c.column_name = 'es_equipo'
  ) then
    raise exception 'Ya existe una tabla public.visitas_eventos de una prueba anterior, con otra forma. Hay que borrarla antes. No se cambió nada.';
  end if;
  -- La forma vieja asociaba las visitas a cuentas (columna user_id), y
  -- "create table if not exists" la dejaría como está.
  if to_regclass('public.visitas_eventos') is not null and exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'visitas_eventos' and c.column_name = 'user_id'
  ) then
    raise exception 'Ya existe una tabla public.visitas_eventos de una prueba anterior, que asocia las visitas a cuentas (columna user_id). Hay que borrarla antes. No se cambió nada.';
  end if;
end $$;

-- 1) Vistas de miembros.
-- Todas de solo lectura: "revoke all" a anon y authenticated, y después solo
-- "select" a authenticated. Supabase le da TODOS los permisos (también
-- insert/update/delete) a cada vista nueva, y una vista de una sola tabla se
-- puede modificar a través de la API: así estaba perfil_publico, y como las
-- vistas corren con los permisos de su dueño, eso salteaba la seguridad de
-- profiles.

-- comunidad_publicaciones: mismas columnas y mismo orden que antes, salvo
-- whatsapp/instagram/contacto_email. Se dropea y se recrea porque Postgres no
-- deja sacar columnas con "create or replace". Si alguna otra cosa dependiera
-- de esta vista, el drop falla y la transacción entera se deshace.
drop view if exists public.comunidad_publicaciones;
create view public.comunidad_publicaciones as
  select
    pub.id,
    pub.titulo,
    pub.categoria,
    pub.descripcion,
    pub.tipo,
    pub.created_at,
    prof.id as autor_id,
    prof.nombre,
    left(btrim(prof.apellido), 1) as apellido,
    prof.provincia,
    prof.ciudad,
    pub.foto_paths,
    (select count(*) from public.publicacion_likes pl where pl.publicacion_id = pub.id) as likes_count
  from public.publicaciones pub
  join public.profiles prof on prof.id = pub.user_id
  where pub.deleted_at is null
    and (prof.suspendido_hasta is null or prof.suspendido_hasta < now());

revoke all on public.comunidad_publicaciones from anon, authenticated;
grant select on public.comunidad_publicaciones to authenticated;

-- A otra persona solo se llega por una publicación (decisión del dueño,
-- 27/12/2026): el perfil de quien no tiene ninguna publicación a la vista no
-- lo ve nadie con cuenta, igual que sin cuenta. Solo HQ Metales ve a todos.
drop view if exists public.perfil_publico;
create view public.perfil_publico as
  select
    p.id,
    p.nombre,
    left(btrim(p.apellido), 1) as apellido,
    p.provincia,
    p.ciudad,
    p.descripcion,
    p.created_at
  from public.profiles p
  where (p.suspendido_hasta is null or p.suspendido_hasta < now())
    and exists (
      select 1 from public.publicaciones pub
      where pub.user_id = p.id and pub.deleted_at is null
    );

revoke all on public.perfil_publico from anon, authenticated;
grant select on public.perfil_publico to authenticated;

-- Estas dos no se pueden modificar a través de la API (tienen join o
-- agregados), pero igual quedan de solo lectura, por las dudas.
revoke all on public.mensajes_detalle from anon, authenticated;
grant select on public.mensajes_detalle to authenticated;
revoke all on public.publicaciones_likes_count from anon, authenticated;
grant select on public.publicaciones_likes_count to authenticated;

-- 2) Trampas que se cierran.

-- La suspensión solo la cambia HQ Metales (admin_suspender_usuario). Antes,
-- quien estaba suspendido podía sacársela solo actualizando su propia fila
-- de profiles por la API. Desde el SQL Editor (sin usuario) se puede igual.
create or replace function public.proteger_suspension()
returns trigger
language plpgsql
as $$
begin
  if new.suspendido_hasta is distinct from old.suspendido_hasta
     and auth.uid() is not null
     and not public.es_super_admin() then
    raise exception 'La suspensión solo la puede cambiar HQ Metales.';
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_proteger_suspension on public.profiles;
create trigger trigger_proteger_suspension
  before update on public.profiles
  for each row execute function public.proteger_suspension();

-- Igual que antes (20 minutos para editar título/rubro/descripción/tipo y el
-- filtro de insultos), más: la fecha de creación no se puede cambiar. Con eso
-- alguien podía hacer que una publicación vieja volviera a salir arriba del
-- feed y reabrir los 20 minutos de edición.
create or replace function public.limitar_edicion_publicacion()
returns trigger
language plpgsql
as $$
begin
  if new.created_at is distinct from old.created_at and auth.uid() is not null then
    raise exception 'No se puede cambiar la fecha de una publicación.';
  end if;
  if (new.titulo is distinct from old.titulo
      or new.categoria is distinct from old.categoria
      or new.descripcion is distinct from old.descripcion
      or new.tipo is distinct from old.tipo)
  then
    if old.created_at <= now() - interval '20 minutes' then
      raise exception 'Ya pasaron los 20 minutos: no se puede editar el título, rubro, descripción o tipo de esta publicación.';
    end if;
    if public.contiene_insulto(new.titulo) or public.contiene_insulto(new.descripcion) then
      raise exception 'El título o la descripción contienen lenguaje que no está permitido.';
    end if;
  end if;
  return new;
end;
$$;

-- Fotos: el bucket es público, así que las fotos se siguen viendo por su
-- dirección como siempre (eso no pasa por esta policy). Lo que cambia es que
-- ya nadie puede LISTAR carpetas ajenas: antes, sin cuenta, se podía listar el
-- bucket entero (todas las carpetas, que son ids de usuario, y las fotos de
-- publicaciones borradas). Cada persona sigue pudiendo ver la suya (hace falta
-- para borrar o reemplazar sus fotos).
drop policy if exists "select_fotos_publicaciones" on storage.objects;
create policy "select_fotos_publicaciones" on storage.objects for select
  to authenticated
  using (
    bucket_id = 'publicaciones-fotos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Los mensajes muestran el apellido solo con la inicial, igual que el resto
-- de la comunidad. Antes esta vista devolvía el apellido completo de las dos
-- puntas, y como se le puede escribir a cualquier miembro, alcanzaba con
-- mandar un mensaje para leer el apellido completo de cualquiera. HQ Metales
-- sigue viendo el apellido completo (admin_listar_mensajes).
create or replace view public.mensajes_detalle as
  select
    m.id, m.publicacion_id, m.remitente_id, m.destinatario_id, m.cuerpo, m.created_at, m.leido_at,
    pub.titulo as publicacion_titulo,
    rem.nombre as remitente_nombre, left(btrim(rem.apellido), 1) as remitente_apellido,
    dest.nombre as destinatario_nombre, left(btrim(dest.apellido), 1) as destinatario_apellido,
    pub.user_id as publicacion_autor_id
  from public.mensajes m
  join public.publicaciones pub on pub.id = m.publicacion_id
  join public.profiles rem on rem.id = m.remitente_id
  join public.profiles dest on dest.id = m.destinatario_id
  where m.remitente_id = auth.uid() or m.destinatario_id = auth.uid();

revoke all on public.mensajes_detalle from anon, authenticated;
grant select on public.mensajes_detalle to authenticated;

-- Las fechas de alta las pone la base, no el navegador. Antes, al crear una
-- publicación, un mensaje, un me gusta, un guardado, una denuncia o el perfil
-- por la API se podía elegir la fecha: una publicación con fecha en el futuro
-- quedaba primera en el feed para siempre (y con los 20 minutos de edición
-- abiertos), con mensajes "viejos" se salteaba el tope de contactos nuevos
-- por hora, y una denuncia con fecha de 1970 quedaba al final de la lista de
-- HQ Metales. En el perfil, además, la fecha de alta ya no se puede cambiar
-- después. Desde el SQL Editor (sin usuario) se puede igual. El nombre del
-- trigger hace que corra antes que trigger_limitar_mensajes_nuevos (van por
-- orden alfabético).
create or replace function public.fijar_fecha_alta()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_at := now();
    elsif new.created_at is distinct from old.created_at then
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_fijar_fecha_alta on public.publicaciones;
create trigger trigger_fijar_fecha_alta
  before insert on public.publicaciones
  for each row execute function public.fijar_fecha_alta();
drop trigger if exists trigger_fijar_fecha_alta on public.mensajes;
create trigger trigger_fijar_fecha_alta
  before insert on public.mensajes
  for each row execute function public.fijar_fecha_alta();
drop trigger if exists trigger_fijar_fecha_alta on public.publicacion_likes;
create trigger trigger_fijar_fecha_alta
  before insert on public.publicacion_likes
  for each row execute function public.fijar_fecha_alta();
drop trigger if exists trigger_fijar_fecha_alta on public.publicaciones_guardadas;
create trigger trigger_fijar_fecha_alta
  before insert on public.publicaciones_guardadas
  for each row execute function public.fijar_fecha_alta();
drop trigger if exists trigger_fijar_fecha_alta on public.denuncias;
create trigger trigger_fijar_fecha_alta
  before insert on public.denuncias
  for each row execute function public.fijar_fecha_alta();
drop trigger if exists trigger_fijar_fecha_alta on public.profiles;
create trigger trigger_fijar_fecha_alta
  before insert or update on public.profiles
  for each row execute function public.fijar_fecha_alta();

-- Términos y Condiciones: la versión aceptada nunca baja, y la fecha de
-- aceptación la pone la base.
--   - Cuando se suba la versión de los Términos, una pestaña que quedó
--     abierta con el sitio anterior podría, al guardar "Mi perfil", volver a
--     dejar la versión vieja a quien ya aceptó la nueva, y dejarlo sin poder
--     publicar ni escribir. No da error (para no trabar el guardado del
--     perfil): simplemente se queda con la versión más alta y su fecha.
--   - El sitio manda la hora del navegador en cada guardado de "Mi perfil", y
--     con eso pisaba la fecha en que la persona aceptó. Ahora la fecha solo
--     cambia al aceptar una versión más nueva (o al crear el perfil
--     aceptándolos), y es la hora de la base.
-- "Mi perfil" guarda con upsert (insert ... on conflict do update): la parte
-- de insert pone la hora de ahora y, si el perfil ya existía, la parte de
-- update vuelve a dejar la fecha que tenía. Desde el SQL Editor (sin
-- usuario) se puede igual.
create or replace function public.no_bajar_terminos()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.terminos_version_aceptada, 0) > 0 then
      new.terminos_aceptados_at := now();
    else
      new.terminos_aceptados_at := null;
    end if;
  elsif coalesce(new.terminos_version_aceptada, 0) < coalesce(old.terminos_version_aceptada, 0) then
    new.terminos_version_aceptada := old.terminos_version_aceptada;
    new.terminos_aceptados_at := old.terminos_aceptados_at;
  elsif coalesce(new.terminos_version_aceptada, 0) = coalesce(old.terminos_version_aceptada, 0) then
    new.terminos_aceptados_at := old.terminos_aceptados_at;
  else
    new.terminos_aceptados_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_no_bajar_terminos on public.profiles;
create trigger trigger_no_bajar_terminos
  before insert or update on public.profiles
  for each row execute function public.no_bajar_terminos();

-- Fotos de cada publicación:
--   - Solo de la carpeta de su autor ("{user_id}/archivo"). Antes se podía
--     armar una publicación con las fotos de otra persona, y ahora se ven sin
--     cuenta.
--   - Una lista simple de nombres, sin vacíos (NULL) ni listas adentro de la
--     lista: antes entraban, y con eso se rompía el feed para todos.
--   - Hasta 3 fotos (el sitio deja subir 2) y nombres de hasta 500 letras.
-- Solo se controla lo que se agrega (fotos nuevas, o más fotos que antes),
-- para no trabar la edición de publicaciones viejas. Desde el SQL Editor (sin
-- usuario) se puede igual.
create or replace function public.controlar_fotos_publicacion()
returns trigger
language plpgsql
as $$
declare
  v_previas text[] := '{}';
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    v_previas := coalesce(old.foto_paths, '{}');
  end if;
  -- Van en "if" separados: array_position no acepta listas de 2 dimensiones.
  if array_ndims(new.foto_paths) > 1 then
    raise exception 'Las fotos de la publicación no son válidas.';
  end if;
  if array_position(new.foto_paths, null) is not null then
    raise exception 'Las fotos de la publicación no son válidas.';
  end if;
  if cardinality(new.foto_paths) > 3 and cardinality(new.foto_paths) > cardinality(v_previas) then
    raise exception 'Las fotos de la publicación no son válidas.';
  end if;
  if exists (
    select 1 from unnest(coalesce(new.foto_paths, '{}'::text[])) as f(p)
    where not (f.p = any(v_previas))
      and char_length(f.p) > 500
  ) then
    raise exception 'Las fotos de la publicación no son válidas.';
  end if;
  if exists (
    select 1 from unnest(coalesce(new.foto_paths, '{}'::text[])) as f(p)
    where not (f.p = any(v_previas))
      and f.p !~ ('^' || new.user_id::text || '/[^/]+$')
  ) then
    raise exception 'Solo se pueden usar fotos propias.';
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_controlar_fotos_publicacion on public.publicaciones;
create trigger trigger_controlar_fotos_publicacion
  before insert or update of foto_paths on public.publicaciones
  for each row execute function public.controlar_fotos_publicacion();

-- Tope de largo de los textos. Antes no había ninguno: con 20 publicaciones
-- de 1 MB cualquiera hacía pesadísimo el feed, que ahora se ve también sin
-- cuenta. Los topes son holgados, bastante más de lo que se escribe en el
-- sitio:
--   publicaciones: título 300, rubro 100, descripción 5.000;
--   mensajes: 5.000;
--   perfil: nombre y apellido 100, "Contanos sobre vos" 5.000 (el sitio
--     deja 300), ciudad y provincia 200, dirección 500, celular 50,
--     Instagram 100, email de contacto 320;
--   denuncias: comentario 5.000.
-- Va como trigger y no como "check" a propósito: un check se vuelve a
-- controlar en CUALQUIER cambio de la fila, y una fila vieja más larga ya no
-- se podría ni borrar (borrar una publicación es un update de deleted_at).
-- Acá solo se controla el texto que se escribe o se cambia. Rige también
-- desde el SQL Editor (sin usuario).
create or replace function public.limitar_largo_textos()
returns trigger
language plpgsql
as $$
declare
  v_largo boolean;
begin
  -- En cada caso: el texto nuevo, el que había (en un insert, old es null)
  -- y su tope.
  if tg_table_name = 'publicaciones' then
    select bool_or(char_length(t.nuevo) > t.tope and t.nuevo is distinct from t.viejo) into v_largo
    from (values
      (new.titulo, old.titulo, 300),
      (new.categoria, old.categoria, 100),
      (new.descripcion, old.descripcion, 5000)
    ) as t(nuevo, viejo, tope);
  elsif tg_table_name = 'mensajes' then
    v_largo := char_length(new.cuerpo) > 5000 and new.cuerpo is distinct from old.cuerpo;
  elsif tg_table_name = 'denuncias' then
    v_largo := char_length(new.comentario) > 5000 and new.comentario is distinct from old.comentario;
  elsif tg_table_name = 'profiles' then
    -- "Mi perfil" guarda con upsert (insert ... on conflict do update). Si el
    -- perfil ya existe, el control lo hace la parte de update, comparando con
    -- lo guardado: así un texto viejo que no se tocó no traba el guardado.
    if tg_op = 'INSERT' and exists (select 1 from public.profiles p where p.id = new.id) then
      return new;
    end if;
    select bool_or(char_length(t.nuevo) > t.tope and t.nuevo is distinct from t.viejo) into v_largo
    from (values
      (new.nombre, old.nombre, 100),
      (new.apellido, old.apellido, 100),
      (new.descripcion, old.descripcion, 5000),
      (new.ciudad, old.ciudad, 200),
      (new.provincia, old.provincia, 200),
      (new.ubicacion, old.ubicacion, 500),
      (new.whatsapp, old.whatsapp, 50),
      (new.instagram, old.instagram, 100),
      (new.contacto_email, old.contacto_email, 320)
    ) as t(nuevo, viejo, tope);
  end if;
  if v_largo then
    raise exception 'El texto es demasiado largo.';
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_limitar_largo_textos on public.publicaciones;
create trigger trigger_limitar_largo_textos
  before insert or update on public.publicaciones
  for each row execute function public.limitar_largo_textos();
drop trigger if exists trigger_limitar_largo_textos on public.mensajes;
create trigger trigger_limitar_largo_textos
  before insert or update on public.mensajes
  for each row execute function public.limitar_largo_textos();
drop trigger if exists trigger_limitar_largo_textos on public.denuncias;
create trigger trigger_limitar_largo_textos
  before insert or update on public.denuncias
  for each row execute function public.limitar_largo_textos();
drop trigger if exists trigger_limitar_largo_textos on public.profiles;
create trigger trigger_limitar_largo_textos
  before insert or update on public.profiles
  for each row execute function public.limitar_largo_textos();

-- Cada cuenta lee solo sus propios me gusta (para pintar el corazón lleno).
-- Antes cualquier cuenta podía leer la tabla entera y saber qué cuenta le dio
-- me gusta a qué publicación. Los totales salen de las vistas, que cuentan
-- todos igual.
drop policy if exists "select_likes" on public.publicacion_likes;
create policy "select_likes"
  on public.publicacion_likes for select
  using (auth.uid() = user_id);

-- Un mensaje siempre tiene una publicación de por medio (decisión del dueño,
-- 27/12/2026: "nadie le escribe a otro porque sí"). Se puede escribir:
--   - al autor de una publicación que está a la vista (empezar o seguir una
--     conversación sobre su trabajo), o
--   - a quien ya le escribió a uno sobre esa publicación (el autor le
--     responde al interesado, o se sigue una conversación aunque la
--     publicación ya se haya borrado).
-- Antes la base solo pedía que el mensaje tuviera alguna publicación: por la
-- API se le podía escribir a cualquier cuenta usando una publicación ajena.
-- Es security definer porque cada cuenta solo puede leer sus propias
-- publicaciones en la tabla (las de otros las ve por las vistas); solo
-- responde sí o no.
create or replace function public.mensaje_con_publicacion_de_por_medio(p_publicacion uuid, p_destinatario uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.publicaciones pub
    where pub.id = p_publicacion
      and (
        (pub.user_id = p_destinatario and pub.deleted_at is null)
        or exists (
          select 1 from public.mensajes m
          where m.publicacion_id = p_publicacion
            and m.remitente_id = p_destinatario
            and m.destinatario_id = auth.uid()
        )
      )
  );
$$;

revoke all on function public.mensaje_con_publicacion_de_por_medio(uuid, uuid) from public, anon;
grant execute on function public.mensaje_con_publicacion_de_por_medio(uuid, uuid) to authenticated;

-- 3) Términos y Condiciones. Las mismas tres policies de siempre (siguen
-- pidiendo ">= 2"): por decisión del dueño, nadie tiene que volver a aceptar
-- los Términos para seguir publicando, escribiendo o denunciando. Se vuelven
-- a crear acá para que la base quede exactamente como dice este archivo. Lo
-- único nuevo: insert_mensajes pide además la publicación de por medio (ver
-- mensaje_con_publicacion_de_por_medio, en la sección 2). El número tiene que
-- coincidir con TERMINOS_VERSION_ACTUAL en web/src/constants/terminos.ts.
drop policy if exists "insert_own_publicaciones" on public.publicaciones;
create policy "insert_own_publicaciones"
  on public.publicaciones for insert
  with check (
    auth.uid() = user_id
    and not public.contiene_insulto(titulo)
    and not public.contiene_insulto(descripcion)
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.terminos_version_aceptada >= 2
        and (p.suspendido_hasta is null or p.suspendido_hasta <= now())
    )
  );

drop policy if exists "insert_mensajes" on public.mensajes;
create policy "insert_mensajes"
  on public.mensajes for insert
  with check (
    auth.uid() = remitente_id
    and not public.contiene_insulto(cuerpo)
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.terminos_version_aceptada >= 2
        and (p.suspendido_hasta is null or p.suspendido_hasta <= now())
    )
    and public.mensaje_con_publicacion_de_por_medio(publicacion_id, destinatario_id)
  );

drop policy if exists "insert_denuncia_tras_intercambio" on public.denuncias;
create policy "insert_denuncia_tras_intercambio"
  on public.denuncias for insert
  with check (
    auth.uid() = denunciante_id
    and denunciante_id <> denunciado_id
    and not public.contiene_insulto(comentario)
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.terminos_version_aceptada >= 2
        and (p.suspendido_hasta is null or p.suspendido_hasta <= now())
    )
    and exists (
      select 1 from public.mensajes m
      where m.publicacion_id = denuncias.publicacion_id
        and (
          (m.remitente_id = denuncias.denunciante_id and m.destinatario_id = denuncias.denunciado_id)
          or (m.remitente_id = denuncias.denunciado_id and m.destinatario_id = denuncias.denunciante_id)
        )
    )
  );

-- 4) Vistas para visitantes sin cuenta.
-- Corren con los permisos de su dueño (como comunidad_publicaciones), por eso
-- pueden leer profiles sin abrir esa tabla: lo único que sale es lo que está
-- en estos select. NUNCA agregar acá dni, cuit, email, ubicacion, whatsapp,
-- instagram ni contacto_email. Del apellido sale solo la primera letra (la
-- misma regla que ya se usaba en pantalla, "Apellido: solo la inicial").
-- Se ven las mismas publicaciones que ve un miembro (las activas de quien no
-- está suspendido), sin importar qué versión de los Términos aceptó cada uno:
-- decisión explícita del dueño (todos los trabajos a la vista desde el primer
-- día, sin pedir que nadie vuelva a aceptar nada).
drop view if exists public.comunidad_publicaciones_publica;
create view public.comunidad_publicaciones_publica as
  select
    pub.id,
    pub.titulo,
    pub.categoria,
    pub.descripcion,
    pub.tipo,
    pub.created_at,
    prof.id as autor_id,
    prof.nombre,
    left(btrim(prof.apellido), 1) as apellido,
    prof.provincia,
    prof.ciudad,
    pub.foto_paths,
    (select count(*) from public.publicacion_likes pl where pl.publicacion_id = pub.id) as likes_count
  from public.publicaciones pub
  join public.profiles prof on prof.id = pub.user_id
  where pub.deleted_at is null
    and (prof.suspendido_hasta is null or prof.suspendido_hasta < now());

revoke all on public.comunidad_publicaciones_publica from anon, authenticated;
grant select on public.comunidad_publicaciones_publica to anon, authenticated;

-- Perfil público para visitantes: solo de quien tiene al menos una
-- publicación activa (lo que la persona eligió mostrar). Quien nunca publicó
-- no aparece, aunque alguien adivine su id.
drop view if exists public.perfil_publico_publica;
create view public.perfil_publico_publica as
  select
    p.id,
    p.nombre,
    left(btrim(p.apellido), 1) as apellido,
    p.provincia,
    p.ciudad,
    p.descripcion
  from public.profiles p
  where (p.suspendido_hasta is null or p.suspendido_hasta < now())
    and exists (
      select 1 from public.publicaciones pub
      where pub.user_id = p.id and pub.deleted_at is null
    );

revoke all on public.perfil_publico_publica from anon, authenticated;
grant select on public.perfil_publico_publica to anon, authenticated;

-- 5) Registro de visitas.
-- Un evento por página vista (y por algunas acciones). Sin IP, sin email,
-- sin nombre y SIN CUENTA: "visitante" es un número al azar que guarda el
-- navegador, y "sesion" otro que se renueva tras 30 minutos sin actividad.
-- Las visitas no se asocian a la cuenta de nadie: del evento "ingreso"
-- (cuando alguien inicia sesión) la base anota solo dos marcas, es_equipo
-- (si es un súper admin, para no contar al equipo) y cuenta_nueva (si la
-- cuenta se creó en las últimas 24 horas, para el embudo de visitante a
-- miembro). Las dos las pone la base, nunca el navegador. perfil_id: qué
-- perfil se miró (nunca el propio si se está con la cuenta iniciada); si se
-- borra el perfil, se vacía solo. Todo se borra a los 120 días.
-- Nadie lo lee por API (sin policies de select, igual que super_admins): solo
-- admin_estadisticas() lo resume para HQ Metales.
create table if not exists public.visitas_eventos (
  id bigint generated always as identity primary key,
  creado_at timestamptz not null default now(),
  visitante uuid not null,
  sesion uuid not null,
  evento text not null,
  ruta text,
  perfil_id uuid references public.profiles (id) on delete set null,
  detalle text,
  origen text,
  referente text,
  dispositivo text,
  es_equipo boolean,
  cuenta_nueva boolean,
  constraint visitas_eventos_evento_check
    check (evento in ('vista', 'ingreso', 'sin_cuenta', 'registro_abierto')),
  constraint visitas_eventos_ruta_check
    check (ruta is null or char_length(ruta) <= 40),
  constraint visitas_eventos_detalle_check
    check (detalle is null or char_length(detalle) <= 20),
  constraint visitas_eventos_origen_check
    check (origen is null or origen in ('directo', 'instagram', 'facebook', 'whatsapp', 'google', 'mail', 'otro')),
  constraint visitas_eventos_referente_check
    check (referente is null or char_length(referente) <= 100),
  constraint visitas_eventos_dispositivo_check
    check (dispositivo is null or dispositivo in ('celular', 'tablet', 'compu'))
);

create index if not exists visitas_eventos_creado_idx on public.visitas_eventos (creado_at);
create index if not exists visitas_eventos_visitante_idx on public.visitas_eventos (visitante, creado_at);
create index if not exists visitas_eventos_equipo_idx on public.visitas_eventos (visitante) where es_equipo;
create index if not exists visitas_eventos_perfil_idx on public.visitas_eventos (perfil_id) where perfil_id is not null;

alter table public.visitas_eventos enable row level security;
revoke all on public.visitas_eventos from anon, authenticated;
do $$
begin
  execute format('revoke all on sequence %s from anon, authenticated',
                 pg_get_serial_sequence('public.visitas_eventos', 'id'));
end $$;

-- Cuántos eventos se anotaron cada día (hora argentina): es el freno global.
create table if not exists public.visitas_contador (
  dia date primary key,
  eventos integer not null default 0
);

alter table public.visitas_contador enable row level security;
revoke all on public.visitas_contador from anon, authenticated;

-- Tope de eventos por día, en un solo lugar (lo usan registrar_evento y
-- admin_estadisticas). Con el tráfico de hoy son unos pocos cientos por día.
-- Aunque alguien llegue al tope todos los días a propósito, 5.000 por día
-- durante 120 días son unos 220 MB (medido); la base pesaba 18 MB en
-- diciembre de 2026 y el plan gratis permite 500 MB.
create or replace function public.visitas_tope_diario()
returns integer
language sql
stable
as $$ select 5000 $$;

revoke all on function public.visitas_tope_diario() from public, anon, authenticated;

-- La única puerta para anotar una visita. Se puede llamar sin cuenta (el
-- sitio la llama solo, en segundo plano). Nunca devuelve datos ni errores:
-- lo que no pasa los controles se descarta en silencio.
-- Frenos, para que nadie pueda llenar la base a propósito:
--   - como mucho visitas_tope_diario() eventos por día en total;
--   - como mucho 300 eventos por visitante en 24 horas;
--   - todo se borra a los 120 días (lo hace el primer evento de cada día).
-- Todo texto se valida contra una lista o un formato fijo.
create or replace function public.registrar_evento(
  p_visitante uuid,
  p_sesion uuid,
  p_evento text,
  p_ruta text default null,
  p_detalle text default null,
  p_origen text default null,
  p_referente text default null,
  p_dispositivo text default null,
  p_perfil uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_usados integer;
  v_ruta text;
  v_referente text;
  v_perfil uuid;
  v_dia_nuevo integer;
begin
  if p_visitante is null or p_sesion is null or p_evento is null then
    return;
  end if;
  if p_evento not in ('vista', 'ingreso', 'sin_cuenta', 'registro_abierto') then
    return;
  end if;
  -- Un "ingreso" sin sesión iniciada no es un ingreso.
  if p_evento = 'ingreso' and auth.uid() is null then
    return;
  end if;

  -- Freno global. Se lee sin bloquear nada: pasado el tope, ya no se toca la
  -- base en todo el día.
  select c.eventos into v_usados from public.visitas_contador c where c.dia = v_hoy;
  if coalesce(v_usados, 0) >= public.visitas_tope_diario() then
    return;
  end if;

  if (
    select count(*) from public.visitas_eventos e
    where e.visitante = p_visitante and e.creado_at > now() - interval '24 hours'
  ) >= 300 then
    return;
  end if;

  -- Solo las páginas que existen (la misma lista que normalizarRuta() en
  -- web/src/lib/visitas.ts).
  v_ruta := case when p_ruta in ('/', '/buscar', '/guardados', '/publicaciones', '/mensajes', '/perfil',
                                 '/perfil/:id', '/admin', '/admin/seguridad', '/admin/estadisticas',
                                 '/suspendido') then p_ruta end;
  -- Del sitio de donde vino, solo el dominio (sin "https://", ruta ni
  -- parámetros), y solo letras, números, puntos y guiones.
  v_referente := lower(coalesce(p_referente, ''));
  v_referente := regexp_replace(v_referente, '^[a-z][a-z0-9+.-]*://', '');
  v_referente := split_part(split_part(split_part(v_referente, '/', 1), '?', 1), '#', 1);
  v_referente := nullif(left(regexp_replace(v_referente, '[^a-z0-9.-]', '', 'g'), 100), '');
  -- Qué perfil se miró: solo en /perfil/:id, solo si el perfil existe y no
  -- está suspendido, y nunca el propio.
  if v_ruta = '/perfil/:id' and p_perfil is distinct from auth.uid() then
    select p.id into v_perfil from public.profiles p
    where p.id = p_perfil and (p.suspendido_hasta is null or p.suspendido_hasta <= now());
  end if;

  begin
    insert into public.visitas_eventos
      (visitante, sesion, evento, ruta, perfil_id, detalle, origen, referente, dispositivo, es_equipo, cuenta_nueva)
    values (
      p_visitante,
      p_sesion,
      p_evento,
      v_ruta,
      v_perfil,
      case when p_evento = 'sin_cuenta' and p_detalle in ('me_gusta', 'guardar', 'mensaje') then p_detalle end,
      case when p_origen in ('directo', 'instagram', 'facebook', 'whatsapp', 'google', 'mail', 'otro') then p_origen end,
      v_referente,
      case when p_dispositivo in ('celular', 'tablet', 'compu') then p_dispositivo end,
      case when p_evento = 'ingreso' then public.es_super_admin() end,
      case when p_evento = 'ingreso' then exists (
        select 1 from auth.users u
        where u.id = auth.uid() and u.created_at > now() - interval '24 hours'
      ) end
    );

    -- El contador solo suma lo que de verdad se anotó.
    insert into public.visitas_contador (dia, eventos) values (v_hoy, 1)
    on conflict (dia) do nothing;
    get diagnostics v_dia_nuevo = row_count;
    if v_dia_nuevo = 0 then
      update public.visitas_contador set eventos = eventos + 1 where dia = v_hoy;
    else
      -- Primer evento del día: se borra lo que tiene más de 120 días.
      delete from public.visitas_eventos where creado_at < now() - interval '120 days';
      delete from public.visitas_contador where dia < v_hoy - 120;
    end if;
  exception when others then
    -- Nunca falla hacia afuera: si algo no se pudo anotar, se pierde ese
    -- evento y nada más.
    return;
  end;
end;
$$;

revoke all on function public.registrar_evento(uuid, uuid, text, text, text, text, text, text, uuid) from public;
grant execute on function public.registrar_evento(uuid, uuid, text, text, text, text, text, text, uuid) to anon, authenticated;

-- 6) Estadísticas para HQ Metales (sección "Estadísticas"). Devuelve todo en
-- un solo JSON para que la pantalla haga un único pedido. Solo súper admins.
-- p_dias = cuántos días hacia atrás (contando hoy), entre 1 y 90 (el registro
-- de visitas se guarda 120 días).
-- Los días se cortan a la medianoche de Argentina.
-- Las visitas de los navegadores donde alguna vez entró un súper admin no se
-- cuentan (son del equipo, no de la comunidad).
create or replace function public.admin_estadisticas(p_dias integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  zona constant text := 'America/Argentina/Buenos_Aires';
  v_dias integer := least(greatest(coalesce(p_dias, 30), 1), 90);
  v_hoy date := (now() at time zone zona)::date;
  v_desde_dia date := v_hoy - (v_dias - 1);
  v_desde timestamptz := v_desde_dia::timestamp at time zone zona;
  v_visitas jsonb;
  v_registros jsonb;
  v_comunidad jsonb;
  v_invitaciones jsonb := null;
  v_recordatorios jsonb := null;
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;

  -- Visitas. "personas" = navegadores distintos (una persona con celular y
  -- compu cuenta como dos). "con_sesion" = los que entraron con su cuenta
  -- (ver por_visitante). "equipo" = navegadores donde alguna vez inició
  -- sesión un súper admin.
  with equipo as (
    select distinct e.visitante
    from public.visitas_eventos e
    where e.es_equipo
  ),
  ev as (
    select e.*, (e.creado_at at time zone zona)::date as dia
    from public.visitas_eventos e
    where e.creado_at >= v_desde
      and not exists (select 1 from equipo q where q.visitante = e.visitante)
  ),
  -- Qué hizo cada navegador en el período (31/12/2026):
  --   "vio los trabajos" = pasó por Buscar o por un perfil público;
  --   "no pasó de la portada" = no estuvo en ninguna otra página;
  --   "con su cuenta" = inició sesión en el período o estuvo en una página
  --   que solo se ve con la sesión iniciada (por ejemplo, Mensajes: alguien
  --   que dejó la pestaña abierta desde el día anterior).
  -- Se mira la página de cualquier evento, no solo de las vistas. Las mismas
  -- definiciones usa admin_visitantes() (supabase/estadisticas-hoy.sql).
  por_visitante as (
    select visitante,
           coalesce(bool_or(ruta in ('/buscar', '/perfil/:id')), false) as vio_trabajos,
           coalesce(bool_or(ruta is not null and ruta <> '/'), false) as paso_portada,
           coalesce(bool_or(evento = 'ingreso'
                            or (ruta is not null and ruta not in ('/', '/buscar', '/perfil/:id'))), false) as con_cuenta,
           (array_agg(origen order by creado_at, id) filter (where origen is not null))[1] as origen
    from ev
    group by visitante
  ),
  por_dia as (
    select dia,
           count(distinct visitante) as personas,
           count(distinct visitante) filter (
             where evento = 'ingreso' or (ruta is not null and ruta not in ('/', '/buscar', '/perfil/:id'))
           ) as con_sesion,
           count(distinct visitante) filter (where ruta in ('/buscar', '/perfil/:id')) as vieron_trabajos,
           count(*) filter (where evento = 'vista') as vistas
    from ev
    group by dia
  ),
  -- Embudo de visitantes NUEVOS: navegadores cuya primera visita de todas cae
  -- en el período (no tienen nada anotado antes). Se descartan los de
  -- miembros que ya tenían cuenta (por ejemplo, alguien que entró desde un
  -- celular nuevo): navegadores donde se inició sesión, pero nunca con una
  -- cuenta recién creada. "Se registraron" = navegadores nuevos donde se
  -- inició sesión con una cuenta recién creada (24 horas).
  primeras as (
    select ev.visitante, min(ev.creado_at) as primera
    from ev
    group by ev.visitante
    having not exists (
      select 1 from public.visitas_eventos e
      where e.visitante = ev.visitante and e.creado_at < v_desde
    )
  ),
  nuevos as (
    select p.visitante, p.primera
    from primeras p
    where not exists (
      select 1 from public.visitas_eventos e
      where e.visitante = p.visitante and e.evento = 'ingreso' and not e.cuenta_nueva
    )
    or exists (
      select 1 from public.visitas_eventos e
      where e.visitante = p.visitante and e.evento = 'ingreso' and e.cuenta_nueva
    )
  ),
  registrados as (
    select distinct n.visitante
    from nuevos n
    join public.visitas_eventos e
      on e.visitante = n.visitante and e.evento = 'ingreso' and e.cuenta_nueva
  )
  select jsonb_build_object(
    'personas', (select count(distinct visitante) from ev),
    'con_sesion', (select count(*) from por_visitante where con_cuenta),
    'vieron_trabajos', (select count(*) from por_visitante where vio_trabajos),
    'solo_portada', (select count(*) from por_visitante where not paso_portada),
    'sesiones', (select count(distinct sesion) from ev),
    'vistas', (select count(*) from ev where evento = 'vista'),
    -- Primer día con visitas anotadas (se empezó a medir el 28/12/2026).
    'medicion_desde', (select (min(e.creado_at) at time zone zona)::date from public.visitas_eventos e),
    'tope_diario', public.visitas_tope_diario(),
    'dias_tope', (
      select coalesce(jsonb_agg(c.dia order by c.dia), '[]'::jsonb)
      from public.visitas_contador c
      where c.dia >= v_desde_dia and c.eventos >= public.visitas_tope_diario()
    ),
    'hoy', jsonb_build_object(
      'personas', (select count(distinct visitante) from ev where dia = v_hoy),
      'con_sesion', (select count(distinct visitante) from ev where dia = v_hoy and evento = 'ingreso'),
      'vistas', (select count(*) from ev where dia = v_hoy and evento = 'vista')
    ),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia,
               'personas', coalesce(a.personas, 0),
               'con_sesion', coalesce(a.con_sesion, 0),
               'vieron_trabajos', coalesce(a.vieron_trabajos, 0),
               'vistas', coalesce(a.vistas, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select v_desde_dia + i as dia from generate_series(0, v_dias - 1) i) d
      left join por_dia a on a.dia = d.dia
    ),
    'origenes', (
      select coalesce(jsonb_agg(jsonb_build_object('origen', x.origen, 'sesiones', x.n) order by x.n desc, x.origen), '[]'::jsonb)
      from (select origen, count(distinct sesion) as n from ev where origen is not null group by origen) x
    ),
    -- Lo mismo, pero por navegador y según de dónde llegó la primera vez en
    -- el período: así suma justo la cantidad de visitantes.
    'origenes_personas', (
      select coalesce(jsonb_agg(jsonb_build_object('origen', x.origen, 'personas', x.n) order by x.n desc, x.origen), '[]'::jsonb)
      from (
        select coalesce(origen, 'desconocido') as origen, count(*) as n
        from por_visitante
        group by coalesce(origen, 'desconocido')
      ) x
    ),
    'referentes', (
      select coalesce(jsonb_agg(jsonb_build_object('referente', x.referente, 'sesiones', x.n) order by x.n desc, x.referente), '[]'::jsonb)
      from (
        select referente, count(distinct sesion) as n
        from ev where referente is not null
        group by referente order by n desc, referente limit 10
      ) x
    ),
    'dispositivos', (
      select coalesce(jsonb_agg(jsonb_build_object('dispositivo', x.dispositivo, 'personas', x.n) order by x.n desc, x.dispositivo), '[]'::jsonb)
      from (select dispositivo, count(distinct visitante) as n from ev where dispositivo is not null group by dispositivo) x
    ),
    'paginas', (
      select coalesce(jsonb_agg(jsonb_build_object('ruta', x.ruta, 'vistas', x.n) order by x.n desc, x.ruta), '[]'::jsonb)
      from (
        select ruta, count(*) as n
        from ev where evento = 'vista' and ruta is not null
        group by ruta order by n desc, ruta limit 12
      ) x
    ),
    -- Solo perfiles que existen, ANTES de quedarse con los 10 primeros (así
    -- un id inventado no puede sacar de la lista a un perfil real).
    'perfiles', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', x.perfil_id, 'nombre', p.nombre, 'apellido', p.apellido, 'personas', x.n
             ) order by x.n desc, p.nombre), '[]'::jsonb)
      from (
        select e.perfil_id, count(distinct e.visitante) as n
        from ev e
        where e.evento = 'vista' and e.perfil_id is not null
          and exists (select 1 from public.profiles p0 where p0.id = e.perfil_id)
        group by e.perfil_id order by n desc, e.perfil_id limit 10
      ) x
      join public.profiles p on p.id = x.perfil_id
    ),
    'embudo', jsonb_build_object(
      'nuevos', (select count(*) from nuevos),
      'intentaron', (
        select count(distinct n.visitante) from nuevos n
        join public.visitas_eventos e on e.visitante = n.visitante and e.evento = 'sin_cuenta'
      ),
      'abrieron_registro', (
        select count(distinct n.visitante) from nuevos n
        join public.visitas_eventos e on e.visitante = n.visitante and e.evento = 'registro_abierto'
      ),
      'se_registraron', (select count(distinct visitante) from registrados),
      'origenes', (
        select coalesce(jsonb_agg(jsonb_build_object('origen', y.origen, 'personas', y.n) order by y.n desc, y.origen), '[]'::jsonb)
        from (
          select coalesce(o.origen, 'desconocido') as origen, count(*) as n
          from (select distinct visitante from registrados) r
          left join lateral (
            select e.origen from public.visitas_eventos e
            where e.visitante = r.visitante and e.origen is not null
            order by e.creado_at, e.id
            limit 1
          ) o on true
          group by coalesce(o.origen, 'desconocido')
        ) y
      )
    )
  ) into v_visitas;

  -- Cuentas y perfiles (no dependen del registro de visitas: son exactos).
  -- Cada serie se cuenta de una sola pasada, agrupando por día.
  select jsonb_build_object(
    'cuentas_total', (select count(*) from auth.users),
    'perfiles_total', (select count(*) from public.profiles),
    'a_medias', (
      select count(*) from auth.users u
      where not exists (select 1 from public.profiles p where p.id = u.id)
    ),
    'cuentas_periodo', (select count(*) from auth.users where created_at >= v_desde),
    'perfiles_periodo', (select count(*) from public.profiles where created_at >= v_desde),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia,
               'cuentas', coalesce(c.n, 0),
               'perfiles', coalesce(pf.n, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select v_desde_dia + i as dia from generate_series(0, v_dias - 1) i) d
      left join (
        select (u.created_at at time zone zona)::date as dia, count(*) as n
        from auth.users u where u.created_at >= v_desde group by 1
      ) c on c.dia = d.dia
      left join (
        select (p.created_at at time zone zona)::date as dia, count(*) as n
        from public.profiles p where p.created_at >= v_desde group by 1
      ) pf on pf.dia = d.dia
    )
  ) into v_registros;

  -- Actividad de la comunidad.
  select jsonb_build_object(
    'publicaciones_activas', (select count(*) from public.publicaciones where deleted_at is null),
    'ofrezco', (select count(*) from public.publicaciones where deleted_at is null and tipo = 'ofrezco'),
    'busco', (select count(*) from public.publicaciones where deleted_at is null and tipo = 'busco'),
    'publicaciones_periodo', (select count(*) from public.publicaciones where created_at >= v_desde),
    'mensajes_periodo', (select count(*) from public.mensajes where created_at >= v_desde),
    'conversaciones_periodo', (
      select count(*) from (
        select distinct publicacion_id, least(remitente_id, destinatario_id), greatest(remitente_id, destinatario_id)
        from public.mensajes where created_at >= v_desde
      ) c
    ),
    'likes_periodo', (select count(*) from public.publicacion_likes where created_at >= v_desde),
    'serie_mensajes', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia,
               'mensajes', coalesce(m.n, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select v_desde_dia + i as dia from generate_series(0, v_dias - 1) i) d
      left join (
        select (x.created_at at time zone zona)::date as dia, count(*) as n
        from public.mensajes x where x.created_at >= v_desde group by 1
      ) m on m.dia = d.dia
    ),
    'rubros', (
      select coalesce(jsonb_agg(jsonb_build_object('rubro', x.categoria, 'cantidad', x.n) order by x.n desc, x.categoria), '[]'::jsonb)
      from (
        select categoria, count(*) as n from public.publicaciones
        where deleted_at is null group by categoria
      ) x
    ),
    'provincias', (
      select coalesce(jsonb_agg(jsonb_build_object('provincia', x.provincia, 'cantidad', x.n) order by x.n desc, x.provincia), '[]'::jsonb)
      from (
        select coalesce(nullif(btrim(provincia), ''), 'Sin dato') as provincia, count(*) as n
        from public.profiles
        group by coalesce(nullif(btrim(provincia), ''), 'Sin dato')
        order by n desc, provincia limit 12
      ) x
    )
  ) into v_comunidad;

  -- Invitación por mail a clientes (solo si está instalada).
  if to_regclass('public.invitaciones_clientes') is not null
     and to_regclass('public.invitaciones_config') is not null then
    select jsonb_build_object(
      'activo', c.activo,
      'frenado_motivo', c.frenado_motivo,
      'frenado_at', c.frenado_at,
      'tope_diario', c.tope_diario,
      'enviadas', (select count(*) from public.invitaciones_clientes where enviado_at is not null),
      'enviadas_24h', (select count(*) from public.invitaciones_clientes where enviado_at >= now() - interval '24 hours'),
      'pendientes', (select count(*) from public.invitaciones_clientes where estado = 'pendiente' and baja_at is null),
      'bajas', (select count(*) from public.invitaciones_clientes where baja_at is not null),
      'rebotes', (select count(*) from public.invitaciones_clientes where estado = 'rebotado'),
      'quejas', (select count(*) from public.invitaciones_clientes where estado = 'queja'),
      'se_sumaron', (
        select count(*) from public.invitaciones_clientes i
        where i.enviado_at is not null
          and exists (
            select 1 from auth.users u
            where lower(u.email) = lower(i.email) and u.created_at > i.enviado_at
          )
      )
    ) into v_invitaciones
    from public.invitaciones_config c
    where c.id = 1;
  end if;

  -- Recordatorio de perfil incompleto (solo si está instalado).
  if to_regclass('public.recordatorios_perfil') is not null then
    select jsonb_build_object(
      'enviados', (select count(*) from public.recordatorios_perfil),
      'personas', (select count(distinct user_id) from public.recordatorios_perfil),
      'completaron', (
        select count(*) from (
          select r.user_id, min(r.enviado_at) as primero
          from public.recordatorios_perfil r
          group by r.user_id
        ) x
        join public.profiles p on p.id = x.user_id
        where p.created_at > x.primero
      )
    ) into v_recordatorios;
  end if;

  return jsonb_build_object(
    'generado_at', now(),
    'dias', v_dias,
    'desde', v_desde_dia,
    'hasta', v_hoy,
    'visitas', v_visitas,
    'registros', v_registros,
    'comunidad', v_comunidad,
    'invitaciones', v_invitaciones,
    'recordatorios', v_recordatorios
  );
end;
$$;

revoke all on function public.admin_estadisticas(integer) from public, anon;
grant execute on function public.admin_estadisticas(integer) to authenticated;

commit;
