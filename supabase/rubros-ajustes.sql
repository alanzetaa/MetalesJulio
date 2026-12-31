-- Ajustes de rubros (31/12/2026). Ver reglas.md, "Rubros nuevos".
--
-- Después de correr supabase/rubros-nuevos.sql, Bruno y Alan revisaron 3
-- publicaciones:
--
--   1) La matera (la publicación se llama "Platería criolla", pero la foto es
--      una matera de cuero): pasa de Platería criolla a "Mates, bombillas y
--      accesorios" (pedido de Alan).
--   2) Flores de tela y tocados: pasa de Otros oficios a "Joyería y
--      bijouterie" (Bruno: "flores de tela entra en bijutería"; un rubro
--      "Tocados" aparte no va).
--   3) Letras de alpaca para trabajos sobre cuero: pasa de Otros oficios a
--      "Joyería y bijouterie" (Bruno: "entra en joyería general", salvo que
--      sea mecanizado).
--
-- Van por su id, con el rubro que tenían: si alguna ya no tiene ese rubro
-- (la cambiaron o la borraron), no se toca. Acá van solo los id (el
-- repositorio es público).
--
-- No toca títulos, descripciones, fechas, fotos ni me gusta: solo el rubro.
-- No hace falta publicar nada en el sitio: los rubros ya existen.
--
-- El rubro de una publicación solo se puede cambiar en sus primeros 20
-- minutos (trigger_limitar_edicion_publicacion). Ese control se apaga solo
-- durante este cambio, dentro de la misma transacción, y se vuelve a prender
-- antes de terminar: si algo falla, no se cambia nada y el control queda
-- como estaba.
--
-- Se corre en SQL Editor > New query > pegar > Run. Se puede volver a correr
-- sin romper nada (la segunda vez no encuentra nada para cambiar).

begin;

alter table public.publicaciones disable trigger trigger_limitar_edicion_publicacion;

update public.publicaciones p
set categoria = c.nuevo
from (values
    ('659a4a30-1390-4442-a0cf-6362f0e123cc'::uuid, 'Platería criolla', 'Mates, bombillas y accesorios'),
    ('afdbdead-8dc2-4fa4-b54c-aeea9b8ac950'::uuid, 'Otros oficios', 'Joyería y bijouterie'),
    ('9c21c173-ce09-42fb-91d4-f6bb3a29a11e'::uuid, 'Otros oficios', 'Joyería y bijouterie')
) as c(id, viejo, nuevo)
where p.id = c.id
  and p.categoria = c.viejo;

alter table public.publicaciones enable trigger trigger_limitar_edicion_publicacion;

commit;

-- Control (solo lee): las 2 filas tienen que dar "bien".
select 'las 3 publicaciones están en su rubro nuevo' as control,
       case when count(*) = 3 then 'bien' else 'REVISAR (' || count(*) || ' de 3)' end as resultado
from public.publicaciones p
join (values
    ('659a4a30-1390-4442-a0cf-6362f0e123cc'::uuid, 'Mates, bombillas y accesorios'),
    ('afdbdead-8dc2-4fa4-b54c-aeea9b8ac950'::uuid, 'Joyería y bijouterie'),
    ('9c21c173-ce09-42fb-91d4-f6bb3a29a11e'::uuid, 'Joyería y bijouterie')
) as c(id, nuevo) on c.id = p.id and p.categoria = c.nuevo
union all
select 'el control de los 20 minutos está prendido otra vez',
       case when exists (
         select 1 from pg_trigger
         where tgname = 'trigger_limitar_edicion_publicacion'
           and tgrelid = 'public.publicaciones'::regclass
           and tgenabled = 'O'
       ) then 'bien' else 'PROBLEMA' end;
