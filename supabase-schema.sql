-- Esquema de la Comunidad Metales Julio para Supabase.
-- Ejecutar en: Supabase Dashboard > SQL Editor > New query > Run.
-- Es seguro volver a correr este script completo aunque ya lo hayas corrido
-- antes (usa "if not exists" / "or replace" / "drop ... if exists" en todo).
--
-- Antes de correr esto, en Authentication > Sign In / Providers > Email,
-- desactivá "Confirm email".

create extension if not exists "pgcrypto";

-- Filtro de lenguaje ofensivo (ver reglas.md, "Filtro de lenguaje
-- ofensivo"): bloquea el insert de una publicación o un mensaje si el
-- texto contiene alguna de estas palabras. NO es un detector real de
-- "cualquier idioma" -- es una lista mantenible a mano de insultos
-- comunes en español (Argentina) e inglés, fácil de esquivar con
-- variantes raras. Se define acá arriba de todo porque las policies de
-- publicaciones y mensajes la referencian más abajo.
-- IMPORTANTE: esta lista tiene que coincidir con
-- web/src/constants/palabrasProhibidas.ts (esa es la que da el aviso
-- rápido en el navegador; esta es la que de verdad bloquea el insert).
-- translate() saca acentos/ñ antes de comparar, mismo motivo que
-- normalizarTexto() del lado de React.
create or replace function public.contiene_insulto(texto text)
returns boolean
language sql
immutable
as $$
  select texto is not null and translate(lower(texto), 'áéíóúñ', 'aeioun') ~ (
    '\y(' || array_to_string(array[
      'boludo', 'boluda', 'pelotudo', 'pelotuda', 'gil', 'forro', 'forra',
      'puto', 'puta', 'maricon', 'conchudo', 'conchuda', 'pajero', 'pajera',
      'hijodeputa', 'hdp', 'imbecil', 'idiota', 'estupido', 'estupida',
      'mierda', 'garca', 'chorro', 'tarado', 'tarada', 'subnormal',
      'cornudo', 'malparido',
      'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dumbass', 'moron', 'retard'
    ], '|') || ')\y'
  );
$$;

-- La vista vieja depende de la columna actividades que vamos a borrar más
-- abajo, así que hay que sacarla de en medio primero.
drop view if exists public.directorio_publico;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null,
  apellido text not null,
  dni text not null unique,
  cuit text,
  email text not null,
  ubicacion text,
  descripcion text,
  whatsapp text,
  instagram text,
  contacto_email text,
  created_at timestamptz not null default now()
);

-- Provincia (solo eso, no la dirección completa) para mostrar en el
-- buscador de la comunidad: la dirección exacta de "ubicacion" es privada,
-- solo la ve el dueño del perfil (y HQ Metales). Se completa sola cuando la
-- persona elige una sugerencia de Nominatim al cargar su ubicación.
alter table public.profiles add column if not exists provincia text;

-- Backfill de una sola vez para perfiles que ya tenían "ubicacion" cargada
-- antes de que existiera esta columna (el formato ya generado por Nominatim
-- termina siempre en la provincia, separado por coma).
update public.profiles
set provincia = trim(split_part(ubicacion, ',', -1))
where provincia is null and ubicacion is not null and ubicacion <> '';

-- Ciudad, obligatoria desde el formulario (a diferencia de "ubicacion", que
-- pasa a ser opcional) -- se completa solo eligiendo una sugerencia de
-- Nominatim, igual que provincia, para que quede estandarizada en vez de
-- texto libre tipo "CABA" en un perfil y "Ciudad Autónoma de Buenos Aires"
-- en otro. Nullable acá a propósito: los perfiles que ya existían no tienen
-- este dato y no hay forma de pedírselo retroactivamente -- la obligación
-- real es del lado del formulario, para adelante.
alter table public.profiles add column if not exists ciudad text;

-- Backfill cosmético para perfiles viejos que ya tienen provincia pero
-- todavía no cargaron ciudad (por ejemplo, completaron su perfil antes de
-- que este campo existiera): mientras no entren a "Mi perfil" y elijan su
-- ciudad de la lista, mostramos la provincia como ciudad para que no quede
-- en blanco en HQ Metales ni en las vistas públicas. Es idempotente -- una
-- vez que alguien complete su ciudad de verdad, esta condición ya no la
-- vuelve a tocar.
update public.profiles set ciudad = provincia
where ciudad is null and provincia is not null;

-- Backfill de estandarización: en la Ciudad Autónoma de Buenos Aires,
-- Nominatim a veces devolvió "Buenos Aires" como ciudad y otras veces
-- "Ciudad Autónoma de Buenos Aires" para el mismo lugar real (según qué
-- límite administrativo de OpenStreetMap haya matcheado esa dirección
-- puntual) -- perfiles distintos quedaban con nombres de ciudad distintos
-- para la misma provincia. El código ya se corrigió para que esto no
-- vuelva a pasar (ver extraerCiudad en ubicacion.ts); esto solo empareja
-- los perfiles que ya habían quedado con el texto viejo. Idempotente.
update public.profiles set ciudad = provincia
where provincia = 'Ciudad Autónoma de Buenos Aires' and ciudad is distinct from provincia;

-- Vestigio de una versión anterior donde la actividad vivía en el perfil;
-- ahora cada publicación tiene su propia categoría.
alter table public.profiles drop column if exists actividades;

-- Suspensión temporal de miembros: si suspendido_hasta está en el futuro, la
-- persona está suspendida. No hace falta un cron para "levantar" la
-- suspensión: se compara contra now() en cada lectura. Va acá arriba (y no
-- más abajo) porque las políticas de "publicaciones" ya la necesitan.
alter table public.profiles add column if not exists suspendido_hasta timestamptz;

-- Preferencia de la persona: si quiere recibir un mail cada vez que le
-- llega un mensaje nuevo (ver reglas.md, "Notificaciones de mensajes
-- nuevos"). Tildada por default -- si alguien la destilda desde "Mi
-- perfil", la Edge Function notificar-mensaje deja de mandarle mail (el
-- mensaje se sigue viendo igual adentro de la plataforma).
alter table public.profiles add column if not exists notificar_mensajes boolean not null default true;

-- Aceptación de Términos y Condiciones: obligatoria para publicar o mandar
-- mensajes (ver reglas.md, "Términos y Condiciones"). Se versiona con un
-- número en vez de un simple boolean: si el texto cambia de forma
-- relevante, se sube TERMINOS_VERSION_ACTUAL (en
-- web/src/constants/terminos.ts) y automáticamente a TODOS les vuelve a
-- pedir aceptar, sin importar que ya hayan aceptado una versión vieja.
-- 0 = nunca aceptó nada. terminos_aceptados_at queda como registro de
-- cuándo se aceptó la versión actual, por las dudas.
alter table public.profiles add column if not exists terminos_version_aceptada integer not null default 0;
alter table public.profiles add column if not exists terminos_aceptados_at timestamptz;
alter table public.profiles drop column if exists terminos_aceptados;

