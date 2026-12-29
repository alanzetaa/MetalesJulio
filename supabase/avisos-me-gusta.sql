-- Avisos de "me gusta" dentro de la plataforma (29/12/2026). Ver reglas.md,
-- "Avisos de me gusta (campanita)".
--
-- Pedido de Alan: que la persona se entere, cuando está en la plataforma (no
-- por mail), de que alguien le puso me gusta a una de sus publicaciones.
-- Eligió una campanita en el encabezado con una lista, y que diga solo
-- CUÁNTOS me gusta llegaron, no QUIÉN los dio (igual que hoy: nadie ve quién
-- dio me gusta; cada miembro lee solo sus propios me gusta).
--
-- Orden: correr ESTE archivo primero (SQL Editor > New query > pegar > Run) y
-- recién después publicar el sitio con la campanita. Si el sitio se publica
-- antes, la campanita no aparece (no rompe nada).
--
-- Se puede volver a correr entero sin romper nada.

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

-- 4) Control (solo lee): las 4 filas tienen que dar "bien".
select 'tabla avisos_vistos (cerrada por RLS)' as control,
       case when exists (
         select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relname = 'avisos_vistos' and c.relrowsecurity
       ) then 'bien' else 'PROBLEMA' end as resultado
union all
select 'nadie la lee directo',
       case when not has_table_privilege('authenticated', 'public.avisos_vistos', 'select')
             and not has_table_privilege('anon', 'public.avisos_vistos', 'select')
       then 'bien' else 'PROBLEMA' end
union all
select 'función de la lista (solo con cuenta)',
       case when has_function_privilege('authenticated', 'public.mis_avisos_me_gusta()', 'execute')
             and not has_function_privilege('anon', 'public.mis_avisos_me_gusta()', 'execute')
       then 'bien' else 'PROBLEMA' end
union all
select 'función de "ya los vi" (solo con cuenta)',
       case when has_function_privilege('authenticated', 'public.marcar_avisos_me_gusta_vistos(timestamptz)', 'execute')
             and not has_function_privilege('anon', 'public.marcar_avisos_me_gusta_vistos(timestamptz)', 'execute')
       then 'bien' else 'PROBLEMA' end;
