-- Estadísticas: "Hoy" y quiénes entraron (31/12/2026). Ver reglas.md,
-- "HQ: Estadísticas".
--
-- Pedido de Alan: que el período arranque en "Hoy", separar a los que
-- vieron los trabajos de los que se fueron sin mirar, y poder ver quiénes
-- entraron. Este archivo:
--
--   1) Vuelve a crear admin_estadisticas() con todo lo de antes, más:
--      cuántos vieron los trabajos (Buscar o un perfil), cuántos no pasaron
--      de la portada, de dónde llegó cada visitante (por navegador, para que
--      sume justo el total) y desde qué día se miden las visitas. "Con su
--      cuenta" ahora también cuenta a quien ya tenía la sesión iniciada de
--      antes (por ejemplo, una pestaña abierta desde el día anterior).
--      La misma función, igual, queda en supabase/comunidad-abierta.sql (si
--      alguna vez se vuelve a correr ese archivo, no se pierde esto).
--   2) Crea admin_visitantes(): la lista de visitantes del período, uno por
--      navegador y SIN nombres (el registro de visitas no guarda la cuenta
--      de nadie, como dicen los Términos), y aparte los miembros que se
--      conectaron, con nombre y la hora de su última conexión (los Términos
--      ya dicen que el equipo ve la última conexión).
--
-- Las dos son solo para súper admins (la base lo vuelve a chequear).
-- No cambia ninguna tabla ni ningún dato: solo funciones que leen.
--
-- Orden: correr ESTE archivo (SQL Editor > New query > pegar > Run) y
-- después publicar el sitio. El sitio de antes sigue andando igual con
-- estas funciones. Se puede volver a correr sin romper nada.

begin;

-- 1) Estadísticas (lo mismo de antes, más lo nuevo).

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

-- 2) Quiénes entraron.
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

commit;

-- 3) Control (solo lee): las 4 filas tienen que dar "bien".
select 'estadísticas con "vieron los trabajos"' as control,
       case when pg_get_functiondef('public.admin_estadisticas(integer)'::regprocedure) like '%vieron_trabajos%'
            then 'bien' else 'PROBLEMA' end as resultado
union all
select 'estadísticas: solo con cuenta',
       case when has_function_privilege('authenticated', 'public.admin_estadisticas(integer)', 'execute')
             and not has_function_privilege('anon', 'public.admin_estadisticas(integer)', 'execute')
       then 'bien' else 'PROBLEMA' end
union all
select 'lista de visitantes: solo con cuenta',
       case when has_function_privilege('authenticated', 'public.admin_visitantes(integer)', 'execute')
             and not has_function_privilege('anon', 'public.admin_visitantes(integer)', 'execute')
       then 'bien' else 'PROBLEMA' end
union all
select 'las dos piden súper admin',
       case when pg_get_functiondef('public.admin_estadisticas(integer)'::regprocedure) like '%if not public.es_super_admin() then%'
             and pg_get_functiondef('public.admin_visitantes(integer)'::regprocedure) like '%if not public.es_super_admin() then%'
       then 'bien' else 'PROBLEMA' end;