-- "Latido" para saber quién está usando la plataforma ahora mismo (ver
-- reglas.md, "En línea ahora" en HQ Metales) -- distinto de
-- last_sign_in_at (que solo se actualiza al loguearse): el cliente pisa
-- esta columna cada 60s mientras la app está abierta y logueada
-- (useHeartbeat), así que sirve para saber quién está activo de verdad en
-- este momento, no solo quién inició sesión en algún momento del día.
alter table public.profiles add column if not exists ultima_actividad timestamptz;

create unique index if not exists profiles_cuit_unique_idx
  on public.profiles (cuit)
  where cuit is not null and cuit <> '';

alter table public.profiles enable row level security;

drop policy if exists "select_own_profile" on public.profiles;
create policy "select_own_profile"
  on public.profiles for select
  using (auth.uid() = id);

-- El "Contanos sobre vos" (descripcion) se muestra publico en el perfil de
-- cada persona -- mismo chequeo de lenguaje ofensivo que ya se le hace a
-- titulo/descripcion de publicaciones y al cuerpo de los mensajes (se
-- habia quedado afuera de este chequeo, se coló un insulto real ahi antes
-- de agregarlo).
drop policy if exists "insert_own_profile" on public.profiles;
create policy "insert_own_profile"
  on public.profiles for insert
  with check (auth.uid() = id and not public.contiene_insulto(descripcion));

drop policy if exists "update_own_profile" on public.profiles;
create policy "update_own_profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and not public.contiene_insulto(descripcion));

-- Publicaciones: los trabajos/artesanías puntuales que publica cada persona.
-- Una persona (profiles) puede tener muchas publicaciones.
create table if not exists public.publicaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  titulo text not null,
  categoria text not null,
  descripcion text,
  created_at timestamptz not null default now()
);

-- Borrado "blando" (pedido explícito del dueño): cuando alguien borra su
-- propia publicación desde "Mis publicaciones", no se borra la fila de
-- verdad -- se marca con deleted_at y listo. Así HQ Metales conserva el
-- historial completo de publicaciones y mensajes para siempre (los
-- mensajes/likes/denuncias no se cascadean porque la fila sigue
-- existiendo), en vez de perderlo apenas alguien borra algo. Solo el
-- super admin puede borrar de verdad, con admin_eliminar_publicacion (ver
-- más abajo), que sigue siendo un delete real.
alter table public.publicaciones add column if not exists deleted_at timestamptz;

-- Tipo de publicación: si la persona ofrece un trabajo/artesanía o si está
-- buscando que alguien se lo haga/venda. Se usa para diferenciar visualmente
-- las tarjetas en el buscador.
alter table public.publicaciones add column if not exists tipo text not null default 'ofrezco';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'publicaciones_tipo_check'
  ) then
    alter table public.publicaciones
      add constraint publicaciones_tipo_check check (tipo in ('ofrezco', 'busco'));
  end if;
end $$;

-- Fotos opcionales de la publicación (hasta 3, el tope se valida en el
-- cliente): guarda los paths dentro del bucket de Storage (no la URL
-- completa), la URL pública se arma en el cliente con getPublicUrl() -- así,
-- si el bucket cambia de nombre algún día, no hay que migrar datos.
alter table public.publicaciones add column if not exists foto_paths text[] not null default '{}';

-- Migración de la columna vieja foto_path (una sola foto) a foto_paths
-- (array). Guardado con un chequeo de information_schema para que sea
-- idempotente: la segunda vez que se corre este script, foto_path ya no
-- existe y este bloque no hace nada. Hay que dropear antes la vista
-- comunidad_publicaciones porque en la base ya depende de foto_path -- se
-- vuelve a crear más abajo, en su sección, con las columnas nuevas.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'publicaciones' and column_name = 'foto_path'
  ) then
    drop view if exists public.comunidad_publicaciones;
    update public.publicaciones
    set foto_paths = array[foto_path]
    where foto_path is not null and cardinality(foto_paths) = 0;
    alter table public.publicaciones drop column foto_path;
  end if;
end $$;

-- Bucket público para las fotos de publicaciones: no son datos sensibles
-- (mismo nivel de privacidad que nombre/ubicación), así que no hace falta
-- URLs firmadas -- se sirven por URL pública directa.
insert into storage.buckets (id, name, public)
values ('publicaciones-fotos', 'publicaciones-fotos', true)
on conflict (id) do nothing;

