-- Rubros nuevos (31/12/2026). Ver reglas.md, "Rubros nuevos".
--
-- Pedido de Bruno: sumar Cursos y clases, "Mates, bombillas y accesorios"
-- (con lo relacionado, tipo materas) y Moto mensajería y envíos;
-- "Herramientas y afilado" pasa a "Herramientas y filos" (para que entren
-- todos los cuchilleros) y "Escultura en metal" a "Arte y escultura en
-- metal"; "Restauración de piezas" pasa a ser "Platería criolla"; se sacan
-- Carpintería metálica y Herrería artística (no los usaba nadie: 0
-- publicaciones). La lista de rubros vive en el sitio
-- (web/src/constants/categories.ts); este archivo solo pasa las
-- publicaciones que ya existían a su rubro nuevo:
--
--   1) 44 publicaciones, una por una (por su id, con el rubro que tenían).
--      Si alguna ya no tiene ese rubro (la cambiaron o la borraron), no se
--      toca. La lista con los títulos se revisó en el chat con Alan; acá van
--      solo los id (el repositorio es público).
--   2) Todas las que digan "Escultura en metal" pasan a "Arte y escultura en
--      metal" (mismo rubro, nombre nuevo).
--
-- No toca títulos, descripciones, fechas, fotos ni me gusta: solo el rubro.
--
-- El rubro de una publicación solo se puede cambiar en sus primeros 20
-- minutos (trigger_limitar_edicion_publicacion). Ese control se apaga solo
-- durante este cambio, dentro de la misma transacción, y se vuelve a prender
-- antes de terminar: si algo falla, no se cambia nada y el control queda
-- como estaba.
--
-- Orden: correr ESTE archivo (SQL Editor > New query > pegar > Run) y
-- enseguida publicar el sitio con los rubros nuevos. Se puede volver a correr
-- sin romper nada (la segunda vez no encuentra nada para cambiar).

begin;

alter table public.publicaciones disable trigger trigger_limitar_edicion_publicacion;

update public.publicaciones p
set categoria = c.nuevo
from (values
    ('4526df41-94e9-432f-bc6b-b6848f0a5aa9'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('d9c5bc90-605a-40db-8dff-cdd0e844d2ce'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('660b6937-2b7f-44dc-a273-03fb98ed48cf'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('77b8c68a-5e37-4b41-a7c5-8436163829bb'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('c194e558-059f-4ac6-9e35-0d472aeaf75e'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('8a493f98-2f30-4e6d-ab07-66f1eaa6139b'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('1ff0b03d-f645-49de-a152-fd88dcd93ad8'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('b949f38e-cd22-407a-a469-19ae21e245e3'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('24a62e4b-204a-4e0a-87df-7165bfe4214a'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('da52b60a-a27c-49bd-9a13-d61e92d8f2aa'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('ac1713af-08c8-43a0-bdc9-14c11916abca'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('b0cd11dc-e2e0-457c-971d-1886d7acb684'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('9a21f3e0-56da-46ed-9705-b2895c015643'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('36c4d197-1909-44e5-8ed2-ac76f7a28f54'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('082ba8b9-00ae-4c31-9469-a0232643c631'::uuid, 'Escultura en metal', 'Mates, bombillas y accesorios'),
    ('0629b3a3-b853-4998-823a-141264e43ee3'::uuid, 'Soldadura', 'Mates, bombillas y accesorios'),
    ('14cb6b03-fe25-4e2b-8437-17e2bffcc738'::uuid, 'Torno y mecanizado', 'Mates, bombillas y accesorios'),
    ('88d75734-d01e-4c5f-8f61-3b00b1f9afda'::uuid, 'Joyería y bijouterie', 'Herramientas y filos'),
    ('2b0fd1f2-9633-483b-83fc-c4b55e08d83c'::uuid, 'Joyería y bijouterie', 'Herramientas y filos'),
    ('2788291b-5fb3-460d-a4d5-b66410d3f540'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('be15dcfb-ed9d-4572-a7e9-f8d9ea065961'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('6da1bbda-d53a-4c1c-a86b-40c1940fb623'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('f310fc6e-42bf-4af0-bfaf-96f9d0d4caff'::uuid, 'Restauración de piezas', 'Herramientas y filos'),
    ('17d30646-d327-4f51-bfc2-5d883c7af818'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('44adae74-2136-46aa-a357-4ed50714eb07'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('4679ff0e-1bc6-458d-ac0a-a77773f24e90'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('8c1ccf2a-0b28-4270-8ca7-a52e32830bdd'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('1193ad71-0744-4ad8-897f-32172920b68a'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('1dfd8c84-55df-4b02-abd4-023257618ace'::uuid, 'Escultura en metal', 'Cursos y clases'),
    ('02df3825-6ba7-47e2-b1a1-1e98979f0624'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('96c8b3fb-a18b-4faf-a712-094df7dd9f32'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('123c6c63-30e2-4dd6-bde2-c4c262eb091c'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('b0a2869b-3434-443c-838e-b5fe2d7de13a'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('32f19e5a-66eb-4e7a-912f-a00e98fa7af7'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('addb55ba-aef7-4c04-9032-8ca8819a1e37'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('16057734-6bc8-443a-9e37-ca0e29e99ca8'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('f7c646f7-15bf-4cae-a2b6-1806953faa84'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('e6ea7125-d1ad-4543-bf8b-304646298815'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('fff99fa3-2790-4545-8443-3798ee0e6840'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('3ff4afe6-502f-41d8-9cdf-af9568d5dcb7'::uuid, 'Otros oficios', 'Platería criolla'),
    ('659a4a30-1390-4442-a0cf-6362f0e123cc'::uuid, 'Otros oficios', 'Platería criolla'),
    ('1e632c19-266a-4ddd-a049-5de152aa549e'::uuid, 'Otros oficios', 'Platería criolla'),
    ('cbafe385-d38c-4640-831e-e902d35d876d'::uuid, 'Otros oficios', 'Platería criolla'),
    ('c43b5997-699c-4317-85c3-afd501906cca'::uuid, 'Joyería y bijouterie', 'Platería criolla')
) as c(id, viejo, nuevo)
where p.id = c.id
  and p.categoria = c.viejo;

update public.publicaciones
set categoria = 'Arte y escultura en metal'
where categoria = 'Escultura en metal';

alter table public.publicaciones enable trigger trigger_limitar_edicion_publicacion;

commit;

-- Control (solo lee): las 3 filas tienen que dar "bien".
select 'publicaciones pasadas a su rubro nuevo' as control,
       case when count(*) = 44 then 'bien' else 'REVISAR (' || count(*) || ' de 44)' end as resultado
from public.publicaciones p
join (values
    ('4526df41-94e9-432f-bc6b-b6848f0a5aa9'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('d9c5bc90-605a-40db-8dff-cdd0e844d2ce'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('660b6937-2b7f-44dc-a273-03fb98ed48cf'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('77b8c68a-5e37-4b41-a7c5-8436163829bb'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('c194e558-059f-4ac6-9e35-0d472aeaf75e'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('8a493f98-2f30-4e6d-ab07-66f1eaa6139b'::uuid, 'Joyería y bijouterie', 'Mates, bombillas y accesorios'),
    ('1ff0b03d-f645-49de-a152-fd88dcd93ad8'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('b949f38e-cd22-407a-a469-19ae21e245e3'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('24a62e4b-204a-4e0a-87df-7165bfe4214a'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('da52b60a-a27c-49bd-9a13-d61e92d8f2aa'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('ac1713af-08c8-43a0-bdc9-14c11916abca'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('b0cd11dc-e2e0-457c-971d-1886d7acb684'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('9a21f3e0-56da-46ed-9705-b2895c015643'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('36c4d197-1909-44e5-8ed2-ac76f7a28f54'::uuid, 'Otros oficios', 'Mates, bombillas y accesorios'),
    ('082ba8b9-00ae-4c31-9469-a0232643c631'::uuid, 'Escultura en metal', 'Mates, bombillas y accesorios'),
    ('0629b3a3-b853-4998-823a-141264e43ee3'::uuid, 'Soldadura', 'Mates, bombillas y accesorios'),
    ('14cb6b03-fe25-4e2b-8437-17e2bffcc738'::uuid, 'Torno y mecanizado', 'Mates, bombillas y accesorios'),
    ('88d75734-d01e-4c5f-8f61-3b00b1f9afda'::uuid, 'Joyería y bijouterie', 'Herramientas y filos'),
    ('2b0fd1f2-9633-483b-83fc-c4b55e08d83c'::uuid, 'Joyería y bijouterie', 'Herramientas y filos'),
    ('2788291b-5fb3-460d-a4d5-b66410d3f540'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('be15dcfb-ed9d-4572-a7e9-f8d9ea065961'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('6da1bbda-d53a-4c1c-a86b-40c1940fb623'::uuid, 'Otros oficios', 'Herramientas y filos'),
    ('f310fc6e-42bf-4af0-bfaf-96f9d0d4caff'::uuid, 'Restauración de piezas', 'Herramientas y filos'),
    ('17d30646-d327-4f51-bfc2-5d883c7af818'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('44adae74-2136-46aa-a357-4ed50714eb07'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('4679ff0e-1bc6-458d-ac0a-a77773f24e90'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('8c1ccf2a-0b28-4270-8ca7-a52e32830bdd'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('1193ad71-0744-4ad8-897f-32172920b68a'::uuid, 'Joyería y bijouterie', 'Cursos y clases'),
    ('1dfd8c84-55df-4b02-abd4-023257618ace'::uuid, 'Escultura en metal', 'Cursos y clases'),
    ('02df3825-6ba7-47e2-b1a1-1e98979f0624'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('96c8b3fb-a18b-4faf-a712-094df7dd9f32'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('123c6c63-30e2-4dd6-bde2-c4c262eb091c'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('b0a2869b-3434-443c-838e-b5fe2d7de13a'::uuid, 'Otros oficios', 'Moto mensajería y envíos'),
    ('32f19e5a-66eb-4e7a-912f-a00e98fa7af7'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('addb55ba-aef7-4c04-9032-8ca8819a1e37'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('16057734-6bc8-443a-9e37-ca0e29e99ca8'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('f7c646f7-15bf-4cae-a2b6-1806953faa84'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('e6ea7125-d1ad-4543-bf8b-304646298815'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('fff99fa3-2790-4545-8443-3798ee0e6840'::uuid, 'Otros oficios', 'Arte y escultura en metal'),
    ('3ff4afe6-502f-41d8-9cdf-af9568d5dcb7'::uuid, 'Otros oficios', 'Platería criolla'),
    ('659a4a30-1390-4442-a0cf-6362f0e123cc'::uuid, 'Otros oficios', 'Platería criolla'),
    ('1e632c19-266a-4ddd-a049-5de152aa549e'::uuid, 'Otros oficios', 'Platería criolla'),
    ('cbafe385-d38c-4640-831e-e902d35d876d'::uuid, 'Otros oficios', 'Platería criolla'),
    ('c43b5997-699c-4317-85c3-afd501906cca'::uuid, 'Joyería y bijouterie', 'Platería criolla')
) as c(id, viejo, nuevo) on c.id = p.id and p.categoria = c.nuevo
union all
select 'ninguna quedó con "Escultura en metal"',
       case when count(*) = 0 then 'bien' else 'REVISAR (' || count(*) || ')' end
from public.publicaciones
where categoria = 'Escultura en metal'
union all
select 'el control de los 20 minutos está prendido otra vez',
       case when exists (
         select 1 from pg_trigger
         where tgname = 'trigger_limitar_edicion_publicacion'
           and tgrelid = 'public.publicaciones'::regclass
           and tgenabled = 'O'
       ) then 'bien' else 'PROBLEMA' end;