-- Cada persona sube/reemplaza/borra solo dentro de su propia carpeta
-- ({user_id}/...) -- patrón estándar de Supabase Storage.
drop policy if exists "insert_own_foto" on storage.objects;
create policy "insert_own_foto" on storage.objects for insert
  with check (
    bucket_id = 'publicaciones-fotos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "update_own_foto" on storage.objects;
create policy "update_own_foto" on storage.objects for update
  using (
    bucket_id = 'publicaciones-fotos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "delete_own_foto" on storage.objects;
create policy "delete_own_foto" on storage.objects for delete
  using (
    bucket_id = 'publicaciones-fotos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- El bucket es público: las fotos se ven por su dirección sin pasar por
-- esta policy. Esta policy solo decide quién puede LISTAR/leer objetos por la
-- API: cada persona, lo suyo (hace falta para borrar o reemplazar sus fotos).
-- Antes no tenía restricción y sin cuenta se podía listar el bucket entero
-- (ver reglas.md, "Comunidad abierta").
drop policy if exists "select_fotos_publicaciones" on storage.objects;
create policy "select_fotos_publicaciones" on storage.objects for select
  to authenticated
  using (
    bucket_id = 'publicaciones-fotos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

alter table public.publicaciones enable row level security;

drop policy if exists "select_own_publicaciones" on public.publicaciones;
create policy "select_own_publicaciones"
  on public.publicaciones for select
  using (auth.uid() = user_id);

-- No deja insertar si la persona está suspendida, si todavía no aceptó la
-- versión ACTUAL de los Términos y Condiciones (ver reglas.md, "Términos y
-- Condiciones"), o si el título/descripción tienen lenguaje ofensivo (ver
-- reglas.md, "Filtro de lenguaje ofensivo") -- chequeo a nivel de base de
-- datos, no solo en la interfaz: nada de esto se puede esquivar llamando a
-- la API directamente.
-- IMPORTANTE: el número de acá (">= N") tiene que coincidir siempre con
-- TERMINOS_VERSION_ACTUAL en web/src/constants/terminos.ts -- si se sube
-- ese número porque cambió el texto, hay que volver a correr este policy
-- con el número nuevo (mismo patrón que CATEGORIES/CATEGORY_COLORS).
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

drop policy if exists "update_own_publicaciones" on public.publicaciones;
create policy "update_own_publicaciones"
  on public.publicaciones for update
  using (auth.uid() = user_id);

-- Ya no existe una policy de delete para el dueño de la publicación: borrar
-- "de verdad" ahora es solo cosa del super admin (admin_eliminar_publicacion,
-- security definer). El botón "Eliminar" de "Mis publicaciones" hace un
-- update de deleted_at, cubierto por update_own_publicaciones más abajo.
drop policy if exists "delete_own_publicaciones" on public.publicaciones;

-- Editar título/rubro/descripción/tipo solo está permitido hasta 20
-- minutos después de creada la publicación (pedido explícito del dueño);
-- pasado ese tiempo solo se puede seguir agregando/quitando fotos, sin
-- límite de tiempo (por eso este chequeo no toca foto_paths). Va como
-- trigger y no como parte de update_own_publicaciones porque una policy
-- normal no puede comparar el valor VIEJO contra el NUEVO de cada columna,
-- solo el trigger tiene acceso a OLD/NEW. También revalida que no se
-- cuelen insultos al editar, mismo chequeo que ya hace insert_own_publicaciones.
-- Y la fecha de creación no se puede cambiar (con eso una publicación vieja
-- volvía a salir arriba del feed y se reabrían los 20 minutos de edición).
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

drop trigger if exists trigger_limitar_edicion_publicacion on public.publicaciones;
create trigger trigger_limitar_edicion_publicacion
  before update on public.publicaciones
  for each row execute function public.limitar_edicion_publicacion();

-- Me gusta de una publicación (estilo Instagram). No es dato sensible, así
-- que cualquier miembro autenticado puede ver quién dio like; lo que sí está
-- restringido es que cada quien solo puede dar/sacar su propio like.
create table if not exists public.publicacion_likes (
  publicacion_id uuid not null references public.publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (publicacion_id, user_id)
);

alter table public.publicacion_likes enable row level security;

-- Cada cuenta lee solo sus propios me gusta (para pintar el corazón lleno).
-- Antes cualquier cuenta podía leer la tabla entera y saber qué cuenta le dio
-- me gusta a qué publicación. Los totales salen de las vistas, que cuentan
-- todos igual.
drop policy if exists "select_likes" on public.publicacion_likes;
create policy "select_likes"
  on public.publicacion_likes for select
  using (auth.uid() = user_id);

drop policy if exists "insert_own_like" on public.publicacion_likes;
create policy "insert_own_like"
  on public.publicacion_likes for insert
  with check (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.suspendido_hasta is not null and p.suspendido_hasta > now()
    )
  );

drop policy if exists "delete_own_like" on public.publicacion_likes;
create policy "delete_own_like"
  on public.publicacion_likes for delete
  using (auth.uid() = user_id);

revoke all on public.publicacion_likes from anon;
grant select, insert, delete on public.publicacion_likes to authenticated;

-- Conteo de likes por publicación, para que "Mis publicaciones" (que
-- consulta la tabla publicaciones directo, no la vista de comunidad) pueda
-- traerlo con una sola query extra.
create or replace view public.publicaciones_likes_count as
  select publicacion_id, count(*) as cantidad
  from public.publicacion_likes
  group by publicacion_id;

revoke all on public.publicaciones_likes_count from anon, authenticated;
grant select on public.publicaciones_likes_count to authenticated;

-- Publicaciones guardadas/favoritas -- a diferencia de los likes, esto SÍ es
-- privado (nadie más necesita ver qué guardó cada quien), por eso el select
-- está restringido a la propia fila, no "using (true)" como los likes.
create table if not exists public.publicaciones_guardadas (
  publicacion_id uuid not null references public.publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (publicacion_id, user_id)
);

alter table public.publicaciones_guardadas enable row level security;

drop policy if exists "select_own_guardadas" on public.publicaciones_guardadas;
create policy "select_own_guardadas"
  on public.publicaciones_guardadas for select
  using (auth.uid() = user_id);

drop policy if exists "insert_own_guardada" on public.publicaciones_guardadas;
create policy "insert_own_guardada"
  on public.publicaciones_guardadas for insert
  with check (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.suspendido_hasta is not null and p.suspendido_hasta > now()
    )
  );

drop policy if exists "delete_own_guardada" on public.publicaciones_guardadas;
create policy "delete_own_guardada"
  on public.publicaciones_guardadas for delete
  using (auth.uid() = user_id);

revoke all on public.publicaciones_guardadas from anon;
grant select, insert, delete on public.publicaciones_guardadas to authenticated;

-- Mensajes privados entre miembros, siempre atados a una publicación (para
-- que quien recibe sepa a cuál se refiere si tiene varias). No hay tabla de
-- "conversaciones": el hilo se arma en el cliente agrupando por
-- (publicacion_id, la otra persona).
create table if not exists public.mensajes (
  id uuid primary key default gen_random_uuid(),
  publicacion_id uuid not null references public.publicaciones (id) on delete cascade,
  remitente_id uuid not null references auth.users (id) on delete cascade,
  destinatario_id uuid not null references auth.users (id) on delete cascade,
  cuerpo text not null,
  created_at timestamptz not null default now(),
  leido_at timestamptz,
  constraint mensajes_no_autoenvio check (remitente_id <> destinatario_id)
);

alter table public.mensajes enable row level security;

drop policy if exists "select_mis_mensajes" on public.mensajes;
create policy "select_mis_mensajes"
  on public.mensajes for select
  using (auth.uid() = remitente_id or auth.uid() = destinatario_id);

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

-- Mismo requisito de Términos y Condiciones que insert_own_publicaciones
-- (ver ese comentario) -- el número (">= N") tiene que coincidir con
-- TERMINOS_VERSION_ACTUAL. También bloquea mensajes con lenguaje ofensivo
-- (ver reglas.md, "Filtro de lenguaje ofensivo"), y pide la publicación de
-- por medio (ver la función de arriba).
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

-- Límite anti-spam: como mucho 10 CONTACTOS NUEVOS por hora (personas a las
-- que esta cuenta nunca le escribió antes, sin importar la publicación) --
-- pedido explícito del dueño, para frenar a alguien mandando el mismo
-- mensaje a medio directorio sin agregar fricción a una conversación real.
-- A propósito NO limita mensajes dentro de una conversación ya empezada
-- (volver a escribirle a alguien con quien ya se habló nunca cuenta acá),
-- así que un ida-y-vuelta normal nunca lo toca. Va como trigger y no como
-- parte de la policy porque necesita contar filas existentes, algo que
-- "with check" no puede hacer.
create or replace function public.limitar_mensajes_nuevos()
returns trigger
language plpgsql
as $$
declare
  ya_se_conocian boolean;
  contactos_nuevos_ultima_hora integer;
begin
  select exists(
    select 1 from public.mensajes m
    where m.remitente_id = new.remitente_id and m.destinatario_id = new.destinatario_id
  ) into ya_se_conocian;

  if not ya_se_conocian then
    -- Cuenta destinatarios cuyo PRIMER mensaje de esta cuenta cayó dentro de
    -- la última hora -- no todos los mensajes mandados en la última hora,
    -- para no contar de nuevo a alguien con quien ya se venía hablando de
    -- antes solo porque hoy le siguió escribiendo.
    select count(*) into contactos_nuevos_ultima_hora
    from (
      select destinatario_id, min(created_at) as primer_contacto
      from public.mensajes
      where remitente_id = new.remitente_id
      group by destinatario_id
    ) primeros_contactos
    where primer_contacto >= now() - interval '1 hour';

    if contactos_nuevos_ultima_hora >= 10 then
      raise exception 'Alcanzaste el límite de mensajes a personas nuevas por hora. Podés seguir escribiéndole a alguien con quien ya hablaste, o esperar un rato.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trigger_limitar_mensajes_nuevos on public.mensajes;
create trigger trigger_limitar_mensajes_nuevos
  before insert on public.mensajes
  for each row execute function public.limitar_mensajes_nuevos();

-- El destinatario puede marcar un mensaje como leído, pero no puede
-- reescribir su contenido: se restringe el update a nivel de columna,
-- además de la política de RLS.
revoke update on public.mensajes from authenticated;
grant update (leido_at) on public.mensajes to authenticated;

drop policy if exists "marcar_leido" on public.mensajes;
create policy "marcar_leido"
  on public.mensajes for update
  using (auth.uid() = destinatario_id)
  with check (auth.uid() = destinatario_id);

grant select, insert on public.mensajes to authenticated;
revoke all on public.mensajes from anon;

-- Vista con los datos de nombre/apellido de ambas puntas y el título de la
-- publicación, para no tener que exponer profiles.select a cualquiera: el
-- "where" de acá adentro reemplaza a la RLS de profiles/mensajes (mismo
-- mecanismo que ya usa comunidad_publicaciones).
-- El apellido sale solo con la inicial, igual que en el resto de la
-- comunidad (antes salía completo y alcanzaba con mandarle un mensaje a
-- alguien para leerlo). HQ Metales lo ve completo en admin_listar_mensajes.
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

-- Las reseñas/calificaciones entre miembros se eliminaron por completo de la
-- plataforma -- decisión de raíz de Bruno (dueño del proyecto). No quedó
-- nada del concepto: ni tabla, ni vista, ni función de admin, ni pantalla.
-- Este drop está acá (y no simplemente borrado del archivo) porque el
-- esquema se corre sobre una base que ya existe: sin él, la tabla vieja
-- quedaría dando vueltas con sus datos. "cascade" se lleva puestas las
-- policies y cualquier vista que dependiera de ella. Es seguro volver a
-- correrlo: si la tabla ya no está, no hace nada.
drop table if exists public.resenas cascade;

-- Denuncias entre miembros (ver reglas.md, "Denuncias"): solo se puede
-- denunciar tras haber intercambiado mensajes reales con esa persona sobre
-- esa publicación puntual, y es visible solo para HQ Metales (nunca para
-- otros miembros). "motivo" es un valor fijo de una lista cerrada (ver
-- MOTIVOS_DENUNCIA en web/src/constants/denuncias.ts, tiene que coincidir
-- con el check de acá abajo) para poder filtrar/entender de un vistazo sin
-- depender de que la persona describa bien el problema en texto libre.
create table if not exists public.denuncias (
  id uuid primary key default gen_random_uuid(),
  publicacion_id uuid not null references public.publicaciones (id) on delete cascade,
  denunciante_id uuid not null references auth.users (id) on delete cascade,
  denunciado_id uuid not null references auth.users (id) on delete cascade,
  motivo text not null,
  comentario text,
  created_at timestamptz not null default now(),
  constraint denuncias_motivo_valido check (
    motivo in ('estafa', 'producto_no_coincide', 'lenguaje_inapropiado', 'acoso', 'spam', 'otro')
  ),
  constraint denuncias_no_autodenuncia check (denunciante_id <> denunciado_id),
  constraint denuncias_unica_por_publicacion unique (denunciante_id, publicacion_id)
);

alter table public.denuncias enable row level security;

-- Nadie puede leer denuncias por API directa, ni siquiera la propia (mismo
-- criterio que "super_admins"/"impersonaciones") -- solo se accede a través
-- de admin_listar_denuncias(), gateada por es_super_admin().
drop policy if exists "select_denuncias" on public.denuncias;
create policy "select_denuncias"
  on public.denuncias for select
  using (false);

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

revoke all on public.denuncias from anon;
grant select, insert on public.denuncias to authenticated;

-- "Contactos" (clicks en WhatsApp/Instagram/email desde el modal de
-- contacto) se eliminó de raíz: el botón que los generaba ya no existe --
-- ahora todo el contacto entre miembros pasa por la mensajería interna
-- (public.mensajes), así que esta tabla quedaba sin nada que la siga
-- alimentando. Se dropea junto con lo que dependía de ella
-- (admin_stats_contactos_por_dia, la columna contactos_recibidos de
-- admin_listar_miembros y el gráfico/tarjeta/columna correspondientes en
-- HQ Metales). Si en algún momento se vuelve a pedir medir tráfico, el
-- historial de git tiene la implementación completa anterior.
drop function if exists public.admin_stats_contactos_por_dia();
drop table if exists public.contactos cascade;

-- Vista de la comunidad para miembros: une cada publicación con los datos
-- públicos de su autor. Nunca incluye dni, cuit ni el email de la cuenta --
-- **ni la dirección exacta**: solo se expone "provincia" (ej. "CABA"), nunca
-- "ubicacion" completa (eso quedó guardando la dirección con calle y altura,
-- que solo debe ver el dueño del perfil y HQ Metales). Tampoco whatsapp,
-- instagram ni contacto_email (sacados en dic-2026: no se muestran desde que
-- el contacto es solo por mensajería interna, pero seguían viajando por la
-- API a cualquier cuenta). Se otorga SOLO a "authenticated"; los visitantes
-- sin cuenta usan comunidad_publicaciones_publica (ver "Comunidad abierta"
-- más abajo). Tampoco muestra publicaciones de alguien suspendido mientras
-- dure la suspensión.
-- Se dropea antes de recrear (en vez de "create or replace") porque Postgres
-- no permite reordenar/insertar/cambiar columnas en el medio de una vista
-- existente con "or replace", solo agregar al final.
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

-- Mini perfil público por persona (ver reglas.md, "Mini perfil público"):
-- se accede clickeando el nombre de alguien en un resultado de búsqueda.
-- Nunca expone dni, cuit, email de cuenta ni la dirección exacta -- mismo
-- criterio que comunidad_publicaciones. Del apellido, solo la inicial.
-- IMPORTANTE: solo lectura ("revoke all" también a authenticated). Una vista
-- de una sola tabla se puede modificar a través de la API, y como corre con
-- los permisos de su dueño, eso salteaba la seguridad de profiles: hasta
-- diciembre 2026 cualquier cuenta podía cambiar o borrar perfiles ajenos por
-- acá, y hasta quedarse con el perfil de otra persona y leer su DNI, mail,
-- celular y dirección (arreglado en producción el 27/12/2026).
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

-- Conteo público de miembros, para la portada. Es un número (via una
-- función security definer), nunca filas.
create or replace function public.contar_miembros()
returns bigint
language sql
security definer
set search_path = public
as $$
  select count(*) from public.profiles;
$$;

grant execute on function public.contar_miembros() to anon, authenticated;

-- Uso de los límites del plan gratuito, para el chequeo semanal automático
-- (.github/workflows/chequeo-semanal.yml) -- ver reglas.md, "Avisos de
-- capacidad". Se mide directo por SQL en vez de con la Management API de
-- Supabase, que necesitaría un token de administración de la cuenta entera:
-- así el chequeo semanal no tiene que guardar ese token en ningún lado.
--
-- Devuelve SOLO números agregados de infraestructura -- ni un dato de
-- ninguna persona. Por eso se puede otorgar a "anon" sin riesgo (el chequeo
-- semanal corre sin sesión de usuario, con la misma clave publishable que ya
-- es pública). Lo único que se "filtra" es cuánto pesa la base, que no dice
-- nada de nadie.
--
-- Ojo: el egress (los datos servidos hacia afuera, el límite que más rápido
-- se agota con las fotos) NO se puede medir desde acá -- es un dato de la
-- infraestructura de Supabase, solo visible en su panel de facturación.
create or replace function public.uso_plataforma()
returns table (
  base_bytes bigint,
  fotos_bytes bigint,
  fotos_cantidad bigint,
  mensajes_mes bigint,
  denuncias_mes bigint
)
language sql
security definer
set search_path = public
as $$
  select
    pg_database_size(current_database()),
    (select coalesce(sum((o.metadata->>'size')::bigint), 0)
       from storage.objects o where o.bucket_id = 'publicaciones-fotos'),
    (select count(*) from storage.objects o where o.bucket_id = 'publicaciones-fotos'),
    -- Sirve para estimar los mails de Resend: se manda uno por mensaje
    -- nuevo (agrupando los de una misma conversación dentro de 5 minutos,
    -- así que esto es una cota máxima, nunca menos que lo real).
    (select count(*) from public.mensajes m where m.created_at >= date_trunc('month', now())),
    (select count(*) from public.denuncias d where d.created_at >= date_trunc('month', now()));
$$;

grant execute on function public.uso_plataforma() to anon, authenticated;

revoke all on public.comunidad_publicaciones from anon;
grant select on public.comunidad_publicaciones to authenticated;

-- Súper admins: quiénes pueden ver el panel de administración de la
-- comunidad. Nadie puede leer esta tabla directamente vía API (no tiene
-- política de select); solo se consulta indirectamente a través de
-- es_super_admin(), que es security definer.
create table if not exists public.super_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.super_admins enable row level security;

create or replace function public.es_super_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists(select 1 from public.super_admins where user_id = auth.uid());
$$;

-- Gestión de súper admins desde HQ Metales (sección "Seguridad"), para no
-- depender de correr un insert a mano en el SQL Editor cada vez.
create or replace function public.admin_listar_super_admins()
returns table (user_id uuid, nombre text, apellido text, email text)
language sql
security definer
set search_path = public
as $$
  select sa.user_id, p.nombre, p.apellido, p.email
  from public.super_admins sa
  join public.profiles p on p.id = sa.user_id
  where public.es_super_admin();
$$;

grant execute on function public.admin_listar_super_admins() to authenticated;

create or replace function public.admin_agregar_super_admin(target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;
  insert into public.super_admins (user_id) values (target_id)
  on conflict (user_id) do nothing;
end;
$$;

grant execute on function public.admin_agregar_super_admin(uuid) to authenticated;

-- No deja quitar al último súper admin, para que la comunidad nunca se
-- quede sin nadie que pueda entrar a HQ Metales.
create or replace function public.admin_quitar_super_admin(target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;
  if (select count(*) from public.super_admins) <= 1 then
    raise exception 'No se puede quitar al último súper admin';
  end if;
  delete from public.super_admins where user_id = target_id;
end;
$$;

grant execute on function public.admin_quitar_super_admin(uuid) to authenticated;

grant execute on function public.es_super_admin() to authenticated;

-- Registro de auditoría de "Ver como" (HQ Metales > tabla de miembros,
-- botón "Ver como") -- pedido explícito del dueño para que quede trazado
-- quién entró a la cuenta de quién y cuándo. Nadie la lee por API directa,
-- ni siquiera el propio super admin (mismo criterio que super_admins y
-- contactos): el insert lo hace la Edge Function ver-como con la
-- service_role key, que bypassea RLS. Se consulta directo desde el SQL
-- Editor de Supabase si hace falta revisarla.
create table if not exists public.impersonaciones (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.impersonaciones enable row level security;
revoke all on public.impersonaciones from anon, authenticated;

-- Listado completo de miembros para el panel de admin, incluida su última
-- conexión (auth.users.last_sign_in_at no es accesible directo vía API; esta
-- función security definer lo expone, pero solo devuelve filas si quien
-- llama es super admin).
-- Se dropea antes de recrear porque Postgres no permite cambiar el "returns
-- table" de una función existente con "or replace" (a diferencia de las
-- vistas, acá ni siquiera se puede agregar una columna al final).
drop function if exists public.admin_listar_miembros();
create or replace function public.admin_listar_miembros()
returns table (
  id uuid,
  nombre text,
  apellido text,
  dni text,
  email text,
  ubicacion text,
  ciudad text,
  created_at timestamptz,
  ultima_conexion timestamptz,
  ultima_actividad timestamptz,
  suspendido_hasta timestamptz,
  mensajes_recibidos bigint,
  whatsapp text,
  instagram text,
  contacto_email text,
  terminos_version_aceptada integer
)
language sql
security definer
set search_path = public
as $$
  select p.id, p.nombre, p.apellido, p.dni, p.email, p.ubicacion, p.ciudad, p.created_at,
         u.last_sign_in_at, p.ultima_actividad, p.suspendido_hasta,
         (select count(*) from public.mensajes m where m.destinatario_id = p.id),
         p.whatsapp, p.instagram, p.contacto_email, p.terminos_version_aceptada
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.es_super_admin();
$$;

grant execute on function public.admin_listar_miembros() to authenticated;

-- Suspender (o reactivar, pasando hasta = null) a un miembro. Verifica adentro
-- que quien llama sea super admin; si no lo es, no hace nada y no rompe nada
-- (no se usa RLS acá porque profiles.update ya está limitado al dueño de la
-- fila, así que un admin necesita esta función para poder tocar filas ajenas).
create or replace function public.admin_suspender_usuario(target_id uuid, hasta timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;
  update public.profiles set suspendido_hasta = hasta where id = target_id;
end;
$$;

grant execute on function public.admin_suspender_usuario(uuid, timestamptz) to authenticated;

-- La suspensión solo la cambia HQ Metales (la función de arriba). Sin esto,
-- quien estaba suspendido podía sacársela solo actualizando su propia fila de
-- profiles por la API (update_own_profile deja tocar cualquier columna de la
-- fila propia). Desde el SQL Editor (sin usuario) se puede igual.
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

-- Elimina el perfil de un miembro (y en cascada sus publicaciones). OJO: esto
-- NO elimina la cuenta de autenticación (auth.users) -- eso requiere la
-- service_role key, que nunca debe vivir en el cliente. La persona podría
-- volver a entrar, pero sin perfil (se le pediría completarlo de nuevo). Para
-- borrar la cuenta de verdad, hay que hacerlo a mano desde Supabase Dashboard
-- > Authentication > Users.
create or replace function public.admin_eliminar_perfil(target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;
  delete from public.profiles where id = target_id;
end;
$$;

grant execute on function public.admin_eliminar_perfil(uuid) to authenticated;

-- Estadísticas para los gráficos del panel de admin.
create or replace function public.admin_stats_categorias()
returns table (categoria text, cantidad bigint)
language sql
security definer
set search_path = public
as $$
  select categoria, count(*) as cantidad
  from public.publicaciones
  where public.es_super_admin()
  group by categoria
  order by cantidad desc;
$$;

grant execute on function public.admin_stats_categorias() to authenticated;

create or replace function public.admin_stats_altas_por_dia()
returns table (dia date, cantidad bigint)
language sql
security definer
set search_path = public
as $$
  select date_trunc('day', created_at)::date as dia, count(*) as cantidad
  from public.profiles
  where public.es_super_admin()
  group by dia
  order by dia;
$$;

grant execute on function public.admin_stats_altas_por_dia() to authenticated;

create or replace function public.admin_stats_mensajes_por_dia()
returns table (dia date, cantidad bigint)
language sql
security definer
set search_path = public
as $$
  select date_trunc('day', created_at)::date as dia, count(*) as cantidad
  from public.mensajes
  where public.es_super_admin()
  group by dia
  order by dia;
$$;

grant execute on function public.admin_stats_mensajes_por_dia() to authenticated;

-- Listado completo de mensajes de la plataforma, para que HQ Metales tenga
-- acceso al total de los mensajes (no solo estadísticas agregadas).
-- Se dropea antes de recrear (no alcanza con "or replace" para cambiar el
-- "returns table") porque se agregan los ids de remitente/destinatario/
-- publicación (para poder armar el hilo completo entre dos personas desde
-- la tabla de HQ, ver "Ver charla").
drop function if exists public.admin_listar_mensajes();
create or replace function public.admin_listar_mensajes()
returns table (
  id uuid,
  created_at timestamptz,
  publicacion_id uuid,
  publicacion_titulo text,
  remitente_id uuid,
  remitente_nombre text,
  remitente_apellido text,
  destinatario_id uuid,
  destinatario_nombre text,
  destinatario_apellido text,
  cuerpo text,
  publicacion_eliminada_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    m.id, m.created_at, pub.id, pub.titulo,
    rem.id, rem.nombre, rem.apellido,
    dest.id, dest.nombre, dest.apellido,
    m.cuerpo,
    pub.deleted_at
  from public.mensajes m
  join public.publicaciones pub on pub.id = m.publicacion_id
  join public.profiles rem on rem.id = m.remitente_id
  join public.profiles dest on dest.id = m.destinatario_id
  where public.es_super_admin()
  order by m.created_at desc;
$$;

grant execute on function public.admin_listar_mensajes() to authenticated;

-- Las reseñas se eliminaron por completo (ver el drop table más arriba), así
-- que admin_listar_resenas() ya no existe -- se dropea acá por si quedó
-- creada de una corrida anterior de este mismo script.
drop function if exists public.admin_listar_resenas();

-- Listado completo de denuncias para HQ Metales -- ver reglas.md,
-- "Denuncias". Esta función es el único acceso: la tabla denuncias no tiene
-- ninguna policy de select para authenticated.
-- denunciante_id y denunciante_whatsapp se agregaron para poder escribirle
-- al denunciante desde HQ Metales (botón "Mensaje" en la tabla de Denuncias,
-- ver reglas.md) y para mostrar su celular en la tabla, sin tener que
-- exponer su email (eso lo resuelve del lado del servidor la Edge Function
-- notificar-denuncia-respuesta, con la service_role key).
drop function if exists public.admin_listar_denuncias();
create or replace function public.admin_listar_denuncias()
returns table (
  id uuid,
  created_at timestamptz,
  publicacion_titulo text,
  denunciante_id uuid,
  denunciante_nombre text,
  denunciante_apellido text,
  denunciante_dni text,
  denunciante_whatsapp text,
  denunciado_id uuid,
  denunciado_nombre text,
  denunciado_apellido text,
  denunciado_dni text,
  motivo text,
  comentario text
)
language sql
security definer
set search_path = public
as $$
  select
    d.id, d.created_at, pub.titulo,
    denunciante.id, denunciante.nombre, denunciante.apellido, denunciante.dni, denunciante.whatsapp,
    denunciado.id, denunciado.nombre, denunciado.apellido, denunciado.dni,
    d.motivo, d.comentario
  from public.denuncias d
  join public.publicaciones pub on pub.id = d.publicacion_id
  join public.profiles denunciante on denunciante.id = d.denunciante_id
  join public.profiles denunciado on denunciado.id = d.denunciado_id
  where public.es_super_admin()
  order by d.created_at desc;
$$;

grant execute on function public.admin_listar_denuncias() to authenticated;

-- Listado completo de publicaciones (incluye datos del autor, para poder
-- buscar por usuario) y función para eliminarlas -- ver reglas.md,
-- "Moderación de publicaciones desde HQ Metales".
drop function if exists public.admin_listar_publicaciones();
create or replace function public.admin_listar_publicaciones()
returns table (
  id uuid,
  created_at timestamptz,
  titulo text,
  categoria text,
  tipo text,
  descripcion text,
  autor_id uuid,
  autor_nombre text,
  autor_apellido text,
  autor_email text,
  autor_dni text,
  likes_count bigint,
  deleted_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    pub.id, pub.created_at, pub.titulo, pub.categoria, pub.tipo, pub.descripcion,
    prof.id, prof.nombre, prof.apellido, prof.email, prof.dni,
    (select count(*) from public.publicacion_likes pl where pl.publicacion_id = pub.id),
    pub.deleted_at
  from public.publicaciones pub
  join public.profiles prof on prof.id = pub.user_id
  where public.es_super_admin()
  order by pub.created_at desc;
$$;

grant execute on function public.admin_listar_publicaciones() to authenticated;

create or replace function public.admin_eliminar_publicacion(target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;
  delete from public.publicaciones where id = target_id;
end;
$$;

grant execute on function public.admin_eliminar_publicacion(uuid) to authenticated;

-- ===== Comunidad abierta + estadísticas (inicio) =====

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

-- ===== Comunidad abierta + estadísticas (fin) =====

-- ===== Contactá a un administrador =====
-- Consultas con fotos de los miembros a HQ Metales. Ver reglas.md,
-- "Contactá a un administrador". Lo mismo que
-- supabase/contacto-administrador.sql (salvo el paso 4, ver ahí).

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
-- copiando el de las denuncias, que ya funciona (ver reglas.md): así la
-- dirección y la clave del pedido no quedan escritas en ningún archivo. En una
-- base nueva todavía no hay avisos por mail: se avisa y se sigue (hay que
-- crear primero el de denuncias y volver a correr esto, o correr
-- supabase/contacto-administrador.sql).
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

  if v_def is null then
    raise notice 'Falta el aviso por mail de las consultas al administrador: primero hay que crear el de las denuncias.';
    return;
  end if;

  v_nueva := regexp_replace(v_def, '^CREATE TRIGGER ("[^"]+"|\S+) ', 'CREATE TRIGGER "notificar-consulta" ');
  v_nueva := replace(v_nueva, ' ON public.denuncias ', ' ON public.consultas_admin ');
  v_nueva := replace(v_nueva, '/functions/v1/notificar-denuncia', '/functions/v1/notificar-consulta');

  if v_nueva is null
    or v_nueva not like 'CREATE TRIGGER "notificar-consulta" %'
    or v_nueva not like '% ON public.consultas_admin %'
    or v_nueva not like '%/functions/v1/notificar-consulta%'
    or v_nueva like '%denuncia%'
  then
    raise exception 'No se pudo armar el aviso por mail de las consultas.';
  end if;

  execute v_nueva;
end $$;

-- ===== Contactá a un administrador (fin) =====

-- ===== Avisos por mail blindados (28/12/2026; espejo de supabase/blindar-avisos.sql) =====
-- Las Edge Functions de aviso (v2) vuelven a leer la fila por su id y la
-- marcan en avisado_at antes de mandar el mail; si ya estaba marcada, no
-- mandan nada. Los miembros no la pueden cambiar (en mensajes y
-- consultas_admin solo pueden modificar leido_at; en denuncias no hay update)
-- y al crear la fila arranca siempre vacía. Ver reglas.md, "Avisos por mail
-- blindados".
alter table public.mensajes add column if not exists avisado_at timestamptz;
alter table public.denuncias add column if not exists avisado_at timestamptz;
alter table public.consultas_admin add column if not exists avisado_at timestamptz;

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

-- ===== Avisos por mail blindados (fin) =====

-- ===== Avisos de me gusta (campanita) (29/12/2026; espejo de supabase/avisos-me-gusta.sql) =====
-- La campanita del encabezado: cuántos me gusta recibieron mis publicaciones
-- en el último mes, sin decir quién los dio. Ver reglas.md, "Avisos de me
-- gusta (campanita)".
-- 1) Hasta cuándo vio cada persona sus avisos de me gusta. Nadie la lee ni la
--    escribe directo: solo las dos funciones de abajo, cada una con la fila
--    de quien la llama.
create table if not exists public.avisos_vistos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  me_gusta_vistos_at timestamptz not null default now()
);

alter table public.avisos_vistos enable row level security;
revoke all on public.avisos_vistos from anon, authenticated;

-- 2) Los me gusta que recibieron MIS publicaciones en los últimos 30 días,
--    agrupados por publicación y por día (en hora argentina). Solo
--    cantidades: nunca quién los dio. "nuevos" = los que llegaron después de
--    la última vez que abrí la campanita (si nunca la abrí, todos).
--    No cuenta los me gusta que alguien se haya dado a sí mismo.
create or replace function public.mis_avisos_me_gusta()
returns table (
  publicacion_id uuid,
  titulo text,
  dia date,
  cantidad integer,
  nuevos integer,
  ultimo_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with yo as (
    select auth.uid() as id
  ),
  visto as (
    select v.me_gusta_vistos_at as hasta
    from public.avisos_vistos v
    join yo on v.user_id = yo.id
  )
  select p.id,
         p.titulo,
         (l.created_at at time zone 'America/Argentina/Buenos_Aires')::date as dia,
         count(*)::integer as cantidad,
         count(*) filter (
           where not exists (select 1 from visto) or l.created_at > (select hasta from visto)
         )::integer as nuevos,
         max(l.created_at) as ultimo_at
  from public.publicacion_likes l
  join public.publicaciones p on p.id = l.publicacion_id
  join yo on p.user_id = yo.id
  where l.user_id <> yo.id
    and l.created_at >= now() - interval '30 days'
  group by p.id, p.titulo, (l.created_at at time zone 'America/Argentina/Buenos_Aires')::date
  order by max(l.created_at) desc
  limit 30;
$$;

revoke all on function public.mis_avisos_me_gusta() from public, anon;
grant execute on function public.mis_avisos_me_gusta() to authenticated;

-- 3) "Ya los vi": se llama al abrir la campanita, con la fecha del último me
--    gusta que se mostró (p_hasta). Así uno que llega justo mientras se abre
--    la lista no se marca como visto sin haberse mostrado. Nunca va para
--    atrás ni más allá de ahora. El sitio manda la fecha tal cual la
--    devolvió la lista, con microsegundos: recortada a milésimas, ese último
--    me gusta quedaría después de "visto hasta" y seguiría como nuevo.
create or replace function public.marcar_avisos_me_gusta_vistos(p_hasta timestamptz default null)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_hasta timestamptz := least(coalesce(p_hasta, now()), now());
begin
  if auth.uid() is null then
    return;
  end if;
  insert into public.avisos_vistos (user_id, me_gusta_vistos_at)
  values (auth.uid(), v_hasta)
  on conflict (user_id) do update
    set me_gusta_vistos_at = greatest(public.avisos_vistos.me_gusta_vistos_at, excluded.me_gusta_vistos_at);
end;
$$;

revoke all on function public.marcar_avisos_me_gusta_vistos(timestamptz) from public, anon;
grant execute on function public.marcar_avisos_me_gusta_vistos(timestamptz) to authenticated;

-- ===== Avisos de me gusta (campanita) (fin) =====

-- ===== Estadísticas: "Hoy" y quiénes entraron (31/12/2026; espejo de supabase/estadisticas-hoy.sql) =====
-- (admin_estadisticas() se actualizó en su lugar, más arriba.)
-- Quiénes entraron en el período (HQ Metales > Estadísticas, al tocar un
-- recuadro de visitas). Solo súper admins. Devuelve dos listas:
--   "visitantes": uno por navegador, SIN nombres ni ningún identificador (el
--   registro de visitas no guarda la cuenta de nadie): a qué hora entró, de
--   qué aparato, de dónde llegó (la primera vez en el período), cuántas
--   veces entró, cuántas páginas vio, si vio los trabajos o no pasó de la
--   portada, y si entró con su cuenta o sin registro. Las definiciones son
--   las mismas de admin_estadisticas() (ver por_visitante), así cada lista
--   suma lo mismo que su recuadro. Sin los navegadores del equipo.
--   "miembros": los que se conectaron en el período, con nombre y la hora de
--   su última conexión (profiles.ultima_actividad: la pisa el sitio cada
--   minuto mientras la persona está con la sesión iniciada). Sin los súper
--   admins.
-- Cada lista trae como mucho 300 filas (las más recientes) y el total.
create or replace function public.admin_visitantes(p_dias integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  zona constant text := 'America/Argentina/Buenos_Aires';
  v_dias integer := least(greatest(coalesce(p_dias, 1), 1), 90);
  v_hoy date := (now() at time zone zona)::date;
  v_desde_dia date := v_hoy - (v_dias - 1);
  v_desde timestamptz := v_desde_dia::timestamp at time zone zona;
  v_tope constant integer := 300;
  v_visitantes jsonb;
  v_miembros jsonb;
begin
  if not public.es_super_admin() then
    raise exception 'No autorizado';
  end if;

  with equipo as (
    select distinct e.visitante
    from public.visitas_eventos e
    where e.es_equipo
  ),
  ev as (
    select e.*
    from public.visitas_eventos e
    where e.creado_at >= v_desde
      and not exists (select 1 from equipo q where q.visitante = e.visitante)
  ),
  por_visitante as (
    select e.visitante,
           min(e.creado_at) as primera,
           max(e.creado_at) as ultima,
           count(distinct e.sesion) as veces,
           count(*) filter (where e.evento = 'vista') as paginas,
           count(distinct e.perfil_id) as perfiles,
           coalesce(bool_or(e.ruta in ('/buscar', '/perfil/:id')), false) as vio_trabajos,
           coalesce(bool_or(e.ruta is not null and e.ruta <> '/'), false) as paso_portada,
           coalesce(bool_or(e.evento = 'ingreso'
                            or (e.ruta is not null and e.ruta not in ('/', '/buscar', '/perfil/:id'))), false) as con_cuenta,
           coalesce(bool_or(e.evento = 'ingreso' and e.cuenta_nueva), false) as cuenta_nueva,
           coalesce(bool_or(e.evento = 'sin_cuenta'), false) as intento,
           coalesce(bool_or(e.evento = 'registro_abierto'), false) as abrio_registro,
           (array_agg(e.dispositivo order by e.creado_at, e.id) filter (where e.dispositivo is not null))[1] as dispositivo,
           (array_agg(e.origen order by e.creado_at, e.id) filter (where e.origen is not null))[1] as origen
    from ev e
    group by e.visitante
  )
  select jsonb_build_object(
    'total', (select count(*) from por_visitante),
    'filas', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'primera', x.primera,
               'ultima', x.ultima,
               'veces', x.veces,
               'paginas', x.paginas,
               'perfiles', x.perfiles,
               'vio_trabajos', x.vio_trabajos,
               'solo_portada', not x.paso_portada,
               'con_cuenta', x.con_cuenta,
               'cuenta_nueva', x.cuenta_nueva,
               'intento', x.intento,
               'abrio_registro', x.abrio_registro,
               'dispositivo', x.dispositivo,
               'origen', x.origen
             ) order by x.primera desc, x.visitante), '[]'::jsonb)
      from (
        select * from por_visitante
        order by primera desc, visitante
        limit v_tope
      ) x
    )
  ) into v_visitantes;

  select jsonb_build_object(
    'total', (
      select count(*) from public.profiles p
      where p.ultima_actividad >= v_desde
        and not exists (select 1 from public.super_admins s where s.user_id = p.id)
    ),
    'filas', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', x.id,
               'nombre', x.nombre,
               'apellido', x.apellido,
               'ultima_actividad', x.ultima_actividad
             ) order by x.ultima_actividad desc, x.id), '[]'::jsonb)
      from (
        select p.id, p.nombre, p.apellido, p.ultima_actividad
        from public.profiles p
        where p.ultima_actividad >= v_desde
          and not exists (select 1 from public.super_admins s where s.user_id = p.id)
        order by p.ultima_actividad desc, p.id
        limit v_tope
      ) x
    )
  ) into v_miembros;

  return jsonb_build_object(
    'generado_at', now(),
    'dias', v_dias,
    'desde', v_desde_dia,
    'hasta', v_hoy,
    'tope', v_tope,
    'visitantes', v_visitantes,
    'miembros', v_miembros
  );
end;
$$;

revoke all on function public.admin_visitantes(integer) from public, anon;
grant execute on function public.admin_visitantes(integer) to authenticated;

-- ===== Estadísticas: "Hoy" y quiénes entraron (fin) =====

-- Después de correr todo lo de arriba, para convertir a alguien en súper
-- admin: que se registre normalmente en el sitio con su email, y después
-- correr (reemplazando el email):
--
-- insert into public.super_admins (user_id)
-- select id from auth.users where email = 'bruno@metalesjulio.com.ar'
-- on conflict (user_id) do nothing;
