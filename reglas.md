# Reglas de la plataforma — Comunidad Metales Julio

Este archivo es distinto de [CLAUDE.md](CLAUDE.md): CLAUDE.md documenta **cómo
está armado** el código (arquitectura, componentes, tablas). Acá se
documentan las **reglas de negocio** — el "por qué" y "cómo se comporta" la
comunidad de cara a la gente que la usa — para que se puedan leer y discutir
sin tener que meterse en detalles de implementación. Cuando una regla de acá
tiene un impacto técnico concreto, se linkea a la sección correspondiente de
CLAUDE.md.

## Mi perfil — validaciones

- **CUIT con check verde en vivo**: mismo patrón que Biddit — al escribir un
  CUIT que pasa la validación de dígito verificador (algoritmo mod 11, el
  mismo que usa AFIP/ARCA, en `web/src/utils/cuit.ts`) aparece un ✓ verde al
  lado del campo, igual que ya pasaba con "Ubicación" al elegir una
  sugerencia de Nominatim (mismas clases CSS `.check-wrap`/`.check-status`,
  copiadas de `.dir-wrap`/`.dir-status` pero con nombre genérico porque ya no
  es solo para direcciones). El campo sigue siendo opcional; si se completa,
  tiene que pasar la validación para poder guardar el perfil.
- **Bug real encontrado y arreglado — sugerencias de ubicación duplicadas**:
  Nominatim a veces devuelve varios resultados crudos (distintos tramos de
  la misma calle, distintos IDs internos) que, una vez simplificados con
  `formatUbicacionSugerencia` (calle + localidad + provincia, sin el resto
  del detalle), quedan con exactamente el mismo texto — la lista de
  sugerencias mostraba "Avenida San Martín, Buenos Aires..." repetido 4 o 5
  veces. Se arregló deduplicando en `useNominatimSearch` **por el texto ya
  formateado**, no por el resultado crudo de la API (deduplicar por ID no
  hubiera arreglado nada, porque el problema es que texto distinto-por-ID se
  ve igual una vez simplificado).

## Mensajería interna exclusiva (sin contacto directo)

**La plataforma sobrevive del intercambio de mensajes.** Si desde el primer
segundo le mostramos a cualquiera el WhatsApp o el Instagram de la persona
que publicó, esa persona se va de la plataforma apenas encuentra lo que
buscaba y no vuelve más — ni ella ni quien la contactó. Manteniendo todo el
intercambio adentro (mensajería propia del sitio), la gente tiene un motivo
para volver a entrar.

Por eso:

- **Ya no hay botón "Contactar"** en las publicaciones ni en el buscador.
  El único canal para que alguien se comunique con otra persona es el botón
  **"Mensaje"** (mensajería privada interna, ya existente). Siempre con una
  publicación de por medio, y la base lo exige (ver "Comunidad abierta" >
  "A otra persona solo se llega por una publicación").
- Los campos `whatsapp`, `instagram` y `contacto_email` del perfil **no se
  borraron** (siguen en la base y en el formulario de "Mi perfil") por si en
  algún momento se decide reactivar el contacto directo — pero hoy no se
  muestran a otros miembros ni se usan para nada visible en el buscador ni
  en las publicaciones. Desde la "Comunidad abierta" tampoco salen en la
  vista `comunidad_publicaciones` (antes seguían viniendo en la respuesta de
  la API aunque la pantalla no los mostrara).
- La tabla `contactos` (que registraba cada click en un botón de contacto,
  para medir tráfico en HQ Metales) deja de sumar filas nuevas a partir de
  este cambio — los datos viejos quedan como registro histórico, y las
  tarjetas/gráficos de "Contactos" en HQ Metales siguen andando pero ya no
  van a crecer. Si en el futuro se reactiva el contacto directo, vuelven a
  sumar solas.

**Buscador en "Mensajes"**: la lista de conversaciones (`MensajesPage`) tiene
un buscador de texto libre (`matchesConversacionSearch` en
`utils/conversations.ts`) con el mismo criterio que el buscador de "Buscar en
la comunidad" (`matchesFilters`): separa el término en palabras y exige que
todas aparezcan, sin importar el orden, sobre el nombre de la otra persona,
el título de la publicación y el texto del último mensaje — así "pulsera
sofia" encuentra una conversación con Sofía sobre una pulsera aunque esas
palabras no estén juntas. Solo se muestra si la persona ya tiene alguna
conversación (no tiene sentido mostrar un buscador vacío antes del primer
mensaje).

## Comunidad abierta (diciembre 2026)

**Pedido de Bruno**: que cualquiera pueda ver los trabajos y las búsquedas de
la comunidad, sin registrarse. Mirar es libre; **participar sigue pidiendo
cuenta** igual que siempre (registro con DNI, perfil completo y Términos
aceptados).

Qué se ve sin cuenta:

- **"Buscar en la comunidad"** (`/buscar`) con el buscador, los filtros y las
  fotos, y **el perfil público** de cada persona (`/perfil/:id`). Se llega
  desde el botón "Ver los trabajos de la comunidad" del hero de la portada
  (el único llamado nuevo: no se repite en el encabezado, que ya tiene
  Ingresar y Sumate gratis).
- Arriba, el mismo encabezado oscuro de la app pero sin menú lateral, con
  "Ingresar" y "Sumate gratis" (`VisitanteShell`).
- **Dar me gusta, guardar o mandar un mensaje** abre un cartel "Sumate a la
  comunidad" con "Crear mi cuenta" y "Ya tengo cuenta" (`SumateModal`). Para
  escribir, el cartel aclara que además hay que completar el perfil con el
  DNI. Lo único que se guarda es una marca en las estadísticas de visitas
  ("quiso dar me gusta / guardar / escribir", sin datos de la persona).
- Todo lo demás (Favoritos, Mis publicaciones, Mensajes, Mi perfil, HQ)
  sigue mandando a la portada sin sesión (`esRutaPublica()` en
  `utils/rutasPublicas.ts` es la única lista de páginas abiertas).

**Sin cuenta se ven todos los trabajos, desde el primer día** (decisión
de Alan con Bruno, 27/12/2026): un visitante ve las mismas publicaciones
que ve un miembro, y el perfil de todo el que tenga alguna publicación
activa, sin importar qué versión de los Términos aceptó cada uno. Se había armado una opción más cuidadosa (mostrar sin cuenta solo
a quien aceptara los Términos nuevos, con un contador "Visibles sin cuenta"
en HQ) y se descartó: de cada persona solo se ve el nombre y la inicial del
apellido, y "si una persona se queja, se vuelve a pensar todo". **No hay
interruptor** para que alguien oculte sus trabajos a visitantes, ni aviso
previo ni plazo de espera (también decisión de Alan). Si algún día hay que
volver atrás, la condición va en las dos vistas públicas
(`comunidad_publicaciones_publica` y `perfil_publico_publica`).

Qué datos se ven sin cuenta (y cuáles nunca):

- Sale de dos vistas propias para visitantes, `comunidad_publicaciones_publica`
  y `perfil_publico_publica` (ver `supabase/comunidad-abierta.sql`): título,
  rubro, tipo, descripción, fotos, me gusta, nombre, **inicial del
  apellido** (recortada en la base, no solo en pantalla), provincia y
  ciudad, y la descripción del perfil.
- **Nunca**: DNI, CUIT, email de la cuenta, dirección exacta, WhatsApp,
  Instagram, email de contacto. Si se agrega una columna a estas vistas,
  revisar esta lista primero.
- El perfil público sin cuenta solo existe para quien tiene al menos una
  publicación activa: alguien que nunca publicó no aparece aunque se adivine
  su id.
- Los miembros siguen leyendo `comunidad_publicaciones` y `perfil_publico`.
  Cada vista tiene su propia clave de caché en React Query: lo cargado como
  visitante nunca se muestra como si fuera la lista de miembros.
- **Lo que la gente escribió pensando que solo lo leían miembros ahora es
  público** (títulos, descripciones, "Contanos sobre vos"). Si alguien puso
  un teléfono o un mail en un texto, ahora lo ve cualquiera. Mi perfil
  avisa que no hay que hacerlo. Antes de abrir conviene revisar con la
  consulta de "Puesta en marcha" (más abajo).

### A otra persona solo se llega por una publicación

**Regla de Alan (27/12/2026)**: "ninguna persona de la comunidad puede
acceder a ninguna otra persona si no es por medio de un trabajo que ofrece o
busca; sin una publicación, no. Solamente en HQ puedo ver a la gente", y
"nadie le escribe un mensaje a otro porque sí: tiene que haber una
publicación de por medio". Se cumple en la base, no solo en la pantalla
(`supabase/comunidad-abierta.sql`, punto 7):

- **Perfiles**: `perfil_publico` (con cuenta) muestra solo a quien tiene al
  menos una publicación a la vista, igual que `perfil_publico_publica` (sin
  cuenta). Antes, con cuenta se podía abrir el perfil de cualquiera
  sabiendo su id, aunque nunca hubiera publicado. HQ Metales sigue viendo a
  todos (`admin_listar_miembros`).
- **Me gusta**: cada cuenta lee solo sus propios me gusta (`select_likes`),
  que es lo único que la pantalla necesita (para pintar el corazón). Antes
  cualquier cuenta podía leer la tabla entera: qué cuenta le dio me gusta a
  qué publicación, y de ahí sacar ids de gente. Los totales salen de las
  vistas, que siguen contando todos.
- **Mensajes**: `insert_mensajes` pide además
  `mensaje_con_publicacion_de_por_medio(publicacion, destinatario)`: se le
  puede escribir al autor de una publicación que está a la vista, o a quien
  ya le escribió a uno sobre esa publicación (así el autor responde, y una
  conversación sigue aunque después se borre la publicación). Antes la base
  solo pedía que el mensaje tuviera alguna publicación: por la API se le
  podía escribir a cualquier cuenta usando una publicación ajena. Sobre una
  publicación borrada no se puede empezar una conversación nueva. Si la base
  frena un mensaje así (por ejemplo, la publicación se borró antes de que el
  autor respondiera), la ventana dice "No se pudo enviar el mensaje: la
  publicación ya no está disponible."
- En la ventana de un mensaje, el nombre de la otra persona solo es un
  enlace si su perfil existe (si no, llevaba a "No encontramos este
  perfil"), y "Sobre: …" de una publicación propia lleva a "Mis
  publicaciones" (antes llevaba al perfil de la otra persona, donde esa
  publicación no estaba).
- Lo que no es una persona sigue igual: `contar_miembros` y
  `uso_plataforma` dan solo totales.

**Buscadores**: `/buscar` y `/perfil/*` se sirven con
`X-Robots-Tag: noindex, noimageindex` (`web/vercel.json`), para que Google
no los indexe: los miembros nunca aceptaron aparecer en buscadores. Si Bruno
lo quiere (puede traer gente), hay que sacar ese encabezado y decirlo en los
Términos. Las fotos se sirven desde Supabase, donde no se puede poner ese
encabezado (sin las páginas indexadas, igual no hay de dónde encontrarlas).

### Términos y Condiciones de diciembre 2026 (sin cambiar la versión)

La sección 4 de los Términos ("Tus datos") se reescribió: qué se ve sin
cuenta y qué no se muestra nunca en la comunidad, que no hay que escribir
teléfonos ni mails en los textos, cómo se cuentan las visitas (código al
azar en el navegador, sin guardar la IP ni la cuenta, se borra a los 120
días), que el equipo tiene acceso a todos los mensajes, ve la última
conexión y puede entrar a una cuenta ("Ver como") para revisar denuncias o
problemas (y que eso queda registrado), y con qué servicios se comparten
datos (Vercel, también para medir la velocidad; Supabase, Resend,
OpenStreetMap, Google Fonts, flagcdn para las banderas del celular y el
ingreso con Google; algunos con servidores fuera de Argentina). **Falta un
dato antes de abrir**: un medio de contacto real para pedir que se corrijan
o borren los datos (el texto dice "los medios de contacto de la
plataforma" y hoy no hay ninguno propio). También dejó de decir que el
DNI sirve "para verificar tu identidad" (no se verifica contra registros
oficiales) y la fecha de "Última actualización" ahora es fija por versión
(antes mostraba siempre el día de hoy).

**Excepción a la regla de versionado** (ver "Términos y Condiciones"):
el texto cambió pero `TERMINOS_VERSION_ACTUAL` sigue en **2** y las tres
policies (`insert_own_publicaciones`, `insert_mensajes`,
`insert_denuncia_tras_intercambio`) siguen en `>= 2`. Decisión de Alan
(27/12/2026): **nadie tiene que volver a aceptar**. Quien ya aceptó la
versión 2 sigue publicando y escribiendo como siempre; a quien solo tenía
la 1, el aviso de Mi perfil ahora le cuenta que la comunidad es abierta.
Qué texto aceptó cada uno se sabe por la fecha (`terminos_aceptados_at`,
que la pone la base): antes del día en que se suba el sitio, el texto
anterior. La línea de fecha dice "Última actualización: diciembre de
2026", sin número de versión. El mail de aviso ("Avisar por mail cuando
cambian los Términos", más abajo) sigue siendo un paso a mano, y es la
forma de contarle el cambio a quien ya era miembro. Conviene que un
abogado lea el texto nuevo (Ley 25.326).

### Arreglos de seguridad del mismo cambio

Encontrados en la revisión antes de abrir la comunidad. Todos en
`supabase/comunidad-abierta.sql` (y en `supabase-schema.sql`):

- **`perfil_publico` se podía modificar por la API (grave, venía de
  antes).** Era una vista de una sola tabla, Supabase le da a toda vista
  nueva permisos de escritura a `authenticated`, y solo se le habían
  sacado a `anon`. Como la vista corre con los permisos de su dueño, eso
  salteaba la seguridad de `profiles`: cualquier cuenta (aunque no tuviera
  perfil) podía cambiar o borrar perfiles ajenos, y moviendo el id de otra
  persona al suyo, leerle DNI, CUIT, email, dirección y celular. Ahora todas
  las vistas de miembros son de solo lectura (`revoke all ... from anon,
  authenticated` y después solo `grant select`). **Regla**: toda vista nueva
  lleva ese par de líneas, no solo `revoke ... from anon`. **Ya arreglado en
  producción el 27/12/2026**, sin esperar al resto: Alan corrió en el SQL
  Editor un arreglo urgente con solo esto (las cuatro vistas de miembros de
  solo lectura) y `proteger_suspension` (el punto de abajo). La migración
  completa lo vuelve a hacer sin romper nada. Que alguien lo haya usado antes
  deja rastro solo si el perfil quedó cambiado: un perfil cuyo email no
  coincide con el de su cuenta, o trabajos sin perfil (consulta de "Puesta en
  marcha", paso 0). Si alguien lo usó y después lo dejó como estaba, no queda
  rastro.
- La vista de miembros `comunidad_publicaciones` seguía trayendo
  `whatsapp`, `instagram` y `contacto_email` de todos (la pantalla no los
  mostraba desde "Mensajería interna exclusiva", pero cualquier cuenta podía
  leerlos por la API). Se sacaron. Además, en las vistas de miembros el
  apellido ahora también sale solo con la inicial (la pantalla ya mostraba
  solo la inicial; HQ sigue viendo el apellido completo). Lo mismo en
  `mensajes_detalle`: escribirle a alguien ya no deja leerle el apellido
  completo por la API.
- Quien estaba suspendido podía sacarse la suspensión solo, actualizando su
  propia fila de `profiles`. Ahora un trigger (`proteger_suspension`) solo
  deja cambiar `suspendido_hasta` a HQ (o desde el SQL Editor). También
  aplicado en producción el 27/12/2026, con el arreglo urgente.
- El dueño de una publicación podía cambiarle la fecha de creación: volvía a
  salir arriba del feed y se reabrían los 20 minutos de edición. Ahora
  `limitar_edicion_publicacion` no deja cambiar `created_at`.
- **Al crear**, la fecha la elegía el navegador: se podía publicar con fecha
  2099 (primera en el feed para siempre), mandar mensajes "de hace 2 horas"
  para saltear el tope de personas nuevas por hora o cambiar el "miembro
  desde" del perfil. Ahora `fijar_fecha_alta` pone `now()` al crear
  publicaciones, mensajes, me gusta y perfiles, y no deja cambiar la fecha
  del perfil. Solo aplica a llamadas con sesión: el SQL Editor sigue
  pudiendo poner fechas.
- **La versión aceptada de los Términos no puede bajar** (`no_bajar_terminos`):
  si una pestaña abierta con el sitio viejo guarda "Mi perfil", la base deja
  la versión que ya tenía, sin dar error.
- **Fotos ajenas**: se podía poner en una publicación propia la dirección de
  una foto de otra persona (incluso de una publicación borrada). Ahora
  `controlar_fotos_publicacion` solo acepta fotos de la carpeta propia
  (`{user_id}/archivo`). Las fotos viejas que ya estaban se respetan.
- **Una lista de fotos rota tiraba abajo el buscador para todos** (también
  para visitantes): con `foto_paths = '{NULL}'` o una lista dentro de otra,
  la tarjeta tiraba un error y aparecía "Algo salió mal". Ahora la base lo
  rechaza (también más de 3 fotos y nombres de más de 500 letras) y además
  la tarjeta descarta lo que no sea texto (`utils/fotosValidas.ts`).
- **Los textos no tenían tope de largo**: con 20 publicaciones de 1 MB
  cualquiera volvía pesadísimo el feed abierto (se midió: 64 MB por carga) y
  podía llenar la base. Ahora `limitar_largo_textos` (trigger, no CHECK, para
  que una fila vieja larga se pueda seguir editando o borrando) rechaza "El
  texto es demasiado largo." solo si el texto es nuevo o cambió: título 300,
  rubro 100, descripción y mensajes 5.000, comentario de denuncia 5.000, y en
  el perfil nombre y apellido 100, descripción 5.000, ciudad y provincia 200,
  dirección 500, celular 50, Instagram 100, email de contacto 320. Los campos
  del sitio tienen el mismo `maxLength`, así que no se llega a ver el error.
- `fijar_fecha_alta` también cubre denuncias y guardados (una denuncia con
  fecha 1970 quedaba última en HQ para siempre).
- **La fecha de aceptación de los Términos la pone la base**: antes "Mi
  perfil" la pisaba con la hora del navegador en cada guardado, y "Aceptaste
  los Términos el…" mostraba la del último guardado. Ahora
  (`no_bajar_terminos`) se pone `now()` solo cuando se acepta una versión
  nueva; si la versión no cambia, queda la fecha real de aceptación.
- Sin cuenta se podía **listar el bucket de fotos entero** (todas las
  carpetas, que son ids de usuario, y fotos de publicaciones borradas;
  comprobado en producción el 25/12/2026: 60 carpetas, 155 archivos). Ahora
  cada persona solo lista su carpeta. Las fotos se siguen viendo por su
  dirección pública como siempre.
- Las fotos se suben siempre recomprimidas cuando el navegador puede,
  aunque la versión comprimida pese más; si no puede, sin los datos de la
  cámara salvo la orientación (ver "Compresión de fotos"): así no viajan los datos ocultos de
  la cámara, como la ubicación GPS. Revisado en producción el 25/12/2026:
  ninguna de las 155 fotos subidas tenía ubicación.

Comportamiento al entrar o salir:

- Quien ingresa o se registra desde una página abierta **vuelve a donde
  estaba**: con email, se queda en la página; con Google, la vuelta pasa por
  la portada (la única dirección en la lista de "Redirect URLs" de
  Supabase) y de ahí se lo manda a la página donde estaba
  (`utils/volverA.ts`, en `sessionStorage`, vale 30 minutos y solo para
  páginas abiertas). Si todavía no tiene perfil, primero va a "Mi perfil" a
  completarlo y, al guardarlo, vuelve a la página donde estaba ("¡Perfil
  completo! Ya podés seguir donde estabas.").
- Si estaba buscando en /buscar (texto, rubro, tipo), **vuelve con la misma
  búsqueda**: al ingresar el buscador se arma de nuevo y antes volvía vacío
  (`guardarBusqueda` / `tomarBusqueda` en `utils/volverA.ts`, mismo
  vencimiento de 30 minutos, se usa una sola vez). Vale solo si ingresa
  desde /buscar: si antes se va a otra página (por ejemplo, al perfil de un
  artesano), `VisitanteShell` la descarta, y "Salir" también la borra. Si
  no, al ingresar en otra página y abrir el buscador más tarde, se le abría
  un mensaje viejo (o le aparecía a la próxima cuenta en esa pestaña). La
  búsqueda se toma
  recién cuando la persona ya tiene perfil: antes, a alguien nuevo se le
  gastaba en el instante en que pasaba por /buscar camino a Mi perfil, y
  después volvía con el buscador vacío.
- **Si tocó "Mensaje" en un trabajo, al ingresar se le abre la ventana para
  escribirle a esa persona** (decisión: el botón queda a la vista, sin
  cuenta pide sumarse, y después no hay que volver a buscar el trabajo). Se
  guarda junto con la búsqueda (`mensajeA`, el id de la publicación). Si
  todavía no tenía perfil, se abre al volver de completarlo. No se abre si
  después tocó otra cosa (me gusta, guardar: gana lo último), si el trabajo
  resulta ser propio o si ya no está en la lista.
- Desde el navegador de adentro de Instagram o Facebook, Ingresar y Crear mi
  cuenta avisan debajo de "Continuar con Google" que ahí Google a veces no
  deja ingresar, y que use el email o abra la página en Chrome/Safari
  (`AvisoNavegadorInterno`). Es justo por donde llega la gente de los reels.
- El link de recuperar contraseña vuelve siempre a la portada
  (`origin + "/"`).
- Escape cierra los modales, salvo los formularios largos (Nueva
  publicación, Editar, Denunciar, Responder denuncia: prop `sinEscape`), para
  no borrar lo escrito con una tecla. Al cerrar un modal el foco vuelve al
  botón que lo abrió (o, si ese botón ya no existe, al último lugar válido).
- Lo que se manda a Vercel Analytics y Speed Insights va sin datos de nadie
  (`utils/urlParaMedicion.ts`): sin el `#access_token` del ingreso con
  Google, sin el código de `/baja?t=…`, y con `/perfil/:id` en vez del id.
- **"Salir" lleva a la portada.** Antes alcanzaba con cerrar la sesión (sin
  sesión todo mandaba a "/"); ahora, sin el navigate, quien salía desde
  /buscar se quedaba en la misma página en modo visitante y parecía que no
  había salido. Mientras se cierra la sesión no se dibuja nada (si no, por
  un instante aparecía el encabezado de visitante).
- "Salir" durante un "Ver como" de HQ cierra solo la sesión de este
  navegador (`scope: "local"`): con el cierre normal se le cerraban a la
  persona todas sus sesiones, en todos sus aparatos.

### Puesta en marcha

0. Antes, en el SQL Editor, la consulta de textos con datos de contacto
   (abajo, paso 6) y `select count(*) from public.profiles where ciudad ~ '\d';`
   (ciudades guardadas como dirección completa por el error de "Ciudad", que
   ahora se verían sin cuenta), y la consulta de rastros del agujero de
   `perfil_publico` (ver "Arreglos de seguridad"):

   ```sql
   select 'perfil con el mail de otra cuenta' as que, p.id::text as cuenta,
          left(p.email, 3) || '…@' || split_part(p.email, '@', 2) as mail_del_perfil,
          left(u.email, 3) || '…@' || split_part(u.email, '@', 2) as mail_de_la_cuenta
   from public.profiles p
   join auth.users u on u.id = p.id
   where lower(coalesce(p.email, '')) <> lower(coalesce(u.email, ''))
   union all
   select 'trabajos sin perfil', p.user_id::text, count(*)::text || ' trabajos', max(p.created_at)::text
   from public.publicaciones p
   where not exists (select 1 from public.profiles pr where pr.id = p.user_id)
   group by p.user_id;
   ```

   (Una fila no prueba un ataque: también sale si alguien cambió el mail de
   su cuenta, o si HQ borró un perfil que tenía trabajos.) Si dan algo,
   decidir con Bruno qué hacer antes de seguir. También, solo lectura, publicaciones con la lista de
   fotos rota (la base ya no deja crear nuevas, pero no limpia las viejas):
   `select id from public.publicaciones where array_ndims(foto_paths) > 1 or exists (select 1 from unnest(foto_paths) p where p is null) or cardinality(foto_paths) > 3;`
1. **Primero** publicar el sitio (Vercel).
2. **Enseguida** correr `supabase/comunidad-abierta.sql` en el SQL Editor
   (todo en una transacción: si algo falla no cambia nada; si avisa que ya
   existe `visitas_eventos` de una prueba anterior, parar y revisar). Si el
   SQL no se puede correr, volver el sitio a la versión anterior desde
   Vercel (Deployments > la anterior > "Instant Rollback").
   Entre el paso 1 y el 2 los miembros usan la app normal (el sitio nuevo
   pide `select *` y solo filtra por columnas que ya existen); lo único
   que falla esos minutos es la vista de visitantes ("Ver los trabajos"
   da error), las estadísticas de HQ y el registro de visitas. Como ya no
   se sube la versión de los Términos, la base no le pide nada nuevo a
   nadie: con el SQL corrido, el sitio viejo también puede publicar y
   escribir. Igual se mantiene este orden, que es el que se probó.

   **Contactá a un administrador** (sale junto con esto, ver su sección):
   antes del paso 1, crear la Edge Function `notificar-consulta` en Supabase
   Dashboard > Edge Functions (pegar `supabase/functions/notificar-consulta/index.ts`;
   el nombre tiene que ser exactamente ese; usa el `RESEND_API_KEY` que ya
   está cargado). Después del paso 2, correr
   `supabase/contacto-administrador.sql` (una transacción; arma el aviso por
   mail copiando el de denuncias, y si falta algo dice "No se cambió nada:
   falta …" sin tocar nada). Probar con una cuenta de prueba: mandar una
   consulta con una foto, ver que llega el mail a los súper admins y que
   aparece en HQ; responder desde HQ con una foto y ver que la cuenta de
   prueba la ve y recibe el aviso.
3. Quien tenga una pestaña abierta desde antes del cambio sigue pudiendo
   publicar y escribir (la base sigue pidiendo la versión 2). Al recargar ve
   el sitio nuevo.
4. **Verificar enseguida** que quedó bien:
   - En el SQL Editor:
     `select has_table_privilege('authenticated', 'public.perfil_publico', 'UPDATE');`
     tiene que dar `false` (el agujero de `perfil_publico` cerrado).
   - En el SQL Editor:
     `select policyname, roles, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects';`
     no tiene que quedar ninguna policy de `select` abierta a `anon` o
     `public` (si alguna vez se creó una desde el dashboard, la migración no
     la conoce y el bucket seguiría listable).
   - En una ventana de incógnito: /buscar muestra trabajos, un perfil abre,
     y "Me gusta" pide sumarse.
   - Unos minutos después, en el SQL Editor:
     `select evento, count(*) from public.visitas_eventos group by 1;`
     tiene que tener filas.
5. Recomendado, no obligatorio para abrir: pegar la versión nueva de
   `supabase/functions/ver-como/index.ts` en Supabase Dashboard > Edge
   Functions > ver-como (primero anota el ingreso en `impersonaciones` y,
   si no puede, no entra). Antes de pegar, comparar con la que está ahí: si
   la del dashboard tiene cambios que no están en el repo, no pisarla.
6. Antes de anunciarlo (reels, mails), revisar textos con datos de contacto:

   ```sql
   select 'publicación' as donde, id, user_id, titulo || ' — ' || coalesce(descripcion, '') as texto
   from public.publicaciones
   where deleted_at is null
     and (titulo || ' ' || coalesce(descripcion, '')) ~* '(\d[\s.-]?){8,}|@|wa\.me|whats|insta|tel[eé]fono|celular'
   union all
   select 'perfil', id, id, descripcion
   from public.profiles
   where descripcion ~* '(\d[\s.-]?){8,}|@|wa\.me|whats|insta|tel[eé]fono|celular';
   ```

El SQL ya está copiado también en `supabase-schema.sql`. **Nunca correr
una copia vieja de `supabase-schema.sql`**: vuelve a abrir el agujero de
`perfil_publico` y vuelve a poner los contactos en la vista de miembros.

## Estadísticas de visitas (HQ Metales > Estadísticas)

Pedido de Bruno: medir cuánta gente entra a la página. Se armó un **registro
propio en Supabase** en lugar de una herramienta de terceros (Biddit usa
PostHog): no suma otra empresa de analítica, no hay que tocar la política
de seguridad del sitio (CSP) y cumple la cláusula de los Términos "los datos
los usa solo Comunidad Metales Julio". Vercel Analytics y Speed Insights
(que ya estaban activos, sin cookies y con datos agregados) siguen andando y
sirven para contrastar números.

Cómo se anota (`web/src/lib/visitas.ts` + `useRegistrarVisitas`):

- Un evento por página vista ("vista"), uno al iniciar sesión ("ingreso"),
  uno cuando un visitante intenta dar me gusta / guardar / escribir
  ("sin_cuenta", con cuál de las tres) y uno al abrir el formulario de
  registro ("registro_abierto").
- No se anotan las redirecciones: sin sesión, solo las páginas abiertas y
  la portada; con sesión, la portada no (solo manda a /buscar).
- **Qué se guarda**: "visitante" es un código al azar guardado en el
  navegador (`localStorage`, clave `mj_visitas`, que no es una de las que el
  sitio borra al cargar) y "sesión" otro que se renueva tras 30 minutos sin
  actividad; la página, de dónde llegó, desde qué aparato y, en los
  perfiles, qué perfil se miró (sin contar a su dueño cuando entra con su
  cuenta; tampoco perfiles suspendidos o que no existen). Del sitio anterior, solo
  el dominio. **Sin IP, sin nombre, sin email** en este registro (Supabase y
  Vercel sí guardan IPs en sus registros técnicos, como cualquier servicio).
- **Las visitas no se asocian a ninguna cuenta.** Del evento "ingreso"
  (iniciar sesión) la base anota solo dos marcas, que calcula ella y nunca
  el navegador: `es_equipo` (es un súper admin, para no contar al equipo) y
  `cuenta_nueva` (la cuenta se creó en las últimas 24 horas, para el
  embudo). Un "ingreso" sin sesión se descarta. **Todo se borra solo a los
  120 días** (lo hace el primer evento de cada día). Si se borra un perfil,
  las vistas a ese perfil quedan sin perfil (`perfil_id` se vacía solo).
  Antes de la revisión final se guardaba la cuenta (`user_id`); se sacó
  para no tener un historial de navegación por persona. **Límite honesto**:
  alguien con acceso a la base podría igual adivinar de quién es un
  navegador cruzando la hora de un "ingreso" con la última conexión de las
  cuentas. Por eso los Términos dicen "no guarda tu IP ni tu cuenta" (cierto)
  y no "es imposible saber de quién es".
- De dónde llegó (Instagram, Facebook, WhatsApp, Google, Mail, otro o
  directo) se decide al empezar cada visita y se mantiene hasta que termina.
  La marca `utm_source` de un link manda sobre todo lo demás (no se usa
  todavía en los reels ni en los mails: agregarla mejoraría el dato).
- **Solo anota el sitio de producción** (comunidadmetalesjulio.com.ar y
  metalesjulio.vercel.app): ni localhost, ni los tests, ni las vistas
  previas de Vercel. Tampoco robots, vistas previas de links ni navegadores
  automatizados. Durante un "Ver como" de HQ no cuenta un ingreso nuevo.
- La única puerta para anotar es la función `registrar_evento()`: valida
  todo contra listas fijas (las páginas de la app, `/perfil/:id` en vez del
  id, los tres "sin cuenta", los orígenes y los aparatos) y descarta en
  silencio lo que no pasa. **Frenos**:
  5.000 eventos por día en total (`visitas_tope_diario()`, un solo lugar) y
  300 por visitante en 24 horas. El contador del día solo suma lo que de
  verdad se anotó; pasado el tope, no se toca más la base ese día y HQ
  avisa qué días se llegó al tope (esos días se contó de menos). Peor caso
  medido (alguien llenando el tope todos los días): unos 220 MB en 120
  días (la base del plan gratis tiene 500 MB en total; en diciembre de 2026
  usaba 18 MB). La tabla `visitas_eventos` no se puede leer por API.
- Cualquiera puede llamar a `registrar_evento()` (tiene que ser así para
  contar visitantes sin cuenta), así que alguien decidido podría inflar los
  números: cambiando el código de visitante se saltea el freno de 300, y con
  una cuenta recién creada puede inflar "crearon su cuenta". El tope de
  5.000 por día lo limita. Son números para orientarse, no exactos; las
  cuentas nuevas de verdad están en "Cuentas y perfiles", que sale de la
  base y no se puede inflar.

Qué muestra HQ (`EstadisticasPage`, una sola llamada a `admin_estadisticas()`,
solo súper admins, con Hoy / 7 / 30 / 90 días, arranca en Hoy; la función no
acepta más de 90):

- Visitas: cuántos vieron los trabajos, cuántos se fueron sin mirar, cuántos
  entraron con su cuenta, páginas vistas, visitantes por día (con más de un
  día), de dónde llegan, desde qué aparato, páginas más vistas, perfiles más
  visitados y sitios que mandaron gente. Al tocar un recuadro, quiénes
  entraron (ver "Hoy y quiénes entraron", más abajo).
- De visitante a miembro: visitantes nuevos → quisieron participar → abrieron
  el registro → crearon su cuenta, y de dónde llegaron los que se sumaron.
  "Nuevo" = su primera visita cae en el período, sin contar a miembros que
  entran desde un aparato nuevo (iniciaron sesión con una cuenta de antes).
  "Crearon su cuenta" = ese navegador inició sesión con una cuenta creada en
  las 24 horas anteriores.
- Cuentas y perfiles (exactos, salen de la base): totales, cuentas sin
  perfil, cuentas nuevas en el período.
- Actividad: publicaciones activas (ofrecen / buscan), nuevas, mensajes,
  conversaciones, me gusta, rubros y provincias.
- Mails: estado de la invitación a clientes (mandándose o en pausa, con el
  motivo), enviadas, cuántos se sumaron después, bajas y rebotes; y el
  recordatorio de perfil (cuántos lo recibieron y cuántos completaron).

Cómo se ve (pedidos de Alan, 27 y 28/12/2026: "HQ queda igual, lo nuevo pasa
a estadísticas. Poné menos gráficos y más números en box" y "que las
estadísticas estén solo en una página, si no es demasiado y nadie las lee;
las más importantes"). La página de HQ Metales no se tocó; todo lo nuevo
vive en su propia sección del menú, "Estadísticas":

- **A la vista, en una sola pantalla** (en la compu entra sin bajar casi
  nada), solo visitas: los 4 recuadros (vieron los trabajos, se fueron sin
  mirar, con su cuenta, páginas vistas), el gráfico de visitantes por día
  (solo con más de un día) y "De dónde llegan".
- **Lo que ya está en HQ Metales no se repite** (28/12, Alan: "¿esto no está
  en HQ?"): se sacaron "Perfiles completos" (= "Miembros totales" de HQ),
  "Mensajes en el período" (HQ tiene "Mensajes totales") y "Publicaciones
  activas" (HQ tiene la tabla; acá quedan ofrecen / buscan en el detalle).
  "Cuentas nuevas en el período" pasó al detalle porque no es lo mismo que
  "Nuevos (últimos 7 días)" de HQ: cuenta también a quien no completó el
  perfil y sigue el período elegido.
- **"Ver todo el detalle"** (un `<details>` cerrado de entrada): aparatos,
  páginas y perfiles más vistos, sitios, el paso a paso de visitante a
  miembro, cuentas nuevas, cuentas sin perfil, ofrecen / buscan, me gusta,
  rubros, provincias y los mails. **Ningún número se repite** entre las dos
  partes.
- Si el freno apagó la invitación por mail, el aviso va arriba de todo, a la
  vista; si está andando, su estado queda en el detalle. El aviso dice **"en
  pausa"** (no "frenada") y va en **dorado, no en rojo** (28/12, Alan: "¿está
  bien que diga frenada? eso puede hacer que Bruno piense que algo está
  mal"): es una protección que funcionó, no una falla del sitio. Explica el
  motivo en simple ("si vuelven muchos mails porque la casilla ya no existe,
  se pausa sola para que los mails de la comunidad no caigan en spam") y
  cierra con "El sitio funciona normal." No se esconde: ya pasó que estuvo
  frenada 11 días sin que nadie se enterara.
- Los números con palabra van en singular cuando son 1 ("de 1 que entró", "1
  página vista", "1 rebote", "Este día se llegó al tope"), con `cuantos()`.
- **Un solo gráfico** (visitantes por día). Se sacaron "Cuentas nuevas por
  día" y "Mensajes por día"; la base sigue mandando esos datos por día, solo
  no se muestran.
- Recuadros (`Recuadros.tsx`): los grupos cortos (de dónde llegan, aparatos,
  paso a paso, rubros) van en recuadros más chicos, uno por fila de datos,
  con número y porcentaje (sobre la suma del grupo; el paso a paso, sobre los
  visitantes nuevos, y ese primer recuadro no muestra "100%"). Lo que puede
  ser largo (páginas, perfiles, sitios, provincias) va en listas con puesto,
  nombre y número, sin barras. En el celular todos los recuadros van de a
  dos.

### Hoy y quiénes entraron (31/12/2026)

Pedido de Alan: con "30 días" de entrada, "4 visitantes hoy" al lado de "10
entraron con su cuenta" (que era del período) no cerraba. Después: "¿podemos
identificar esos 4 visitantes tocando ese mismo botón? Si no están
registrados, que diga sin registro" y "hay que diferenciar si entraste a la
página y la cerraste o si entraste y pusiste ver los trabajos. Esos son los
verdaderos visitantes". SQL: `supabase/estadisticas-hoy.sql` (la misma
`admin_estadisticas()` quedó también en `comunidad-abierta.sql` y en el
esquema completo, para que volver a correr esos archivos no la pise).

- **Períodos**: Hoy (de entrada) · 7 días · 30 días · 90 días. Sin
  "Últimos": con cuatro botones no entraban en una fila en el celular.
  **Todos los recuadros siguen el período elegido**: ya no hay un recuadro
  "hoy" mezclado con números del período. El título dice de qué es: "Visitas
  de hoy (jue 31/12)" o "Visitas del vie 25/12 al jue 31/12". Con Hoy no hay
  gráfico por día (sería una sola columna).
- **Los 4 recuadros**: "Vieron los trabajos" (de N que entraron), "Se fueron
  sin mirar" (solo vieron la portada), "Con su cuenta" (y cuántos sin
  registro) y "Páginas vistas". Se sacó "visitas" (sesiones) de los
  recuadros: confundía con "visitantes".
- **Definiciones** (en la base, `por_visitante`; las mismas en la lista, así
  cada lista suma lo mismo que su recuadro):
  - "Vio los trabajos" = pasó por Buscar o por un perfil público.
  - "Se fue sin mirar" = no estuvo en ninguna página fuera de la portada.
  - "Con su cuenta" = inició sesión en el período **o** estuvo en una página
    que solo se ve con la sesión iniciada (Mensajes, Mi perfil, Favoritos,
    etc.). Antes contaba solo el inicio de sesión: un miembro que dejó la
    pestaña abierta desde el día anterior figuraba hoy "sin registro".
  - Se mira la página de cualquier evento (no solo de las vistas).
  - Los que no son ni una cosa ni la otra entraron con su cuenta directo a
    otra sección (por ejemplo, a completar el perfil): si hay, un renglón
    debajo de los recuadros los cuenta ("Otros N entraron con su cuenta
    directo a otra sección…"), así los números siempre suman el total.
- **"De dónde llegan"** ahora cuenta **visitantes** (según de dónde llegaron
  la primera vez en el período), no visitas: así suma justo el total y no
  puede decir "Instagram 5" con 4 visitantes. La base sigue mandando también
  la cuenta por visitas (`origenes`); la pantalla de antes la usaba.
- **"Las visitas se miden desde el lun 28/12"**: aparece solo si el período
  arranca antes del primer día con visitas anotadas (`medicion_desde`, lo
  calcula la base).
- **Quiénes entraron** (`QuienesEntraron.tsx`, `admin_visitantes()`): los
  recuadros "Vieron los trabajos", "Se fueron sin mirar" y "Con su cuenta"
  son botones ("Ver quiénes") que abren la lista ya filtrada por ese
  recuadro; el mismo recuadro o "Cerrar" la cierran; adentro hay filtros
  (Todos / Vieron los trabajos / Se fueron sin mirar / Con su cuenta). La
  lista se pide recién al abrirla.
  - Un renglón por visitante, **sin nombre**: hora en que entró (con el día
    si son varios días), "Con su cuenta" / "Cuenta nueva" / "Sin registro",
    aparato, de dónde llegó, cuántas páginas, y qué hizo (vio los trabajos /
    solo vio la portada / fue a otra sección, cuántos perfiles miró, si quiso
    dar me gusta, guardar o escribir, si abrió el registro, si entró más de
    una vez). La base no devuelve ningún código del visitante ni de la visita.
  - Se ven de a 50 ("Ver 50 más"); la base manda como mucho los 300 más
    recientes y avisa el total si hay más.
  - Aparte, **"Miembros que se conectaron"**, con nombre y la hora de su
    última conexión (`profiles.ultima_actividad`, el latido de "En línea
    ahora"; los Términos ya dicen que el equipo ve la última conexión). Sin
    los súper admins. Puede no coincidir con "Con su cuenta": un miembro con
    celular y compu son dos navegadores; un miembro sin perfil no tiene
    última conexión.
  - **Por qué los visitantes no tienen nombre**: los Términos dicen que el
    registro de visitas "no guarda tu IP ni tu cuenta", y es así (ver arriba,
    "Las visitas no se asocian a ninguna cuenta"). **Límite honesto**: con
    las dos listas en la misma pantalla, un día con pocas visitas alguien de
    HQ podría adivinar qué renglón "Con su cuenta" es qué miembro cruzando
    las horas. Los Términos siguen siendo ciertos (no se guarda la cuenta),
    pero no hay que prometer que es imposible saberlo.
- **"Ver como" ya no anota la última conexión del miembro**: antes, mientras
  alguien de HQ miraba la cuenta de un miembro, el latido (`useHeartbeat`)
  pisaba la última conexión de ese miembro y figuraba conectado. Ver "En
  línea ahora".

Cómo leer los números (también está en la pantalla):

- "Visitante" = navegador: celular, compu y el navegador de adentro de
  Instagram de la misma persona cuentan por separado; borrar los datos del
  navegador la vuelve "nueva". Está escrito debajo de los números, no
  escondido.
- No se cuentan los navegadores donde entró un súper admin en los últimos
  120 días (son del equipo), tampoco sus visitas de antes. Por eso un súper
  admin no debería iniciar sesión en la compu o el celular de otra persona
  (por ejemplo, en el local): ese navegador deja de contar hasta que se
  borren esos datos, a los 120 días.
- Las visitas se miden desde el día en que se activó esto (28/12/2026):
  antes no hay datos, y la pantalla lo aclara si el período arranca antes.
- Con muchísimos datos (el peor caso de arriba: alguien llenando el tope
  durante meses), la vista de 90 días tarda unos 14 segundos medidos en el
  banco de pruebas, y Supabase corta las consultas a los 8: podría no
  cargar. 7 y 30 días siguen andando. No está medido en el Postgres real.
- El gráfico es a mano (sin librería), de una sola serie, en un bronce
  (`#9a7426`) que llega al contraste mínimo sobre blanco — el dorado de la
  tienda no llega. Cada día se puede leer con el mouse, con el
  teclado y como tabla ("Ver los números"). Los ejes usan solo números
  enteros.

## Orden del feed ("Buscar en la comunidad")

Objetivo: que una publicación nueva tenga visibilidad inmediata, pero que
con el tiempo **no sean siempre las mismas 3 personas** las que aparecen
arriba de todo — y que el "me gusta" (♥) sí cuente para destacarse.

- **Primeras 24 horas**: la publicación aparece arriba de todo, ordenada por
  fecha de creación (más nueva primero) — mismo criterio de siempre.
- **Después de 24 horas**: la publicación pasa a un "pozo" que se reordena
  de forma **aleatoria pero ponderada por likes**: cuantos más "me gusta"
  tiene, más probabilidad (no garantía) tiene de aparecer arriba. Nunca es
  un ranking fijo por likes — sigue habiendo variedad, solo que el esfuerzo
  se nota más que en un sorteo 100% ciego.
- El orden aleatorio **se recalcula una vez por día** (semilla = fecha del
  día + id de la publicación), no en cada visita ni en cada scroll — así
  todos los que entran el mismo día ven un orden parecido y estable (no
  cambia si volvés a entrar 10 veces en la misma tarde), y al día siguiente
  se vuelve a barajar solo.
- Fórmula (ver `src/utils/feedOrder.ts`): `score = azarDelDía(id) × (1 +
  likes × 0.15)`. Un valor de peso más alto haría que los likes pesen más
  fuerte; 0.15 fue elegido para que influya sin volverse un ranking rígido.
- **Mientras la persona está mirando la lista, el orden no se mueve**
  (29/12/2026): se calcula una vez al entrar a "Buscar" y queda fijo hasta
  que sale de la página. Dar o sacar un me gusta cambia el número del
  corazón, pero no el lugar de la publicación. Antes se recalculaba en el
  momento: la publicación tocada saltaba de lugar (al dar me gusta subía,
  al sacarlo bajaba y podía quedar fuera de lo cargado) y parecía que
  desaparecía — lo vio Alan. Tampoco cambia si pasa la medianoche ni si la
  lista se vuelve a pedir; una publicación nueva entra en su lugar sin
  mover a las demás entre sí. `ordenarFeedEstable()` en
  `src/utils/feedOrder.ts`; prueba de navegador en
  `e2e/megusta-no-mueve.spec.ts`.

**"Buscar en la comunidad" no muestra las publicaciones propias** (pedido
explícito del dueño) — cada persona ve las suyas desde "Mis publicaciones",
no mezcladas con los resultados de búsqueda de terceros. Se filtran por
`autor_id !== userId` antes de aplicar el resto de los filtros
(`BuscarPage.tsx`, `sinPropias`).

**Pantalla de búsqueda simplificada** (pedido explícito del dueño, "tiene
que ser muy sencillo"): se sacó el contador de "N resultados" (para ganar
espacio en pantalla, sobre todo en celular) y la fila de chips de rubro
("Todos", "Soldadura", etc.) — quedaba redundante con el desplegable
"Rubro" que ya existe en el panel de búsqueda y mareaba con dos controles
haciendo lo mismo. El desplegable sigue siendo el único filtro de rubro.

## Feed infinito (scroll estilo Instagram)

**Pedido explícito del dueño**: en el celular, "Buscar en la comunidad"
tiene que sentirse como Instagram — aparece una publicación, uno va
scrolleando y van apareciendo más solas, sin tener que tocar un botón de
"página siguiente" ni nada parecido.

- `useInfiniteReveal` (`src/hooks/`) va revelando de a 10 publicaciones más
  a medida que el usuario se acerca al final de la lista (un
  `IntersectionObserver` sobre un elemento invisible al final). Cada
  búsqueda o cambio de rubro nuevo arranca mostrando de nuevo solo las
  primeras 10, no arrastra la cantidad que se había revelado antes.
- **Importante — esto NO es paginado real contra el servidor todavía**: la
  lista completa de publicaciones de la comunidad se sigue trayendo en una
  sola consulta (como ya se hacía), y lo que cambia es cuánto se dibuja en
  pantalla. Para el tamaño actual de la comunidad esto anda perfecto y es
  mucho más simple que coordinar paginado real del servidor con el orden
  aleatorio ponderado del feed (ver sección de arriba). **Si la comunidad
  crece mucho** (miles de publicaciones), en algún momento va a hacer falta
  pasar a traer de a tandas desde la base de datos en vez de todo junto —
  eso sí es un cambio más grande, para charlar cuando haga falta.
- En el celular esto ya se siente como Instagram porque las cards ya
  ocupan una sola columna en pantallas angostas (el grid de tarjetas ya
  estaba armado así, `minmax(270px, 1fr)` no deja entrar una segunda
  columna en un teléfono común) — no hizo falta un diseño nuevo para eso,
  solo el scroll infinito.

## Notificaciones de mensajes nuevos

- **Dentro de la plataforma**: el badge rojo en "Mensajes" del menú lateral
  ya mostraba la cantidad de mensajes sin leer. Se suma un aviso tipo toast
  al entrar a la app ("Tenés 2 mensajes nuevos") la primera vez que se
  detectan mensajes sin leer en la sesión, para que sea prácticamente
  imposible no darse cuenta.
- **Por mail**: cada persona puede elegir en "Mi perfil" si quiere recibir
  un mail cada vez que le llega un mensaje nuevo — casilla **"Avisarme por
  mail cuando reciba un mensaje"**, **tildada por default**. Si alguien la
  destilda, no le llega más mail (el mensaje sigue estando disponible
  adentro de la plataforma con su badge, esto solo apaga el mail).
  La Edge Function `notificar-mensaje` chequea esta preferencia antes de
  mandar el mail — ver [CLAUDE.md, sección de Mensajería](CLAUDE.md).
- **Por WhatsApp**: no implementado. Mandar un WhatsApp automático (a
  diferencia del mail, que es gratis con Resend hasta cierto volumen)
  requiere un servicio de terceros de pago (por ejemplo la API oficial de
  WhatsApp Business, o un intermediario como Twilio), con un proceso de
  verificación de negocio y un costo por mensaje enviado — no es algo que
  se pueda activar gratis ni en un rato. Queda anotado como posible mejora
  futura si en algún momento se decide pagar ese servicio.
- **Agrupado de mensajes seguidos (evita mandar un mail por cada uno)**:
  pedido explícito del dueño, le preocupa el costo por mail además de ser
  molesto para quien lo recibe — alguien que escribe "Hola", "como",
  "estas", "?" en globitos separados generaba 4 mails distintos por una
  sola idea. Primera versión: agrupaba solo dentro de la misma conversación
  (mismo remitente+destinatario+publicación) en una ventana de 5 minutos.
  **Se amplió después de una prueba real con 7 usuarios que generó 61 mails
  en un día** (61% del tope diario de 100 de Resend, ver "Avisos de
  capacidad" más abajo) — el agrupado por conversación no alcanzaba porque
  si a la misma persona le escribían 3 personas distintas (o la misma sobre
  2 publicaciones distintas) en esos 5 minutos, igual le llegaban 3 mails.
  Ahora `notificar-mensaje` agrupa por **destinatario nomás**, sin importar
  quién escribió ni sobre qué publicación, con una ventana de **15
  minutos**: si ya se le avisó hace menos de eso que tiene algo nuevo, no
  se manda otro mail (todo se sigue viendo igual adentro de la plataforma,
  con su badge de no-leídos). Por eso el mail que sí se manda es
  **completamente genérico** ("Tenés mensajes nuevos", sin nombrar a quién
  ni sobre qué publicación) — un solo mail puede representar mensajes de
  varias personas/publicaciones distintas, así que ya no tiene sentido
  personalizarlo, solo un link para entrar a la plataforma y revisar.
  **Importante**: como esta función se despliega copiando el archivo a
  mano en el dashboard de Supabase (no hay auto-deploy vía git para Edge
  Functions en este proyecto), cualquier cambio a
  `supabase/functions/notificar-mensaje/index.ts` necesita que alguien
  vuelva a pegarlo en Supabase Dashboard > Edge Functions > notificar-mensaje
  para que tenga efecto real — el commit a git por sí solo no alcanza.

## Actualización de datos sin recargar la página a mano

**El pedido original era "que la página se recargue cada 30 segundos"** para
que a nadie se le pasen mensajes nuevos por no apretar F5. Se implementó el
mismo objetivo de otra forma, a propósito:

- La app ya consultaba solita, en segundo plano, si había mensajes nuevos
  (antes cada 45 segundos) sin que la persona tuviera que hacer nada — esto
  se bajó a **cada 30 segundos**, como se pidió.
- **No se implementó como un recargado completo de la página** (`F5`
  automático) porque eso resetea cualquier cosa que la persona esté haciendo
  en ese momento — a mitad de escribir una publicación, un mensaje, con un
  modal abierto — lo cual sería una experiencia peor que el problema que se
  quiere resolver (y en el celular, further, se nota mucho más). Con la
  consulta en segundo plano cada 30 segundos, el badge y el aviso de
  mensajes nuevos se actualizan solos sin que nadie pierda lo que estaba
  haciendo. Si en algún momento se prefiere el recargado literal de la
  página, es un cambio chico de revertir — avisar antes de tocarlo de nuevo
  porque ya se decidió así una vez.

## Velocidad al cambiar de pantalla (caché de React Query)

**Pedido del dueño**: que la plataforma se sienta más rápida y dinámica al
moverse entre pantallas. Midiendo antes de tocar nada, la causa principal
era que `new QueryClient()` estaba **sin configurar** en `App.tsx`: el
default de React Query es `staleTime: 0`, o sea que considera todos los
datos vencidos al instante y **vuelve a pedirle todo a Supabase en cada
cambio de pantalla**, mostrando "Cargando…" aunque se hubiera estado ahí
tres segundos antes. Entrar a "Buscar en la comunidad" son 4 consultas
(publicaciones, mis likes, mis guardados, no-leídos), y la latencia medida
contra Supabase es de ~140ms cada una.

La configuración que se puso:
- `staleTime: 60_000` — un minuto de "fresco". Moverse entre pantallas
  dentro de ese rato no pide nada de red: se muestra al instante lo que ya
  está en memoria. Pasado el minuto vuelve a pedir, pero mostrando los
  datos viejos mientras tanto (sin pantalla de carga).
- `refetchOnWindowFocus: false` — volver a la pestaña del navegador ya no
  recarga todo. Los mensajes nuevos se siguen detectando aparte, con el
  chequeo propio cada 30s de `useUnreadCount`.
- `retry: 1` — el default son 3 reintentos con espera creciente; si
  Supabase no responde, la persona se comía varios segundos antes de ver
  el error.

**Verificado con una medición, no a ojo**: navegando 5 veces entre dos
pantallas, las llamadas de red pasaron de **4 a 1**.

**Por qué es seguro cachear acá**: los likes y guardados no dependen de
volver a pedir — actualizan la caché directamente con `setQueryData`
(`useLikes`/`useGuardados`), así que el cacheo los mejora en vez de
romperlos. Y todo lo que sí necesita refrescar de verdad usa
`invalidateQueries`, que fuerza el pedido sin importar el `staleTime`.

**Caso borde que hubo que cerrar**: las acciones de HQ Metales (suspender,
reactivar, eliminar a alguien, eliminar una publicación) cambian lo que se
ve en "Buscar en la comunidad" — `comunidad_publicaciones` filtra a los
suspendidos y ya no incluye lo eliminado. Antes esto se auto-corregía sin
querer, porque navegar volvía a pedir todo; con caché había que hacerlo
explícito, así que `refetch()` en `AdminPage` ahora también invalida
`COMUNIDAD_PUBLICACIONES_KEY`. **Si se agrega una acción nueva de admin que
afecte lo que se ve en el feed, hay que acordarse de invalidar esa clave
también.**

**El peso inicial del sitio NO es un problema — se midió y se descartó a
propósito.** En algún momento se planteó como pendiente "bajar los 621kB
que descarga el sitio", pero ese número era el del código **sin
comprimir**: lo que realmente viaja por la red son **226kB**, porque se
comprime antes de enviarse. Midiendo el tiempo real de carga con la
conexión simulada (después de calentar la CDN, si no la primera medición
sale distorsionada):

| Conexión | Ve el contenido | Carga completa |
|---|---|---|
| WiFi rápido | 0,4 s | 1,1 s |
| 4G típico | 0,9 s | 1,6 s |
| 3G / señal mala | 1,8 s | 2,9 s |

Hacer `lazy` los modales de login/registro (que hoy se descargan aunque
el visitante nunca los abra) ahorraría unos 30-40kB comprimidos: entre
100 y 300 ms según la conexión, imperceptible para una persona, a cambio
de tocar el login que es crítico. **Decisión del dueño: no hacerlo.** Si
en el futuro la velocidad vuelve a ser tema, el cuello de botella real
van a ser las fotos (cargarlas recién al hacer scroll), no el código.

## Título y descripción de publicaciones: primera letra en mayúscula

**Pedido explícito del dueño**: igual que ya pasaba con nombre/apellido
(ver CLAUDE.md), el título y la descripción de una publicación se
capitalizan (`capitalizarOracion` en `utils/format.ts`) — a diferencia de
`capitalizarNombre` (que pone cada palabra en mayúscula, para nombres
propios), acá solo se toca la primera letra de todo el texto, dejando el
resto tal cual lo escribió la persona.

Se aplica **en las dos puntas**, mismo criterio que nombre/apellido: al
guardar (`NuevaPublicacionModal.tsx`, para que las publicaciones nuevas ya
queden bien guardadas) y al mostrar (`PublicacionCard.tsx`,
`MisPublicacionCard.tsx`, `AdminPublicacionesTable.tsx`, y en todos los
lugares donde se muestra el título de la publicación asociada a una
conversación: `agruparConversaciones()`, y los 3 lugares donde se abre una
conversación nueva desde una card en Buscar/Guardados/Mini perfil público)
— así las publicaciones viejas, guardadas en minúscula antes de este
cambio, también se ven bien sin necesitar migrar datos.

**No se aplica** al cuerpo de los mensajes privados ni al comentario de
una denuncia — esos son texto textual de la persona (en una denuncia
puntualmente funciona como una especie de "declaración", tiene más sentido
dejarlo tal cual se escribió que prolijizarlo).

## Fotos de publicaciones: formato uniforme

- **Antes**: cada foto se mostraba "sin recortar" (podía quedar con espacios
  en blanco a los costados si la foto no tenía la misma proporción que el
  recuadro de la card) — buscando no perder nunca el encuadre real de la
  foto.
- **Ahora**: para que la comunidad se vea prolija y pareja (estilo
  Instagram), las miniaturas en las cards usan un **formato cuadrado fijo
  (1:1)**, recortando al centro las fotos que no sean cuadradas. Es un
  recorte solo visual (CSS) — el archivo original que subió la persona
  **no se modifica ni se pierde**, sigue intacto en Storage.
- **El lightbox (foto grande a pantalla completa) sigue mostrando la foto
  completa, sin recortar** — así nunca se pierde el detalle real de lo que
  se subió, solo se recorta la miniatura chica de la card para que la
  grilla se vea uniforme.
- No se agregó un editor de recorte interactivo (elegir manualmente qué
  parte de la foto recortar) — sigue siendo, a propósito, la misma decisión
  ya tomada antes de no meterse con la complejidad de un cropper. Si en el
  futuro se necesita que la persona elija qué parte de su foto se recorta,
  es una mejora aparte.
- **Tope de fotos por publicación: 2 (antes 3).** Se bajó para cuidar el
  margen de espacio del plan gratuito de Supabase (500MB entre base de
  datos y Storage, y las fotos son casi todo lo que ocupa ese espacio) — con
  el tope en 3 fotos, la comunidad llegaba al límite mucho antes. Bajarlo a
  2 estira notablemente cuántas publicaciones con fotos entran antes de
  necesitar pasar a un plan pago. Es solo una constante
  (`MAX_FOTOS` en `src/utils/publicaciones.ts`), fácil de subir de nuevo si
  en algún momento se pasa a un plan con más espacio.

## Diseño visual

Se mantiene la paleta e identidad de marca (dorado/negro, tipografía
Montserrat — ver "Identidad visual" en CLAUDE.md), pero se subió el nivel de
pulido general: más aire entre elementos, sombras más suaves, mejor
jerarquía tipográfica, el corazón de "me gusta" más grande y con mejor
respuesta visual al tocarlo, y todo pensado primero para el celular — la
mayoría de la gente va a encontrarse con la comunidad scrolleando desde el
teléfono, no desde una computadora.

## Términos y Condiciones

**Aceptarlos es obligatorio para poder publicar o mandar mensajes** — sin
tildar la casilla en "Mi perfil", `perfilSchema` rechaza el formulario y no
se puede guardar. El texto se muestra en un modal (`TerminosModal` /
`TerminosContenido`, en `src/components/perfil/`), accesible con un link al
lado de la casilla — se puede leer sin tildarla.

La idea central del texto (pedida explícitamente por el dueño, es la base
de todo lo demás que diga): **la plataforma solo conecta gente, no
interviene ni se beneficia de ninguna compra/venta/trabajo pactado entre
miembros** — todo acuerdo, pago, calidad y cumplimiento es responsabilidad
exclusiva de las partes involucradas, sin responsabilidad de Metales Julio.

**El texto actual es un punto de partida genérico**, escrito para poder
completar el perfil ya mismo — está pensado para revisarse/reemplazarse más
adelante (por ejemplo, con ayuda de un abogado) antes de que la plataforma
tenga uso real más allá de amigos probando.

**También se puede leer sin estar registrado**: el footer de la vista
pública (`PublicLandingPage.tsx`) tiene un link "Términos y Condiciones"
que abre el mismo `TerminosModal` — reutilizado tal cual, sin duplicar el
texto en ningún lado. Ese mismo footer tiene el aviso de copyright ("©
{año} Comunidad Metales Julio — Todos los derechos reservados").

### Una vez aceptados, quedan bloqueados (no se puede "desaceptar")

**Pedido explícito del dueño, regla importante**: apenas alguien acepta la
versión actual de los Términos, la casilla en "Mi perfil" pasa a mostrarse
**tildada, gris y bloqueada** (no se puede interactuar con ella), junto con
la fecha y hora exacta en que se aceptó (`terminos_aceptados_at`,
formateada con `formatFecha`). No hay forma de "desmarcarla" y dejar de
haber aceptado — ni por accidente ni a propósito.

Esto se resuelve en `PerfilPage.tsx` mostrando dos variantes visuales según
si `profile.terminos_version_aceptada === TERMINOS_VERSION_ACTUAL`: si ya
aceptó, se muestra un checkbox puramente decorativo (`checked disabled`,
no registrado en el formulario); si no, el checkbox interactivo de
siempre. Al guardar, el valor sigue mandándose igual (`react-hook-form`
conserva el valor de un campo aunque deje de estar registrado en pantalla,
ver test `PerfilPage.test.tsx` que confirma esto puntualmente) — verificado
con un test dedicado porque es una regla que no se puede permitir que se
rompa silenciosamente.

Si en el futuro se sube `TERMINOS_VERSION_ACTUAL` (ver más abajo), el
bloqueo se levanta solo para la persona que había aceptado la versión
vieja — vuelve a ver el checkbox interactivo, tiene que aceptar la versión
nueva, y una vez que lo hace se vuelve a bloquear con la fecha nueva.

### Versionado — clave si el texto cambia más adelante

**Pedido explícito del dueño, importante**: si en el futuro se actualiza el
texto de los Términos, **a todas las personas les tiene que volver a
aparecer la casilla destildada, y no van a poder publicar ni mandar
mensajes hasta que vuelvan a aceptar** — no alcanza con que ya la hayan
tildado una vez en el pasado.

Por eso no se guarda un simple `true`/`false`, se guarda un **número de
versión**:
- `TERMINOS_VERSION_ACTUAL` vive en `web/src/constants/terminos.ts`.
- `profiles.terminos_version_aceptada` (entero, arranca en `0` = "nunca
  aceptó nada") guarda qué versión aceptó cada persona, más
  `terminos_aceptados_at` (timestamp de esa aceptación).
- "¿Puede publicar/mandar mensajes?" siempre se resuelve comparando
  `terminos_version_aceptada === TERMINOS_VERSION_ACTUAL` — si no coinciden
  (porque nunca aceptó, o porque aceptó una versión vieja), queda bloqueado
  en los dos lados: cliente (checkbox destildada, botón "+ Nueva
  publicación" deshabilitado, el compose de mensajes reemplazado por un
  aviso) y servidor (las policies `insert_own_publicaciones` e
  `insert_mensajes` exigen `terminos_version_aceptada >= N`, con el número
  de la versión vigente: hoy `>= 2`).

**Para actualizar el texto en el futuro, son 2 pasos, no 1** (mismo patrón
que ya existe con `CATEGORIES`/`CATEGORY_COLORS`, documentado en
CLAUDE.md):
1. Editar `TerminosContenido.tsx` con el texto nuevo.
2. Subir `TERMINOS_VERSION_ACTUAL` en `terminos.ts`, **y** actualizar el
   número correspondiente (`>= N`) en las tres policies de
   `supabase-schema.sql` (`insert_own_publicaciones`, `insert_mensajes` e
   `insert_denuncia_tras_intercambio`). Y cambiar la línea fija "Última
   actualización" de `TerminosContenido.tsx`. (Las vistas públicas no
   dependen de la versión: sin cuenta se ve a todos.)

Si se hace solo el paso 1 y no el 2, nadie se entera de que cambió nada —
por eso el número vive hardcodeado en dos lugares en vez de en un solo
`.env`: es la forma más simple de que el cambio sea imposible de olvidar a
medias (si solo se toca el código de React pero no la base, la policy
vieja igual sigue dejando publicar con la versión anterior).

**Bug encontrado y arreglado durante el desarrollo**: el primer chequeo de
"perfil completo" en "Mis publicaciones" solo miraba si la fila de
`profiles` existía, no si los Términos estaban aceptados — alguien con un
perfil de antes de esta funcionalidad podía seguir publicando sin haber
aceptado nunca nada. Se corrigió agregando el chequeo real (de versión) en
las dos capas descriptas arriba.

### Versión 2 — cláusula de uso de datos

Pedido explícito del dueño: sumar al texto algo dejando en claro que los
datos de los usuarios **solo los usa Comunidad Metales Julio**, y
únicamente para el funcionamiento de la plataforma (administrar la cuenta,
que otros miembros puedan contactar por mensajería interna, y comunicarse
con la persona cuando haga falta — avisos, moderación, soporte), sin
venderlos ni compartirlos con terceros ajenos a la comunidad salvo
obligación legal — texto agregado dentro de la sección "4. Tus datos" de
`TerminosContenido.tsx`, redactado con el lenguaje habitual de una
cláusula de uso/privacidad de datos (mismo tono que el resto del texto,
sin ser un documento legal formal).

Al ser un cambio de contenido real (no un typo), subió
`TERMINOS_VERSION_ACTUAL` a `2` — eso hace que a **todas** las personas que
ya habían aceptado la versión 1 les vuelva a aparecer la casilla
destildada y no puedan publicar ni mandar mensajes hasta volver a aceptar
(comportamiento esperado, ver "Versionado" arriba). Se actualizó el número
en todos los lugares que lo exigen (`terminos.ts` + las policies de
`supabase-schema.sql`: `insert_own_publicaciones`, `insert_mensajes`,
`insert_denuncia_tras_intercambio`) — **hay que volver a correr
`supabase-schema.sql` en el SQL Editor de Supabase para que este cambio
tenga efecto real**, no alcanza con el deploy de `web/`.

### Texto de diciembre 2026 — comunidad abierta (sin subir la versión)

La sección 4 se reescribió para la comunidad abierta y el registro de
visitas: qué se ve sin cuenta, que no hay que escribir teléfonos ni mails
en los textos, cómo se cuentan las visitas y con qué servicios técnicos se
comparten datos. **Es la única excepción a la regla de arriba**: por
decisión de Alan, la versión sigue en 2 y nadie tiene que volver a aceptar.
Detalle en "Comunidad abierta (diciembre 2026)" > "Términos y Condiciones
de diciembre 2026".

### HQ Metales: cuántos aceptaron la versión vigente

**Pedido explícito del dueño**, a raíz de notar que le volvió a pedir aceptar
los Términos tras la versión 2: sumar una tarjeta de estadística más,
**"Aceptaron los Términos vigentes"**, junto a las otras 6 (En línea ahora,
Miembros totales, Nuevos, Suspendidos, Mensajes totales, Contactos). Se
calcula en el cliente comparando `terminos_version_aceptada` de cada fila
(devuelta ahora por `admin_listar_miembros()`, agregada al final de sus
columnas) contra `TERMINOS_VERSION_ACTUAL` — mismo patrón que ya usan
`PerfilPage`/`MisPublicacionesPage`/`ConversationModal` para saber si una
persona puede publicar o mandar mensajes. Como con cualquier cambio al
`returns table` de esta función, hace falta volver a correr
`supabase-schema.sql` en el SQL Editor para que la columna nueva llegue de
verdad (ver el comentario de "drop function" ya documentado más arriba).

De paso, pedido de seguimiento del dueño: la misma información también
como **columna "Términos" en la tabla de miembros** (no solo el total de
arriba), para ver de un vistazo quién falta que acepte — badge verde
"✓ Aceptó" o amarillo "Pendiente" por fila (`MembersTable.tsx`), ordenable
como el resto de las columnas. No se agregó a la exportación a Excel de
miembros (no pedido explícitamente, se puede sumar después si hace
falta).

### Avisar por mail cuando cambian los Términos (pendiente, ya no depende del dominio)

**Pedido explícito del dueño**: que a todos los miembros les llegue un mail
avisando cuando el texto de los Términos cambia de versión, para que sepan
que tienen que volver a aceptarlo. Todavía no implementado, pero el
bloqueo que tenía (Resend en modo sandbox, solo podía mandarle mail a una
única casilla de prueba) ya se resolvió: se verificó el dominio propio
`comunidadmetalesjulio.com.ar` en Resend (DNS delegado a Cloudflare —
NIC.ar no tiene editor de DNS completo, así que primero hubo que migrar la
delegación del dominio a Cloudflare, y de paso ese mismo cambio se usó para
conectar el dominio a Vercel, ver "Infra: dominio propio
(comunidadmetalesjulio.com.ar) vía Cloudflare"). La idea acordada es
que esto **no sea un trigger automático** (subir la versión es un cambio
de código manual y poco frecuente, no vale la pena construir
infraestructura aparte para detectarlo solo) — en cambio, va a ser un paso
más a mano que se hace la próxima vez que se suba
`TERMINOS_VERSION_ACTUAL`: juntar los emails de `profiles`/`auth.users` y
mandar el aviso vía la API de Resend en ese mismo momento.

**Con el texto de diciembre 2026 (comunidad abierta) este mail todavía no
se mandó.** Como no se subió la versión, no sería para pedir que acepten de
nuevo sino para contar el cambio. Ojo:
el cupo de Resend es el mismo que usan la invitación a clientes y el
recordatorio de perfil, así que mandarlo a todos de una vez puede dejar
sin cupo a la invitación ese día.

## Moderación de publicaciones desde HQ Metales

**Pedido explícito del dueño**: HQ Metales puede eliminar cualquier
publicación de la comunidad, con un buscador para encontrarla por usuario
(nombre, apellido o email del autor) o por texto de la publicación (título,
descripción o rubro) — `admin_listar_publicaciones()` /
`admin_eliminar_publicacion(target_id)` en `supabase-schema.sql`, tabla
`AdminPublicacionesTable` en la interfaz.

Eliminar una publicación borra en cascada sus likes y los mensajes
asociados (mismas foreign keys `on delete cascade` que ya existían). **No
borra las fotos del bucket de Storage** — quedan huérfanas ahí (mismo
límite que ya tenía `admin_eliminar_perfil` con las publicaciones de un
perfil borrado). Si el espacio de Storage se vuelve un problema real (ver
la sección de fotos/margen de espacio), hay que sumar una limpieza aparte.

## Filtro de lenguaje ofensivo

**Pedido explícito del dueño**: que la plataforma no permita insultos, ni
en publicaciones públicas ni en mensajes internos.

**Importante — límite real de este filtro**: no es un detector real de
"cualquier idioma", eso requeriría un servicio de moderación con IA (pago,
con costo por request, y otra dependencia externa más). Lo que se
implementó es una **lista de palabras mantenible a mano**
(`web/src/constants/palabrasProhibidas.ts` del lado del cliente,
`contiene_insulto()` en `supabase-schema.sql` del lado del servidor — las
dos listas tienen que tener las mismas palabras, es el mismo patrón de "dos
lugares" que `CATEGORIES` y `TERMINOS_VERSION_ACTUAL`) que cubre insultos
comunes en español (Argentina) e inglés. Se puede esquivar con acentos
raros, espacios entre letras, o insultos en otros idiomas — es un filtro
razonable, no una solución perfecta.

- **Cliente**: al crear una publicación (`NuevaPublicacionModal`) o mandar
  un mensaje (`ConversationModal`), se chequea el texto antes de mandarlo —
  si matchea, se avisa con un toast y no se llega a mandar la request.
- **Servidor (el que de verdad importa)**: las policies
  `insert_own_publicaciones` e `insert_mensajes` llaman a
  `contiene_insulto()` — no se puede esquivar llamando a la API directo.
- El chequeo normaliza acentos/mayúsculas y usa límites de palabra (`\b` /
  `\y`) para no marcar falsos positivos dentro de otras palabras (por
  ejemplo, que "gil" no dispare adentro de "ágil" o "agilidad").
- Alcance actual: título y descripción de publicaciones, cuerpo de
  mensajes. La descripción del perfil ("Contanos sobre vos") no está
  cubierta todavía.

## En línea ahora (HQ Metales)

**Pedido explícito del dueño**: poder ver cuánta gente está usando la
plataforma en este momento, no solo estadísticas históricas.

- `profiles.ultima_actividad` se pisa cada 60 segundos mientras haya una
  sesión activa (`useHeartbeat`, montado en `AppShell` — corre para toda la
  app logueada). Es distinto de `ultima_conexion` (que es
  `auth.users.last_sign_in_at`, solo se actualiza al loguearse): alguien
  puede estar 20 minutos activo sin volver a loguearse, y acá sí se
  reflejaría.
- **Sin Realtime, mismo criterio que el resto de la plataforma** (ver
  "Notificaciones de mensajes nuevos") — no hay un contador que se actualice
  solo en vivo, es un latido + un cálculo en cada carga del panel de admin.
- "En línea ahora" en el primer tile de HQ Metales cuenta a quienes tuvieron
  actividad en los últimos 3 minutos (`MINUTOS_EN_LINEA` en
  `src/utils/adminStats.ts` — un poco más que los 60s del latido, para no
  perder a nadie por una demora de red puntual).
- Si la persona todavía no completó su perfil, el latido no tiene efecto
  (no existe la fila para actualizar) — no cuenta como "en línea" hasta que
  complete el perfil, mismo criterio que el resto de las estadísticas de
  HQ Metales.
- **Durante un "Ver como" de HQ no late** (31/12/2026): antes pisaba la
  última conexión del miembro que se estaba mirando, y figuraba "en línea"
  y en "Miembros que se conectaron" sin haber entrado. Se chequea en dos
  lugares: `impersonatingLabel` apaga el latido, y `enVerComo()` (de
  AuthContext) en cada latido, porque supabase-js avisa la sesión del
  miembro un instante ANTES de que `verComo()` termine y ponga el cartel. La
  marca se prende antes de pedir la sesión y se apaga solo si de verdad se
  volvió a la cuenta propia o se cerró la sesión (si volver falla, sigue
  prendida). Las últimas conexiones que ya quedaron pisadas por un "Ver
  como" de antes no se pueden corregir. Test: `VerComoLatido.test.tsx`.

## Infra: rutas directas (F5) daban 404 en Vercel

**Bug encontrado y arreglado**: entrar directo a una URL como
`metalesjulio.vercel.app/buscar` (escribiéndola a mano, recargando la
página, o abriendo un link compartido) daba **404: NOT_FOUND** de Vercel,
aunque esa misma ruta funcionaba perfecto navegando desde adentro del
sitio.

Causa: React Router maneja esas rutas **solo del lado del cliente** (en el
navegador, con JavaScript ya cargado) — pero cuando el navegador pide
`/buscar` directo al servidor, Vercel busca un archivo real con ese nombre
en la build, no lo encuentra (no existe, es una ruta "virtual" que React
Router inventa) y devuelve un 404 real, antes de que la app llegue siquiera
a cargar.

Arreglado con `web/vercel.json`, que le dice a Vercel: para cualquier ruta
que no sea un archivo real, servir `index.html` igual (`rewrites`) — recién
ahí carga el JavaScript y React Router toma el control y muestra la
pantalla correcta. **No se pudo agregar un test automático para esto**: los
tests de Playwright corren contra el servidor de desarrollo de Vite
(`npm run dev`), que ya resuelve este caso solo por su cuenta -- el bug es
específico de cómo Vercel sirve los archivos estáticos en producción, así
que solo se puede confirmar entrando de verdad al sitio desplegado.

## Infra: puerto fijo para dev/preview/e2e (5999)

**Bug encontrado y arreglado**: los tests e2e empezaron a fallar mostrando
contenido de **otro proyecto del dueño** (`CarnesdeMontoya`) en vez del
sitio de la comunidad, sin ningún error visible.

Causa: en esta máquina suelen correr **varios proyectos de Vite en
paralelo** (este, `CarnesdeMontoya`, `Biddit`). Ninguno tenía un puerto fijo,
así que cada `npm run dev` iba tomando el siguiente puerto libre a partir
del 5173 por default de Vite -- con el tiempo se acumulan decenas de
servidores de desarrollo abiertos en puertos consecutivos (5173, 5174,
5175...). Playwright, configurado con `reuseExistingServer: true`, al
buscar un servidor en el puerto que le tocaba, encontraba **el de otro
proyecto** ya escuchando ahí y lo reusaba sin quejarse -- los tests corrían
contra la app equivocada.

Arreglado fijando el puerto de este proyecto bien lejos de esa zona de
choque (`5999`, en `vite.config.ts` y `playwright.config.ts`) y agregando
`strictPort: true`, para que si alguna vez el puerto está ocupado de
verdad, el arranque falle fuerte y visible en vez de saltar de puerto en
silencio (que es lo que permitió este bug en primer lugar). También se
ajustó `reuseExistingServer` a `!process.env.CI` -- en CI siempre arranca
de cero, en la máquina local reusa (más rápido para iterar) pero ahora
sobre un puerto que ningún otro proyecto va a pisar.

## Notificaciones del navegador

Además del aviso por mail y el badge adentro de la app, quien tiene el
sitio abierto en otra pestaña recibe un aviso nativo del navegador cuando
le llega un mensaje nuevo (el chequeo de no-leídos ya corría cada 30s, ver
sección de arriba — esto solo agrega la notificación cuando ese número
sube respecto al valor anterior, `deberiaAvisarPorAumento()` en
`src/utils/notifications.ts`).

**No es push real** (no llega con el navegador cerrado) — eso necesitaría
un Service Worker + claves VAPID + un mecanismo del lado del servidor para
mandar el aviso sin que el sitio esté abierto. Decisión explícita de no
hacerlo así por ahora: mucho más simple esto, y cubre el caso pedido
("avisame si tengo otra pestaña abierta").

Hay un botón "🔔 Activar avisos" en la topbar, visible solo mientras el
permiso del navegador todavía no se pidió (`Notification.permission ===
"default"`) — una vez concedido o rechazado, desaparece (el navegador ya
decidió, no hay nada más que pedir desde acá).

## Avisos de me gusta (campanita) (29/12/2026)

Pedido de Alan: que la persona se entere **adentro de la plataforma** (no
por mail) de que alguien le puso me gusta a una de sus publicaciones. Eligió
(entre varias opciones) una **campanita en el encabezado con una lista**, y
que diga **solo cuántos** me gusta llegaron, **no quién** los dio — igual
que el resto del sitio, donde nadie ve quién dio me gusta (cada cuenta lee
solo sus propios me gusta, ver "Comunidad abierta").

**Qué se ve** (`AvisosCampana.tsx`, en el encabezado de la app logueada,
entre el saludo y "Salir"; en celular, entre el saludo y el menú; los
visitantes no la ven):

- La campanita con un número rojo (el mismo `nav-badge` de "Mensajes") con
  la cantidad de me gusta nuevos; hasta 99, después "99+". Sin nuevos, la
  campanita sola. Para lectores de pantalla: "Avisos: 3 me gusta nuevos".
- Al tocarla se abre un panel "Avisos · Me gusta del último mes" con un
  renglón por **publicación y día** (en hora argentina), lo más reciente
  arriba, como mucho 30 renglones:
  - "Tu publicación **Anillo de plata** recibió 2 me gusta nuevos" (todos
    nuevos), "… recibió 3 me gusta, 1 nuevo" (algunos ya vistos) o "…
    recibió 4 me gusta" (ninguno nuevo); debajo, "hoy", "ayer" o "26/12".
  - El título va **sin el punto final** (ni coma, punto y coma, dos puntos
    o "…"), solo dentro de la campanita: con títulos como "Bombilla de
    alpaca con calado de rata." la frase quedaba "…de rata. recibió 1 me
    gusta" (se vio con datos reales el 29/12; Alan aprobó sacarlo). "!" y
    "?" quedan. `tituloParaAviso()` en `utils/avisos.ts`.
  - Los nuevos van resaltados en crema con una raya dorada a la izquierda.
  - Tocar un renglón (o "Ver mis publicaciones", al pie) lleva a "Mis
    publicaciones".
  - Sin me gusta en el último mes: "Todavía no tenés avisos. Cuando alguien
    le ponga me gusta a una de tus publicaciones, te vas a enterar acá."
- Se cierra con Escape (y el foco vuelve a la campanita), tocando afuera o
  al cambiar de página.
- **En celular (hasta 600px) el saludo muestra solo el nombre**, sin
  "Hola," ("Ana" en vez de "Hola, Ana"), y la campanita mide 32px y va
  pegada al botón del menú. Motivo, medido con Playwright: con la campanita
  al lado, un nombre mediano ("Juan Pablo", "Guadalupe") pasaba el
  encabezado a dos renglones en pantallas de 390px, donde antes entraba en
  uno. Con esos ajustes el encabezado mide **lo mismo que antes** de la
  campanita para 6 nombres de largo distinto en todos los anchos de 320 a
  1366px, en Chromium y en WebKit (los nombres muy largos, como "María de
  los Ángeles", ya pasaban a dos renglones antes y siguen igual). En
  computadora sigue diciendo "Hola, Nombre".

**Cómo funciona** (`supabase/avisos-me-gusta.sql`, espejo en
`supabase-schema.sql`):

- `mis_avisos_me_gusta()` (security definer, solo `authenticated`): los me
  gusta de los últimos 30 días a **mis** publicaciones, agrupados por
  publicación y día. Devuelve `publicacion_id, titulo, dia, cantidad,
  nuevos, ultimo_at` — ninguna columna dice quién dio el me gusta. No cuenta
  los que alguien se dio a sí mismo.
- "Nuevos" = los que llegaron después de `avisos_vistos.me_gusta_vistos_at`
  (una fila por persona; si nunca abrió la campanita, todos son nuevos). La
  tabla está cerrada: nadie la lee ni la escribe directo, solo las dos
  funciones, cada una con la fila de quien la llama.
- `marcar_avisos_me_gusta_vistos(p_hasta)`: se llama al abrir la campanita,
  con la fecha del último me gusta que **se mostró** (así uno que llega
  justo mientras se abre no se marca como visto sin haberse visto). Nunca
  va para atrás ni más allá de ahora. **Ojo**: el sitio manda esa fecha
  **tal cual la devolvió la lista** (`ultimoMostrado()` en
  `utils/avisos.ts`), sin pasarla por `Date`: la base guarda microsegundos
  y `Date` los corta a milésimas; con la fecha recortada, el último me
  gusta quedaba después de "visto hasta" y **seguía como nuevo para
  siempre** (se detectó al armar las pruebas; el banco de PGlite no lo
  mostraba porque PGlite redondea `now()` a milésimas — hay una prueba que
  fuerza microsegundos a propósito).
- Mientras el panel está abierto, lo que era nuevo **sigue resaltado**
  aunque ya se haya marcado (se congela lo que se mostró al abrir); el
  número rojo, en cambio, se borra al toque.
- Durante un **"Ver como"** de HQ Metales, abrir la campanita **no** marca
  nada: mirar no le borra los avisos a la persona.
- Sin Realtime, igual que "Mensajes": se pide al entrar y cada 60 segundos
  (`useAvisosMeGusta.ts`).
- Si la base no tiene todavía las funciones (o falla la primera carga), la
  campanita **no aparece**, en vez de mostrar algo roto. Por eso el orden
  para publicar es: primero correr `supabase/avisos-me-gusta.sql` (el
  control del final tiene que dar 4 veces "bien"), después subir el sitio.

**No confundir** con el botón "🔔 Activar avisos" de la sección de arriba
(notificaciones del navegador): al 29/12/2026 ese botón ya no está en el
encabezado (`requestNotificationsPermission` no se usa en ningún
componente); la campanita es otra cosa y no pide ningún permiso.

## Publicaciones guardadas/favoritas

Botón 🔖 en cada card de "Buscar en la comunidad" (al lado del corazón de
like) para guardar una publicación sin tener que acordarse de buscarla de
nuevo. Nueva sección **"Favoritos"** en el sidebar (nombre visible para la
persona; internamente la tabla/rutas siguen llamándose "guardados" —
`publicaciones_guardadas`, `/guardados` — no hacía falta renombrar nada
técnico solo por el cambio de etiqueta), entre "Buscar en la comunidad" y
"Mis publicaciones".

A diferencia de los likes (públicos, cualquier miembro puede ver quién le
dio like a qué), **lo guardado es privado** — la tabla `publicaciones_guardadas`
solo deja leer la propia fila, no `using (true)` como `publicacion_likes`.

**Bug encontrado y arreglado**: el botón de guardar (🔖) no se veía cambiar
al tocarlo. Causa: 🔖 es un **emoji a todo color**, y los emoji a color
ignoran la propiedad `color` de CSS en todos los navegadores (a diferencia
del ♡/♥ del like, que son símbolos de texto planos, no emoji, y sí
responden a `color`). Un primer intento marcó el estado con el **fondo**
del botón en vez del color del emoji, pero seguía sin notarse lo
suficiente ("parece lo mismo", feedback del dueño). Se reemplazó el emoji
por un **ícono propio en SVG** (`BookmarkIcon`, sin librerías, `fill`/
`stroke` en `currentColor`) que sí responde a `color` y además cambia de
forma (contorno vacío → relleno sólido), mismo patrón que el ♡/♥ del like
pero para un ícono sin equivalente de texto plano en Unicode. Si se agrega
otro botón con emoji a color que necesite dos estados visuales, conviene
este patrón de ícono SVG propio en vez de depender de un emoji.

## Mini perfil público

Clickeando el nombre de alguien en cualquier card de una publicación, se
abre `/perfil/:userId` con sus datos públicos (nombre, inicial del
apellido, ciudad, provincia, descripción — nunca dni/cuit/email de cuenta ni la dirección exacta,
mismo criterio que el buscador) y todas sus publicaciones juntas.

Entrar a tu propio mini perfil no tiene mucho sentido (ya tenés "Mis
publicaciones" y "Mi perfil" para eso) — se redirige directo a "Mi
perfil" si `userId` coincide con la propia sesión.

Desde la "Comunidad abierta" también se ve sin cuenta (vista
`perfil_publico_publica`), solo para quien tiene al menos una publicación
activa. Con cuenta rige lo mismo desde el 27/12/2026 (ver "A otra persona
solo se llega por una publicación"). **Para miembros, la vista
`perfil_publico` es de solo lectura** (ver "Arreglos de seguridad del mismo
cambio": antes se podía modificar por la API).

Dar o sacar un me gusta desde el perfil **cambia el número al instante**,
igual que en "Buscar" (29/12/2026: antes el corazón se pintaba pero el
número no subía hasta recargar la página, porque `useLikes` solo
actualizaba la lista de la comunidad y no la del perfil, clave
`["publicacionesDe", userId]`). Prueba en `e2e/megusta-no-mueve.spec.ts`.

## Reseñas y calificaciones: eliminadas de raíz

**Decisión de raíz de Bruno (dueño del proyecto)**: la plataforma **no
tiene reseñas ni calificaciones de ningún tipo**, y no debe quedar ningún
rastro de ese concepto (ni código muerto, ni tabla, ni pantalla, ni
mención en la interfaz). Se eliminaron por completo: la tabla `resenas` y
sus policies, `admin_listar_resenas()`, la columna `resenas_promedio` de
`admin_listar_miembros()`, la tabla "Reseñas" y la columna "Promedio" de
HQ Metales, y los componentes `ReviewSection`/`useResena`/`AdminResenasTable`.

**Ojo si aparece la idea de nuevo**: esta función ya fue y volvió dos
veces (se pidió sacarla, después se pidió mantenerla en versión privada
con 3 criterios, y finalmente se eliminó de raíz). Si se vuelve a pedir,
conviene confirmar bien el alcance antes de construirla, y saber que el
historial de git tiene la implementación completa anterior si hiciera
falta recuperarla.

**Lo que NO cambió**: el orden del feed sigue igual — publicaciones de las
últimas 24hs primero por fecha, y el resto en orden aleatorio ponderado
por cantidad de "me gusta" (ver "Orden del feed"). Las calificaciones
nunca influyeron en ese orden, así que sacarlas no lo afecta.

## Denuncias

**Pedido explícito de Bruno**: un botón para denunciar a la otra persona
de una conversación, dentro del propio modal de conversación
(`ReportSection`, dentro de `ConversationModal`):
- Solo se puede denunciar tras un intercambio real de mensajes sobre esa
  publicación puntual (`insert_denuncia_tras_intercambio`).
- Una denuncia por persona y por publicación
  (`unique(denunciante_id, publicacion_id)`).
- **Nadie puede leer denuncias por API directa, ni siquiera la propia
  persona que la hizo** (`select_denuncias` usa `using (false)`, mismo
  criterio que `contactos`/`super_admins`) — el frontend recuerda "ya
  denuncié" solo del lado del cliente para esa sesión (`useDenuncia`), no
  hay forma de confirmarlo contra el servidor después. Si alguien intenta
  denunciar dos veces a la misma persona por la misma publicación, el
  `unique` de la base lo rechaza igual (con un error menos prolijo, pero
  rechaza).
- El motivo es de una lista cerrada, no texto libre (`MOTIVOS_DENUNCIA` en
  `web/src/constants/denuncias.ts`: estafa, producto no coincide, lenguaje
  inapropiado, acoso, spam, otro) — tiene que coincidir con el check
  constraint de `public.denuncias` y con las etiquetas de la Edge
  Function `notificar-denuncia`, los 3 lugares se actualizan juntos si se
  agrega un motivo.
- HQ Metales ve todas las denuncias en su propia tabla
  (`admin_listar_denuncias()`, security definer gateada por
  `es_super_admin()`).
- **Avisa por mail a TODOS los súper admins** apenas se manda una
  denuncia — Edge Function `notificar-denuncia` (mismo patrón que
  `notificar-mensaje`: Database Webhook de `insert` sobre `denuncias`,
  usa el mismo secret `RESEND_API_KEY` ya cargado). Ni la persona
  denunciada ni el denunciante reciben ningún aviso, solo los admins.
  El asunto del mail lleva a propósito el emoji 🚨 y "DENUNCIA" en
  mayúsculas (pedido explícito del dueño) para que se note entre el
  resto de la bandeja de entrada y no se confunda con un aviso de
  mensaje común.
- **El trigger se armó a mano en el SQL Editor**, no desde el editor visual
  de "Database → Triggers" en Supabase (esa pantalla no deja completar la
  URL/headers del pedido HTTP para el tipo `http_request`). Se copió la
  definición exacta del trigger de `notificar-mensaje` (con
  `pg_get_triggerdef`) y se adaptó el nombre/tabla/URL — si hay que crear
  otro trigger de este tipo en el futuro, conviene repetir ese mismo
  método (copiar un `CREATE TRIGGER` que ya funciona) en vez de pelear con
  el formulario visual.
- **DNI junto al nombre en las tablas de HQ Metales**: pedido explícito del
  dueño, para tener un identificador único al lado de cada nombre (evita
  confusión si dos personas comparten nombre parecido) — se agregó
  directamente en el texto de la celda ("Nombre Apellido (DNI)"), no como
  columna aparte, en Publicaciones y Denuncias. También se suma al buscador
  de texto libre de esas tablas.
- **Bug real encontrado y arreglado — el mail no llegaba a ningún admin
  cuando había más de uno**: la primera versión de `notificar-denuncia`
  mandaba un solo pedido a Resend con los mails de todos los súper admins
  juntos en `to: [...]`. En modo sandbox (sin dominio propio verificado en
  Resend), Resend rechaza el pedido **completo** con error 500 si aunque
  sea uno de los destinatarios no es la casilla verificada de la cuenta —
  con 3 admins y solo 1 casilla válida para pruebas, el resultado era que
  el mail no le llegaba a nadie, ni siquiera al admin que sí era válido.
  Se arregló mandando un pedido a Resend **por cada admin por separado**
  (`Promise.all` de envíos individuales) en vez de uno solo con todos
  juntos, así uno que falla no bloquea a los demás. Mismo cuidado aplica
  si en el futuro se toca `notificar-mensaje` para mandarle a más de un
  destinatario a la vez.

### Avisos por mail blindados (28/12/2026)

**Problema que encontró una revisión independiente** (de antes de la
comunidad abierta, no lo trajo ese cambio): las 3 Edge Functions de aviso
(`notificar-denuncia`, `notificar-mensaje`, `notificar-consulta`) se pueden
llamar desde afuera. "Verify JWT" no alcanza para frenarlo: la clave pública
del sitio es un JWT válido. Y las dos primeras armaban el mail con lo que
llegaba en el pedido:
- `notificar-denuncia` metía el comentario **sin escapar** en el HTML:
  cualquiera podía mandarles a los súper admins (el mail personal de Bruno)
  un "🚨 DENUNCIA" falso desde nuestra casilla de notificaciones, con texto y
  links a elección. Riesgo de phishing contra Bruno (regla de oro: nada que
  ponga en riesgo su Instagram).
- `notificar-mensaje` tomaba el destinatario y la fecha del pedido: se podía
  llenar de avisos la casilla de cualquier miembro y gastar el cupo de
  Resend (que comparten todos los avisos y las invitaciones).
- `notificar-consulta` ya releía la consulta de la base, pero una reciente
  (menos de 15 minutos) se podía repetir a mano todas las veces que uno
  quisiera.

**Cómo quedó (v2 de las 3 funciones + `supabase/blindar-avisos.sql`):**
- Del pedido se usa **solo el id** (y tiene que tener forma de uuid). La fila
  se vuelve a leer de la base; si no existe, es de hace más de 15 minutos o
  ya tiene `avisado_at`, no se manda nada.
- Antes de mandar, la función **marca la fila** en `avisado_at` con un
  `update ... where avisado_at is null`: si llegan dos pedidos con el mismo
  id, uno solo sigue. Queda marcada aunque después no se mande el mail (por
  la ventana de agrupado, porque la persona apagó los avisos, etc.):
  `avisado_at` quiere decir "ya se resolvió", no "se mandó un mail".
- Los miembros no pueden tocar `avisado_at`: en `mensajes` y
  `consultas_admin` solo pueden modificar `leido_at` (permiso por columna) y
  en `denuncias` no hay política de update. Al crear la fila arranca siempre
  vacía (`trigger_limpiar_avisado_at`), para que nadie apague el aviso de su
  propio mensaje mandándola ya cargada.
- En el mail de denuncia **todo lo que escribió alguien de la comunidad va
  escapado** (nombres, título, comentario): el único link del mail es el del
  sitio.
- Si no se corrió el SQL (falta la columna), las funciones v2 **no mandan
  nada** y responden error 500 (queda en los logs de la función).
- **Para comprobar qué versión quedó desplegada sin mandar ningún mail**:
  mandarle a la función un pedido `{"type":"PING"}`. La v2 responde por
  ejemplo `notificar-denuncia v2 (blindada) · columna avisado_at: ok` (o
  `FALTA` si no se corrió el SQL); las versiones viejas responden
  `ignorado` y tampoco mandan nada.
- Orden para desplegar: primero el SQL (las funciones viejas siguen andando
  igual con la columna nueva), después las 3 funciones (Dashboard > Edge
  Functions > cada una > Code > reemplazar todo > Deploy), después el PING.
- Pruebas (fuera del repo, en el banco de la sesión): SQL sobre la base como
  producción 25/25; funciones con Supabase y Resend simulados: consultas
  45/45, denuncias + mensajes 47/47.

## Contactá a un administrador (diciembre 2026)

**Pedido de Alan, para salir junto con la comunidad abierta**: que cualquier
miembro registrado pueda escribirle al equipo "igual que un mensaje de la
comunidad", pero pudiendo sumar fotos de su problema, y que el ida y vuelta
quede registrado en la plataforma. En sus palabras: que llegue a los mensajes
de HQ "DE 'PEPITO' hacia 'Administrador'", con 2 fotos como máximo y de tamaño
reducido, que se responda desde la tabla de mensajes (la respuesta también
puede llevar fotos) y que avise por mail a los súper admins, igual que una
denuncia.

- **Dónde está**: un botón chico "Contactá a un administrador" arriba a la
  derecha de "Mensajes", aparte de la lista de conversaciones (pedido de
  Alan, 28/12/2026; antes era un renglón fijo arriba de la lista). Lleva el
  globito rojo con las respuestas de HQ sin leer. Abre la ventana de la
  charla (`ConsultaAdminModal`).
- **Solo miembros con perfil**: sin perfil completo, la ventana dice
  "primero completá tu perfil". La base también lo exige
  (`insert_consulta_propia`: perfil propio y no suspendido). **No** pide los
  Términos vigentes, a propósito: alguien con un problema con los Términos
  tiene que poder escribir.
- **Tabla aparte, no `mensajes`**: `public.consultas_admin`. Una charla por
  persona (todas sus filas con el mismo `usuario_id`); `de_admin` dice quién
  escribió. No se usó `mensajes` porque ahí todo cuelga de una publicación y
  de dos personas, y "el administrador" no es una persona (son todos los
  súper admins).
- **Fotos**: hasta 2 por mensaje (`MAX_FOTOS_CONSULTA` en el cliente y el
  trigger `controlar_consulta_admin` en la base), comprimidas igual que las
  de una publicación (`comprimirImagen`, 5MB como mucho). Van a un bucket
  **privado**, `consultas-fotos` (no al público de publicaciones): se ven con
  links firmados que vencen a la hora (`useUrlsFirmadas`). Siempre en la
  carpeta de la persona (`{usuario_id}/...`), también las que manda HQ al
  responder, para que ella las pueda ver. En Storage, cada persona sube, ve
  y borra solo su carpeta (los súper admins, todas), y solo se pueden borrar
  fotos que no quedaron en ningún mensaje (`foto_consulta_en_uso`): sirve
  para limpiar lo subido en un envío que falló, sin poder borrar lo ya
  mandado.
- **Topes de la base** (`controlar_consulta_admin`): texto obligatorio, hasta
  5000 caracteres, hasta 2 fotos de la carpeta de esa persona y 4 consultas
  en 24 horas por persona (las respuestas de HQ no cuentan). La fecha y
  "leído" los pone la base. Mismo filtro de lenguaje que los mensajes
  (`contiene_insulto`).
- **HQ Metales**: las consultas aparecen mezcladas en "Mensajes de la
  comunidad" (`admin_listar_consultas()`), De "Pepito Pérez" → Para
  "Administrador" (y al revés en las respuestas), con la etiqueta azul
  "Consulta al administrador" en la columna Publicación, la roja "Sin
  responder" en el último mensaje de una charla que espera respuesta,
  "· N fotos" en el mensaje y "N consultas sin responder" al lado del
  título. Tocar la etiqueta abre la charla con la caja para responder
  (`AdminConsultaModal`). Se responde con `admin_responder_consulta`, la
  única forma de escribir como administrador. Entran en el buscador y en
  "Exportar a Excel"; la tarjeta "Mensajes totales" sigue contando solo los
  mensajes entre miembros.
- **Avisos por mail** (Edge Function `notificar-consulta`, webhook de
  `insert` sobre `consultas_admin`, mismo secret `RESEND_API_KEY`):
  - Mensaje de un miembro → a **info@metalesjulio.com.ar** (fija en la
    función) y a las casillas del secret `AVISO_CONSULTAS_COPIA` de Edge
    Functions (separadas por coma; van en un secret porque el código es
    público), un pedido a Resend por cada una; si una casilla se repite, va un
    solo mail. **No** se les avisa a los súper admins por su cuenta (decisión
    de Alan, 28/12/2026: las consultas van a info@ y no al mail personal de
    Bruno; las denuncias siguen yendo a los súper admins), con
    asunto "📩 CONSULTA en Comunidad Metales Julio — Nombre", el texto
    (hasta 1000 caracteres) y cuántas fotos mandó. Si la persona manda
    varios seguidos, avisa solo el primero, hasta que HQ responda o pasen
    24 horas.
  - Respuesta de HQ → a la persona, sin el texto (solo "Respondieron tu
    consulta" y el link), salvo que haya apagado los avisos en Mi perfil.
    Varias respuestas en 15 minutos mandan un solo mail.
  - La función va con **"Verify JWT" apagado**, igual que `notificar-denuncia`
    (así el aviso que se copia de las denuncias funciona igual). Como
    cualquiera que sepa su dirección le puede mandar un pedido, no usa nada
    del pedido salvo el id: vuelve a leer la consulta de la base y solo avisa
    si existe y se guardó hace menos de 15 minutos (así no se pueden mandar
    mails inventados ni repetir uno viejo). Desde la v2 (28/12/2026) además
    la marca en `avisado_at` antes de mandar, así tampoco se puede repetir una
    reciente: ver "Avisos por mail blindados" en la sección de Denuncias.
  - Para que a alguien más del equipo le lleguen, sumar su casilla al secret
    `AVISO_CONSULTAS_COPIA` (no hace falta volver a pegar la función). Para
    cambiar la casilla fija, editar `CASILLA_HQ` en la función y volver a
    pegarla en el Dashboard.
- **Globito de "Mensajes"**: suma las respuestas de HQ sin leer. Al abrir la
  charla quedan leídas (la persona solo puede tocar `leido_at` de las
  respuestas de HQ, nada más).
- **Si el sitio sale antes que el SQL** (los minutos entre publicar y correr
  `contacto-administrador.sql`): el botón se ve, pero mandar da error, y
  HQ no ve consultas. Nada más se rompe.

Archivos: `supabase/contacto-administrador.sql` (la migración; el mismo SQL
está copiado en `supabase-schema.sql`; en los dos, el webhook se arma
copiando el de denuncias, para no dejar la URL ni la clave en el repo),
`supabase/functions/notificar-consulta/index.ts`, `web/src/utils/consultas.ts`,
`web/src/components/consultas/`, `web/src/components/admin/AdminConsultaModal.tsx`,
`web/src/hooks/useConsultaAdmin.ts`. Tests: `web/tests/unit/consultas.test.ts`,
`web/tests/component/ContactoAdministrador.test.tsx`,
`web/e2e/contacto-administrador.spec.ts`.

## Code splitting por ruta

Cada página detrás del login se descarga en su propio archivo, bajo
demanda (`React.lazy` + `Suspense` en `App.tsx`), en vez de ir todo junto
en el bundle inicial. El caso más importante: alguien que no es súper
admin **nunca descarga el código de HQ Metales ni de Seguridad** — antes
se mandaba igual a cualquiera que entrara al sitio, aunque nunca fuera a
visitar esas pantallas.

`PublicLandingPage` (la vista sin login) se mantiene fuera de este
esquema, cargada de entrada — es lo primero que ve cualquiera, no tendría
sentido agregarle una espera de red extra a la primera pantalla que ve un
visitante nuevo.

## Compresión de fotos

Las fotos de publicaciones se redimensionan (máximo 1600px de lado más
largo) y se recomprimen a JPEG calidad 82% **en el navegador, antes de
subirlas** — `src/utils/imageCompression.ts`, con Canvas nativo, sin
ninguna librería externa (salvo la conversión de HEIC, ver "Fotos HEIC").
Se comprime al elegir la foto (no recién al enviar el formulario), para
que la vista previa ya refleje lo que realmente se va a subir. Mientras
se procesa, "Publicar" queda deshabilitado (si no, la publicación saldría
sin las fotos).

**Desde la comunidad abierta se sube siempre la versión recomprimida**,
aunque pese más que la original (antes, en ese caso, se subía la
original): volver a codificarla borra los datos ocultos de la cámara
(EXIF), que pueden traer la ubicación GPS de donde se sacó la foto, y
ahora las fotos las ve cualquiera. Las partes transparentes de una PNG
quedan blancas (JPEG no tiene transparencia). Solo si el navegador no
soporta `createImageBitmap` o no puede volver a codificarla se sube la
original — nunca bloquea la publicación por esto —, y si es una JPEG, sin
sus segmentos EXIF/XMP (`quitarApp1Jpeg`): de esos datos se conserva solo
la orientación (un EXIF mínimo con ese único dato), para que una foto
sacada con el celular vertical no se vea acostada. PNG y WebP en ese caso
raro van tal cual. Los GIF se excluyen a propósito (pasarlos por
canvas les rompe la animación). La única excepción son las HEIC, que
nunca se suben tal cual (ver abajo).

## Fotos HEIC (iPhone)

**Bug encontrado y arreglado**: algunas fotos de publicaciones no se
veían (ícono de imagen rota) en Chrome, Edge y Firefox. Eran fotos en
formato **HEIC/HEIF**, el formato por defecto de la cámara del iPhone,
que solo Safari sabe mostrar. Pasaba porque `createImageBitmap` no puede
abrir una HEIC en Chrome, y la compresión en ese caso subía la original
tal cual — 3 de las 134 fotos del bucket quedaron así (octubre 2026).

- `comprimirImagen()` detecta las HEIC (por `type` **o** por extensión
  `.heic`/`.heif`, porque en Windows el navegador muchas veces deja el
  `type` vacío) y las **convierte a JPEG antes de comprimirlas**, con la
  librería `heic-to` (versión fija, build `heic-to/csp`). Se carga con
  `import()` dinámico solo cuando alguien elige una HEIC (pesa ~3MB,
  ~800KB comprimida), así que nadie más la descarga.
- **Una HEIC nunca se sube tal cual**: si la conversión falla (o tarda
  más de 30 segundos), se lanza `FotoNoSoportadaError` y la persona ve un
  aviso en vez de terminar con una foto rota para el resto de la
  comunidad. El tope de tiempo es necesario: si el worker interno de
  `heic-to` falla una vez, la librería lo sigue reusando y las
  conversiones siguientes no terminan nunca.
- Necesita `worker-src 'self' blob:` en la CSP de `vercel.json` — ver
  "Cabeceras de seguridad HTTP". En `npm run dev` funciona igual sin eso
  (ahí no hay CSP), así que un cambio a la CSP puede romper esto sin que
  se note localmente.
- Para las fotos que ya estaban rotas (o cualquier foto que el navegador
  no pueda mostrar), `FotoPublicacion` (`src/components/ui/FotoPublicacion.tsx`)
  muestra "Foto no disponible" en vez del ícono de imagen rota. Las 3
  HEIC viejas solo se arreglan si su dueño las vuelve a subir.

**De paso, velocidad de carga**: las fotos de las cards se cargan recién
cuando están por aparecer en pantalla (`loading="lazy"`; la del lightbox
no) y se suben con `cacheControl` de un año (`FOTO_CACHE_CONTROL`) — cada
foto tiene un nombre único y nunca se pisa, así que no hace falta que el
navegador la vuelva a pedir cada hora (el default de Supabase). Solo
aplica a las fotos subidas desde este cambio. En Chrome de escritorio el
`lazy` casi no ahorra en "Buscar" (las 10 primeras cards entran todas en
el margen de precarga); la mejora grande pendiente serían miniaturas
chicas generadas al subir (no implementado).

## Input de archivo con texto en inglés ("Choose Files")

**Bug encontrado y arreglado**: el input nativo `<input type="file">` en
"Nueva publicación" mostraba "Choose Files" / "No file chosen" en inglés
— ese texto lo pone el navegador según su propio idioma, no el `lang` de
la página ni nada del HTML/CSS del sitio, así que no había forma de
traducirlo directamente. Se ocultó el input nativo (`.visually-hidden` en
`global.css`, no `display:none` para que siga siendo un input real y
accesible) y se reemplazó por un botón propio ("Elegir fotos") con un
`<label htmlFor="pubFoto">` — clickear ese label abre el selector de
archivos igual que el input nativo, sin necesitar JS para eso — más un
texto de estado propio ("Ninguna foto elegida" / "N fotos elegidas") que
si está bajo control del sitio. El input de "Mis publicaciones" (agregar
foto a una publicación ya creada) no tenía este problema porque ya estaba
oculto con `hidden` y disparado por un botón "+" propio.

## Apellido: solo la inicial en las vistas públicas

**Decisión explícita del dueño, de privacidad**: en cualquier lugar donde
un miembro ve el nombre de OTRA persona (cards de "Buscar en la
comunidad"/"Favoritos", mini perfil público, lista de "Mensajes", el
modal de conversación), el apellido se muestra recortado a
la inicial — "Sofia Rosemberg" se ve como "Sofia R." — vía
`formatNombrePublico()` en `src/utils/format.ts`.

**Esto NO aplica** en dos lugares, a propósito:
- **"Mi perfil"**: ahí cada quien ve y edita su propio apellido completo,
  es su dato, no el de un tercero.
- **HQ Metales** (tabla de miembros, export a Excel, buscador de súper
  admins): el panel de administración sigue viendo el apellido completo
  de todos — necesita la identidad real para moderar, no tiene sentido
  recortarla ahí.

Para visitantes sin cuenta el recorte es además **en la base**: las vistas
`comunidad_publicaciones_publica` y `perfil_publico_publica` ya mandan
solo la primera letra del apellido (ver "Comunidad abierta").

Si se agrega una pantalla nueva que muestre el nombre de otra persona,
hay que usar `formatNombrePublico(nombre, apellido)` en vez de concatenar
`capitalizarNombre` a mano, para no reintroducir el apellido completo por
descuido.

## Infra: scroll horizontal en el celular + menú hamburguesa faltante

**Bug encontrado y arreglado**: en el celular, la página pública se podía
scrollear para los costados (no solo para arriba/abajo) — el header
(logo + Ingresar/Registro) no entraba en una sola fila en pantallas
angostas y no tenía forma de acomodarse, así que desbordaba y arrastraba
a toda la página con él.

De paso se notó que el botón de menú hamburguesa (☰) tenía el CSS listo
(`.menu-toggle`, ya pensado para aparecer en celular y desplegar
"Cómo funciona"/"Tienda oficial") pero **nunca se había agregado el botón
en sí** al portar el sitio a React — o sea, esos links eran inalcanzables
en el celular. Se agregó el botón (`PublicLandingPage.tsx`) reproduciendo
el mismo comportamiento simple de la versión vanilla (togglear la clase
`open` en el menú, sin cerrarlo automáticamente al clickear un link).

Arreglado el header para que se achique en dos escalones (`@media
max-width:700px` y `max-width:380px` en `global.css`) en vez de
desbordar, más una red de seguridad general (`html{overflow-x:hidden}`)
para que ningún elemento futuro que se pase de ancho por error rompa la
página entera en el celular. **Verificado con Playwright a 320px y 375px
de ancho** (comparando `scrollWidth` contra `clientWidth`, más una
captura de pantalla) antes de darlo por resuelto — no alcanzaba con mirar
el CSS y suponer que iba a entrar.

## Infra: barra superior de la app logueada desbordaba en celulares angostos

**Bug encontrado y arreglado**, distinto del de arriba (ese era de la
página pública sin login; este es de `.app-topbar-row`, la barra negra de
arriba una vez logueado — logo, campana de "Activar avisos", saludo "Hola,
Nombre" y botón "Salir"). El grupo de la derecha no tenía ningún manejo
responsive: en pantallas de 320 a 414px de ancho se corría fuera de la
pantalla, en algunos casos dejando el botón "Salir" literalmente invisible
e imposible de tocar (protegido de que se vea como scroll lateral gracias
al `html{overflow-x:hidden}` ya existente, pero el contenido igual quedaba
cortado). Confirmado con Playwright usando el CSS real, en Chromium y
WebKit (proxies de Chrome/Android y Safari/iOS) — el problema era idéntico
en los dos motores, o sea CSS, no algo específico de un navegador.

Arreglado con el mismo patrón que la página pública: `.app-topbar-row`
ahora tiene `flex-wrap:wrap` (si no entra todo en una línea, el grupo de
la derecha pasa a una segunda línea dentro de la barra negra, en vez de
salirse de la pantalla) más un escalón `@media max-width:480px` que achica
el logo, el saludo y los botones, y `@media max-width:360px` que oculta el
texto "Activar avisos" dejando solo el ícono 🔔 (con `aria-label` para que
siga siendo accesible). El texto del botón se envolvió en un
`<span className="btn-label-mobile-hide">` en `AppShell.tsx` para poder
ocultarlo por CSS sin tocar el ícono. **Verificado con Playwright en los
dos motores, en 320/360/375/390/412/414px, con y sin el botón de la
campana presente** (desaparece solo una vez que el usuario ya
aceptó/rechazó el permiso de notificaciones) — cero overflow y el botón
"Salir" siempre dentro de la pantalla visible en todos los casos.

El sidebar (los ítems de navegación con emoji) no tenía este problema — su
scroll horizontal en celular es intencional (`.app-sidebar{overflow-x:auto}`),
no un bug.

## "Buscar en la comunidad": sin título repetido, panel más compacto en celular

Se sacó el título "Buscar en la comunidad" + bajada ("Encontrá el trabajo o
la artesanía que necesitás.") de arriba del buscador — ya está el mismo
texto en el botón activo del sidebar, quedaba redundante. El panel de
búsqueda (input + rubro + botón) además se achica un poco en celular
(`.search-panel-compact`, `@media max-width:820px` en `global.css`):
menos padding, labels e inputs más chicos, botón más bajo — en desktop
queda exactamente igual que antes.

## HQ Metales: títulos sobre cada tabla

Se agregaron los títulos "Mensajes de la comunidad" y "Publicaciones de la
comunidad" arriba de sus respectivos buscadores en `AdminPage.tsx` — antes
cada tabla arrancaba directo con el buscador, sin ninguna indicación de
qué tabla era (a diferencia de los 4 gráficos de barra, que sí tienen
título). La tabla de miembros no necesitó título propio porque ya está
justo debajo del encabezado "HQ Metales" de toda la sección.

## HQ Metales: ver el texto completo de una celda cortada

Las tablas de HQ Metales (Denuncias, Mensajes de la comunidad,
Publicaciones) cortan con "..." las columnas de texto largo (comentario,
mensaje, descripción) para que la tabla no se desborde — ya tenían el
atributo `title` como respaldo (tooltip nativo al pasar el mouse), pero eso
no es notorio para quien no sabe que existe y no funciona tocando en
celular. Pedido explícito del dueño: que se pueda ver el texto completo.

Se agregó `VerTextoModal` (`src/components/admin/VerTextoModal.tsx`), un
modal genérico reutilizado en las 3 tablas — cada una guarda su propio
estado local de "qué celda se está viendo" y le pasa el texto completo al
modal al clickear la celda (clase `.admin-table-cell-expandible`, que
agrega `cursor:pointer` y un resaltado al pasar el mouse para que se note
que es clickeable). El `title` nativo se mantiene igual, como respaldo.

## Infra: el proyecto de Vercel se movió de cuenta

**Pedido explícito del dueño**: separar el consumo de tráfico de esta
comunidad del de sus otros proyectos personales en Vercel (todos vivían
bajo la misma cuenta `alanzeta@gmail.com`, compartiendo el mismo cupo del
plan gratuito). Como Vercel no deja transferir un proyecto directo entre
dos cuentas personales sin pagar un plan Pro (solo transfiere a un "Team",
que ahora requiere plan pago), se armó el proyecto **desde cero en una
cuenta nueva** (`a32386103@gmail.com`, plan Hobby gratis) en vez de
transferirlo:

1. Se creó un proyecto nuevo en la cuenta nueva, importando el mismo
   repositorio de GitHub (`alanzetaa/MetalesJulio`, rama `master`), con
   **Root Directory `web`** y las mismas variables de entorno
   (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
2. Se probó a fondo con una URL provisoria (`metales-julio.vercel.app`)
   antes de tocar nada del dominio real.
3. Recién verificado que andaba bien, se hizo el cambio de nombres: el
   proyecto viejo (cuenta `alanzeta@gmail.com`) se renombró a
   `metalesjulio-legado` (liberando el nombre `metalesjulio`), y en el
   mismo momento el proyecto nuevo se renombró de `metales-julio` a
   `metalesjulio` para reclamarlo — como el nombre del proyecto en Vercel
   determina la dirección `algo.vercel.app`, la URL pública final quedó
   **exactamente igual que antes** (`metalesjulio.vercel.app`).

Gracias a que la URL no cambió, **no hizo falta tocar nada de Supabase ni
de Google Cloud Console** (Site URL, Redirect URLs, OAuth) — todo eso
sigue apuntando a la misma dirección de siempre y sigue funcionando sin
cambios. El único costo real fue un corte breve del sitio durante el
cambio de nombres (segundos/minutos), hecho a propósito fuera de un
momento de uso activo de la comunidad.

**Pendiente de limpieza (no urgente)**: el proyecto viejo
(`metalesjulio-legado`, en `alanzeta@gmail.com`) sigue conectado al mismo
repositorio de GitHub, así que va a seguir haciendo su propio deploy en
cada `git push` a `master` aunque ya no lo use nadie — no rompe nada, solo
gasta minutos de build de esa cuenta de más. Se puede desconectar el Git
de ese proyecto (Settings → Git → Disconnect) o borrarlo directamente una
vez que se tenga confianza total en que la migración quedó estable.

## Cabeceras de seguridad HTTP (Content-Security-Policy, etc.)

**Motivo**: un escaneo de vulnerabilidades externo (PentestTools, contra
`metalesjulio.vercel.app`) dio riesgo general "Low" (0 críticos/altos/
medios) — nada explotable, solo faltaban 3 cabeceras HTTP de "defensa en
profundidad" recomendadas por OWASP. Se agregaron en `web/vercel.json`
(sección `headers`, aplicada a todas las rutas vía Vercel, no es código de
la app):

- `X-Content-Type-Options: nosniff` y `Referrer-Policy:
  strict-origin-when-cross-origin` — sin riesgo, no restringen nada del
  sitio, solo agregan protección.
- `Content-Security-Policy` — esta sí hay que armarla a medida, mirando qué
  recursos externos usa el sitio de verdad, para no bloquear algo real por
  accidente:
  - `style-src` necesita `'unsafe-inline'` porque el código usa mucho
    `style={{...}}` de React en JSX (22 archivos) — sin este permiso, todo
    ese estilado en línea dejaría de aplicarse (layout roto, sin ningún
    error visible más que en la consola).
  - `style-src`/`font-src` permiten `fonts.googleapis.com`/
    `fonts.gstatic.com` (la fuente Montserrat, cargada en `index.html`).
  - `img-src` permite `data:`, `blob:` (las vistas previas de fotos antes
    de subirlas usan `URL.createObjectURL`, que genera URLs `blob:`) y el
    dominio del proyecto de Supabase (fotos ya subidas, servidas desde
    Storage).
  - `connect-src` permite el dominio de Supabase (API + posible websocket)
    y `nominatim.openstreetmap.org` (autocompletar de ubicación).
  - `script-src` se dejó en `'self'` a secas (sin `unsafe-inline` ni
    `unsafe-eval`) porque el código no usa `dangerouslySetInnerHTML`, ni
    `eval`, ni scripts inline en ningún lado — confirmado con una búsqueda
    en todo `src/` antes de armar la política.
  - `worker-src 'self' blob:` — lo necesita la conversión de fotos HEIC
    (`heic-to` corre en un Web Worker creado desde una URL `blob:`). Sin
    esto, el navegador cae en `script-src 'self'` y bloquea el worker:
    **todas** las fotos de iPhone quedarían rechazadas en producción. Ver
    "Fotos HEIC". No hace falta `'wasm-unsafe-eval'` (el build `csp` de
    `heic-to` no usa WebAssembly real) — probado en Chromium y WebKit.

**Importante para el futuro**: si se agrega algún recurso externo nuevo
(otra fuente, otro servicio de mapas, otro backend), hay que sumarlo a la
lista correspondiente de `Content-Security-Policy` en `vercel.json`, o el
navegador lo va a bloquear en silencio (sin romper la build, solo se ve en
la consola del navegador como "Refused to ... because it violates the
following Content Security Policy directive"). Como esto solo se aplica
en el sitio real servido por Vercel (no en `npm run dev` ni en los tests
locales), cualquier cambio a esta política se verificó pegándole
directamente a la URL de producción después del deploy, no alcanza con
correr los tests.

## Infra: dominio propio (comunidadmetalesjulio.com.ar) vía Cloudflare

El dominio `comunidadmetalesjulio.com.ar` se compró en **NIC.ar**, pero
NIC.ar no tiene un editor de DNS completo (no deja cargar los registros TXT
que pide Resend para verificar un dominio, por ejemplo) — por eso se
delegó la administración de DNS a **Cloudflare** (plan Free, alcanza y
sobra: DNS, SSL y CDN gratis; no hace falta Pro para esto). El proceso,
para repetirlo si hace falta con otro dominio:

1. Crear cuenta en Cloudflare, "Add a Site" con el dominio raíz (sin
   `www`), plan Free.
2. Cloudflare da 2 nameservers propios (ej. `fonzie.ns.cloudflare.com`,
   `priscilla.ns.cloudflare.com`).
3. En NIC.ar → "Mis dominios" → **"Delegar"** (no "Editar DNS", ese botón no
   existe ahí) → "Agregar una nueva delegación" por cada nameserver, sin
   completar IPv4/IPv6 (esos campos solo son necesarios si el nameserver
   fuera un subdominio del propio dominio que se está delegando) →
   "Ejecutar cambios". La propagación puede tardar de minutos a 24hs; en la
   práctica salió en menos de una hora.
4. Una vez que Cloudflare muestra "Your domain is now protected by
   Cloudflare", ya se pueden cargar registros DNS ahí (pestaña **DNS →
   Records → Add record**).

**Conectar el dominio a Vercel**: en el proyecto de Vercel → pestaña
**Domains** (ojo, es una pestaña propia del proyecto, no está dentro de
"Settings" ni dentro de "Networking" — "Networking" en Vercel es para IPs
estáticas pagas y Secure Compute, no tiene nada que ver) → "Add Existing"
→ se cargó `www.comunidadmetalesjulio.com.ar` con la opción **"Redirect
apex domains to www"** tildada, así el dominio sin `www` también entra
(con un 308 redirect a la versión con `www`). Vercel pidió un registro
**CNAME** con `Name: @` y otro con `Name: www`, ambos apuntando al mismo
`....vercel-dns-XXX.com` — los dos se cargaron en Cloudflare con **Proxy
status en "DNS only" (nube gris), no proxiado** (Vercel lo pide así
explícitamente, para poder verificar el dominio y emitir su propio
certificado SSL sin que Cloudflare se meta en el medio). El certificado
HTTPS tardó unos minutos en emitirse después de verificado el DNS — hasta
entonces el dominio respondía por HTTP pero no por HTTPS, comportamiento
normal, no un error.

**Verificar el dominio en Resend** (para poder mandar mail a cualquier
miembro, no solo a la casilla de sandbox — ver sección de Mensajería):
en Resend → Domains → Add Domain → `comunidadmetalesjulio.com.ar`, pidió 3
registros obligatorios + 1 opcional, todos cargados en Cloudflare como
"DNS only" (TXT y MX ni siquiera tienen opción de proxy):
- **DKIM** (TXT, `resend._domainkey`): clave pública larga, hay que
  copiarla completa sin cortes — se verificó letra por letra contra el DNS
  público ya propagado (`dns.resolveTxt` de Node, no hace falta esperar a
  que Resend lo detecte para confirmar que está bien cargado).
- **SPF** (MX + TXT, ambos en el subdominio `send`): `feedback-smtp.<región>.amazonses.com`
  con prioridad 10, y `v=spf1 include:amazonses.com ~all`.
- **DMARC** (TXT, `_dmarc`, opcional pero cargado igual): `v=DMARC1; p=none;`
  — mejora la entregabilidad (menos chance de caer en spam) aunque Resend
  no lo exige para verificar el dominio.

Una vez verificado, se actualizó `FROM_EMAIL` en las dos Edge Functions
(`notificar-mensaje`, `notificar-denuncia`) de
`onboarding@resend.dev` a `notificaciones@comunidadmetalesjulio.com.ar` —
como siempre, esto requiere volver a pegar el código actualizado a mano en
el editor de Supabase Edge Functions, el `git push` no las redespliega
solo.

## Chequeo semanal de salud: rutina de Claude + GitHub Action

Hay **dos mecanismos separados**, cada uno cubre lo que el otro no puede:

- **Rutina de Claude Code** ("Chequeo semanal Metales Julio", corre los
  domingos, mismo horario) — revisa que las pruebas automáticas (CI) hayan
  pasado y si hubo actividad rara en los últimos commits. Su resultado
  **se ve solo en la web de Claude Code** (Rutinas), nunca llega por mail
  — es un malentendido fácil de tener (pasó una vez) pensar que esta
  rutina manda un aviso a la casilla de correo; no lo hace ni lo hizo
  nunca.
- **GitHub Action** (`.github/workflows/chequeo-semanal.yml`, domingos
  20:00 hora Argentina, ver "Horario" más abajo) — chequea que el sitio en vivo
  (`metalesjulio.vercel.app`) responda 200 y le hace un ping a Supabase
  (para que no se pause por inactividad), y **manda un mail de verdad**
  con el resultado vía la API de Resend a `a32386103@gmail.com`.

**Por qué están separados**: se probó primero hacer los 5 chequeos todos
juntos dentro de la rutina de Claude, pero el entorno en la nube donde
corre esa rutina tiene **la salida a internet restringida solo a GitHub**
(por seguridad) — nunca pudo llegar a `metalesjulio.vercel.app` ni a
`supabase.co`, así que esos 2 chequeos puntuales se movieron a un GitHub
Action (que sí tiene salida libre de verdad a cualquier lado) en vez de
insistir con algo estructuralmente imposible en ese entorno.

**Requiere un secret en GitHub**: `RESEND_API_KEY` (Settings del repo →
Secrets and variables → Actions → New repository secret), con la misma
clave que ya usan las Edge Functions de Supabase. Sin ese secret cargado,
el paso de mandar el mail va a fallar (el chequeo del sitio/Supabase igual
corre bien, solo no se puede avisar por mail).

**Se mantiene activo solo**: GitHub apaga los workflows programados después
de 60 días sin commits en el repo (llegó el aviso en octubre de 2026). Como
este workflow es el que hace el ping a Supabase, apagarse podría terminar
en un proyecto pausado. Por eso su primer paso vuelve a "habilitarse" por
la API de GitHub cada semana (`PUT .../workflows/chequeo-semanal.yml/enable`,
con el token que GitHub le da al workflow, sin secrets nuevos). Ese paso
tiene `continue-on-error`, así que si falla no frena el resto del chequeo.

**Horario (cambiado en dic-2026)**: el horario programado de GitHub nunca
cumplió las 20:00 del domingo. Entre septiembre y diciembre de 2026 salió
siempre tarde, de 1 h 47 min a 11 h 33 min (el del 13/12 llegó el lunes
14/12 a las 07:33). Ahora lo dispara **n8n** a las 20:00 en punto: el flujo
"Chequeo semanal (dispara GitHub)" usa `workflow_dispatch` con un token de
GitHub de permisos mínimos (solo este repo, solo Actions). El `schedule`
del yml quedó de **respaldo** (domingo 23:00 hora Argentina, o cuando
GitHub pueda): antes de hacer nada se fija si en las últimas 30 h ya hubo
una corrida exitosa por `workflow_dispatch`, y si la hubo no manda otro
mail. Si n8n se cae o vence el token, el mail igual llega, aunque tarde.

### Avisos de capacidad (cuánto queda de los planes gratuitos)

**Pedido del dueño**, a raíz de preguntar si los planes gratuitos aguantan
2.000 usuarios: que el mail semanal muestre cuánto se está usando de cada
límite, para verlo venir con tiempo.

Los 3 servicios **ya avisan solos** por mail al 80% de sus límites (Supabase
al 80% de cualquiera; Vercel al acercarse al de su plan Hobby; Resend al 80%
y 100% de los 3.000 mails/mes). El problema práctico es que esos avisos
caen en **dos casillas distintas**, porque Supabase quedó en la cuenta
personal (`alanzeta@gmail.com`) y Vercel/Resend en la dedicada
(`a32386103@gmail.com`) — por eso el resumen semanal propio, que junta todo
en un solo lugar y no depende de acordarse de mirar tres paneles.

**Se mide por SQL, no con la Management API de Supabase** (función
`uso_plataforma()` en `supabase-schema.sql`): usar la Management API
hubiera exigido guardar un token de administración de la cuenta entera en
GitHub Secrets, y no se encontró documentado un endpoint de uso estable.
Midiendo con `pg_database_size()` y sumando `storage.objects` se obtiene lo
mismo sin ningún secreto nuevo. La función se otorga a `anon` a propósito:
devuelve **solo números agregados de infraestructura**, ni un dato de
ninguna persona (lo único "expuesto" es cuánto pesa la base, que no dice
nada de nadie), y así el chequeo semanal puede llamarla con la misma clave
publishable que ya es pública.

**Los mails se cuentan contra la API de Resend, no se estiman**: la primera
versión los estimaba contando mensajes de la plataforma, pero esa cuenta
quedó corta apenas se conectó el SMTP de Supabase a Resend — desde
entonces también salen por ahí los mails de "recuperar contraseña", que la
base de datos no registra. La API de Resend no tiene filtro por fecha ni
contador, así que el chequeo pagina `GET /emails` de a 100 y corta al
salir del mes en curso (con un tope de 40 páginas por las dudas). Si esa
consulta falla, el mail lo dice en vez de mostrar un número inventado.

**Resend tiene DOS topes, y el que aprieta primero es el diario**: 3.000
mails al mes, pero también **100 por día**. Con 100 en una sola jornada el
envío se corta hasta el día siguiente, por bajo que sea el promedio
mensual. Por eso el mail no muestra solo el promedio diario (pedido del
dueño) sino sobre todo el **día pico**: es perfectamente posible estar al
3% del tope mensual y al 90% del diario el mismo día, y solo el segundo
número lo delata. La alerta del 80% se dispara con cualquiera de los dos.

**El cupo de Resend NO se reinicia el día 1 del mes**: se comprobó contra
su pantalla de Usage (marcaba 20 cuando el conteo por mes calendario daba
16 — la diferencia eran mails de fin del mes anterior, que su período sí
incluye; la cuenta se creó a fines de julio). Su documentación no aclara
el criterio exacto, así que el chequeo usa una **ventana móvil de 30
días**: nunca reporta de menos, que es el error peligroso acá — mejor un
aviso un poco temprano que una sorpresa cuando se corta el envío. El
número exacto siempre está en `resend.com > Settings > Usage`, y el mail
lo dice.

**Los tres límites que se muestran son distintos entre sí** (fácil de
confundir): 500 MB es el tamaño de la **base de datos** (los textos), 1 GB
es el **almacenamiento de archivos** (las fotos), y son cosas separadas.

**Lo que NO se puede medir así**: el *egress* (los datos servidos hacia los
visitantes — el límite que más rápido se agota cuando hay muchas fotos, 5GB
gratis). Es un dato de la infraestructura de Supabase, solo visible en su
panel de facturación. El mail lo aclara explícitamente en vez de omitirlo.

**El chequeo apunta al dominio propio** (`www.comunidadmetalesjulio.com.ar`),
no a la URL vieja de Vercel: esta última sigue funcionando como alias, así
que chequearla no detectaría un problema de DNS o de certificado en el
dominio real, que es por donde entra la gente.

Si algún límite pasa el 80%, el asunto del mail cambia a **"🚨 LÍMITE CERCA
—"** para que no se pierda entre el resto (mismo criterio que el mail de
denuncias). Y si no se pudo consultar el uso, el mail **no dice "todo en
orden"** — marca alerta igual, porque no saber no es lo mismo que estar
bien.

**Probado antes de subirlo** con los 4 escenarios (uso normal, un límite
por encima del 80%, el sitio caído, y la función SQL todavía sin crear),
extrayendo el script real del workflow y verificando el asunto y el cuerpo
del mail en cada caso.

## Recordatorio de perfil incompleto por mail

**Contexto (29/11/2026)**: Bruno pidió sumar 500 miembros más. Una consulta
en el SQL Editor mostró 372 cuentas en `auth.users` pero solo 266 perfiles:
**106 personas se registraron y nunca completaron el perfil** (28%). Son la
palanca más barata para crecer, porque ya quisieron entrar.

**Qué se armó** ([supabase/recordatorio-perfil.sql](supabase/recordatorio-perfil.sql)):
un recordatorio por mail que sale desde la base, sin servidor ni Edge
Function. `pg_cron` llama cada hora a `enviar_recordatorios_perfil()`, que
decide si toca mandar y, si toca, hace **una sola llamada** al endpoint
batch de Resend con toda la tanda (extensión `http`). El remitente es el
mismo de los avisos de mensajes nuevos (`notificaciones@comunidadmetalesjulio.com.ar`).

**Reglas, pedidas por Alan**:
- Como máximo **4 mails por persona**: el 1ro, el 2do a los 10 días, el 3ro
  a los 15 y el 4to a los 15 más. Las esperas son por persona, así que las
  "vueltas" de 50 + 50 salen solas.
- **Tope global de 50 cada 24 horas**: Resend corta en 100 por día y ese cupo
  lo comparten los avisos de mensajes nuevos (ver "Resend tiene DOS topes").
  Gastarlo entero dejaría sin avisos a los miembros ese día.
- Antes de cada envío se vuelve a chequear quién sigue sin perfil: quien lo
  completó en el medio no recibe más.
- Solo cuentas creadas hasta el 29/11/2026: no queda corriendo para siempre
  con gente nueva. Cuando no queda nadie con recordatorios pendientes, la
  función borra sola el trabajo programado.
- Solo de 9 a 21, hora argentina.
- El mail dice qué número de recordatorio es ("el 2 de 4") y que no van a
  llegar más que esos, porque no hay link para darse de baja. Si muchos lo
  marcan como spam, el que sufre es el dominio entero, y con él los avisos
  de mensajes nuevos de los que vive la plataforma.

**La clave de Resend vive en Vault** (`resend_recordatorios`, una clave
aparte con permiso "Sending access" restringido al dominio), nunca en el
repo, que es público. Las funciones son `security definer` y se les quitó
el permiso de ejecución a `anon`/`authenticated`: nadie puede dispararlas
por API, solo el cron o alguien desde el SQL Editor.

**Registro**: tabla `recordatorios_perfil` (a quién, qué número, cuándo, id
de Resend), sin políticas de lectura, igual que `contactos` y `super_admins`.
Si un reintento repite una tanda que Resend ya había aceptado, la cabecera
`Idempotency-Key` evita que salga dos veces. El paso a paso para instalarlo
y la consulta para ver cuántos completaron el perfil después del mail
quedaron en el Escritorio de Alan ("Recordatorios por mail"). Para frenarlo:
`select cron.unschedule('recordatorio-perfil');`.

## Invitación por mail a clientes de la tienda

**Contexto (30/11/2026)**: Bruno pasó la lista de clientes de la tienda
online (8.157 mails distintos, sacados del export de ventas de Tiendanube)
para invitarlos a la comunidad. Se decidió mandarla **desde la comunidad** y
de a poco, hasta 20 por día, para ir midiendo cómo responde la gente.

**Qué se armó** ([supabase/invitacion-clientes.sql](supabase/invitacion-clientes.sql)
y la página `/baja` del sitio): el mismo esquema que el recordatorio de
perfil (pg_cron + extensión `http` + Resend), pero con **un mail por
llamada** en vez del endpoint batch, para que una dirección rechazada no
frene al resto.

**Reglas**:
- Hasta 20 por día (`tope_diario`). Sumando los recordatorios de perfil de
  las últimas 24 h, nunca más de 60 (`tope_combinado`), para no dejar sin
  cupo diario de Resend a los avisos de mensajes nuevos.
- Solo de 9 a 21, hora argentina. Un solo mail por persona. Primero los que
  más compraron (columna `compras`).
- Se saltea a quien ya tiene cuenta (mismo mail en `auth.users`) y a quien
  se dio de baja.
- Remitente `invitaciones@comunidadmetalesjulio.com.ar`, distinto de
  `notificaciones@` (el de los avisos). Asunto "Te invitamos a la Comunidad
  Metales Julio", sin "Publicidad" por decisión explícita: es una invitación
  a algo gratis, no una venta. Va sin casilla de "Responder a", también
  por decisión explícita. Como el dominio de la comunidad no recibe mails,
  si alguien contesta, la respuesta rebota; para darse de baja está el link.
  Si algún día hace falta una casilla, se carga en
  `invitaciones_config.responder_a`.
- El pie dice por qué le llega a cada uno ("porque compraste en Metales
  Julio"), trae el link de baja y la transcripción del art. 27 inc. 3 de la
  Ley 25.326 y del párrafo 3 del art. 27 del Decreto 1558/01 (Disposición
  4/2009 de la DNPDP).
- **Baja**: cada fila tiene un `token` (uuid al azar) y el link lleva a
  `/baja?t=<token>`. Esa página llama a `registrar_baja_invitacion(t)`, que
  es `security definer` y se puede llamar sin login: solo marca `baja_at` y
  no devuelve datos. La baja se registra apenas se abre la página, sin otro
  click. Cada mail lleva además el encabezado `List-Unsubscribe`.
- **Freno automático**: en cada corrida se consulta en la API de Resend el
  `last_event` de hasta 15 envíos. Cada envío se revisa cada 12 h durante 7
  días, porque las quejas pueden llegar tarde. El freno pone `activo = false`
  y anota el motivo en dos casos:
  - una sola queja por spam;
  - más de 3% de rebotes, a partir de 40 enviados.

  Solo cuenta lo que pasó después del último freno, así que reactivarlo a
  mano no lo vuelve a frenar por lo mismo.

  Gmail no le avisa a nadie quién marca un mail como spam (ni a Resend ni a
  nosotros), así que esas quejas no las ve el freno. Ve las mismas quejas
  que le llegan a Resend.

  **Aviso por mail cuando frena** (agregado el 14/12/2026): el 03/12 el
  freno apagó el envío por 2 rebotes de 50 y nadie se enteró hasta 11 días
  después, porque solo quedaba anotado en la base. Ahora, en el momento en
  que frena, `avisar_freno_invitaciones()` manda un mail desde
  `notificaciones@` con el motivo, cuántas se enviaron y cuántas quedan en
  la cola. Va a las casillas de `invitaciones_config.avisar_a` (separadas
  por coma), que se cargan aparte desde el SQL Editor y nunca en el repo,
  porque es público. Avisa una sola vez por freno (apagado, las corridas
  siguientes no vuelven a frenar). Si el aviso falla, el freno queda puesto
  igual y el motivo del fallo sale en el resultado de la corrida. Para
  probarlo sin frenar nada: `select public.probar_aviso_invitaciones();`.

  **Reactivado el 14/12/2026** con `tope_diario` 50 y `tope_combinado` 80
  (así nunca se pasan los 100 por día de Resend), después de sacar de la
  cola 28 direcciones cuyo dominio no existe o no recibe mail (revisado por
  DNS, solo por dominio; quedaron con estado `error`).
- **Sin freno no se manda**. El freno usa la clave de lectura de Vault
  (`resend_lectura`, con permiso completo, porque la de envío no deja
  leer). No se manda nada en la corrida si:
  - falta esa clave;
  - falla la revisión de los ya enviados;
  - la clave no pasa la prueba de `problema_clave_lectura()`.

  Esa función llama a `GET /domains` de Resend para comprobar tres cosas:
  que acepte la clave, que tenga permiso completo y que vea el dominio de
  la comunidad, o sea, que sea de la misma cuenta que manda. El problema
  queda anotado en `invitaciones_config.ultimo_error`. El mail de prueba
  (`enviar_invitaciones('casilla')`) avisa si la clave de lectura funciona.
- Arranca apagado (`activo = false`) y se enciende a mano.

**Probado antes de subirlo** en un Postgres en memoria (PGlite), con Resend,
Vault y `auth.users` simulados: 62 chequeos (79 desde que se sumó el aviso
por mail del freno, el 14/12/2026). Cubren:
- instalación corrida dos veces y permisos;
- mail de prueba;
- orden por compras, tope diario y tope combinado;
- freno por queja y por rebotes, y reactivación;
- estados de Resend;
- errores 422 y cortes de red;
- bajas;
- clave de lectura mal pegada, de solo envío o de otra cuenta, y revisión
  fallida, que no mandan nada.

**La lista nunca va al repo**, que es público: se importa en
`invitaciones_clientes` desde el Table Editor. Los archivos para instalarlo
(el SQL y la lista) quedaron en el Escritorio de Alan ("Invitacion por
mail").

## Nada de rejas ni portones (público: artesanos)

**Pedido de Alan (27/12/2026)**: "no pongas rejas y portones ni nada que
Bruno no quiera". La comunidad es de artesanos (joyería, platería criolla,
orfebrería, cuchillería): Metales Julio les vende insumos a ellos, no a la
herrería de obra. Antes de abrir la comunidad a cualquiera se sacó:

- El rubro **"Rejas y portones"** de `CATEGORIES` (desplegable del buscador
  y formularios). Una publicación que ya lo tenía lo conserva: el formulario
  de editar lo sigue ofreciendo solo para esa publicación
  (`opcionesDeRubro` en `EditarPublicacionModal`), si no el desplegable no
  podía mostrarlo y al guardar se perdía.
- El texto de ejemplo del buscador: ahora "Ej: mate de alpaca, anillo de
  plata, cuchillo criollo..." (antes "Ej: soldadura, rejas, joyería,
  torno...").
- El de "Nueva publicación": ahora "Ej: Mate de alpaca con virola grabada"
  (antes "Ej: Rejas de hierro a medida").
- "rejas y portones" de la respuesta de Preguntas frecuentes sobre qué
  oficios pueden participar (portada).

- La bajada de la portada: ahora "Joyeros, plateros, orfebres,
  cuchilleros, cinceladores y todos los oficios del metal…" (antes "Joyeros,
  plateros, torneros, herreros, soldadores…"; aprobado por Alan el
  27/12/2026), y lo mismo en la descripción que muestran Google y WhatsApp al
  compartir el link (`web/index.html`).

Quedan, sin tocar: los otros rubros (Herrería artística, Soldadura,
Carpintería metálica, Torno y mecanizado) y la descripción de quiénes
participan en los Términos. La lista de rubros
quedó para que la revise Bruno (no tiene Platería criolla ni Cuchillería:
esos trabajos caen en "Otros oficios"). **Bruno la revisó el 31/12/2026:
ver "Rubros nuevos"** (Herrería artística y Carpintería metálica ya no
están).

## Rubros nuevos (31/12/2026)

**Pedido de Bruno** (por mensaje a Alan): sumar cursos, moto mensajería,
"algo de cuchillos", "algo de mates" / "mates y bombillas" y "arte/piezas
en metal"; sacar los que no se usan (Carpintería metálica, Herrería
artística) y modificar "Herramientas y afilado". Alan: "arrancá
directamente con las modificaciones". Después Bruno sumó: cuchillos como
"herramientas y filos, para que entren todos los cuchilleros"; "mates,
bombillas y relacionados tipo materas"; "restauración de piezas puede ser
otro rubro" (Alan eligió Platería criolla); y que en Joyería y en Otros
oficios había muchas publicaciones que podían estar mejor ubicadas.

Lista nueva (`CATEGORIES` en `web/src/constants/categories.ts`, alfabética
con "Otros oficios" al final): Arte y escultura en metal, Cursos y clases,
Herramientas y filos, Joyería y bijouterie, Mates, bombillas y accesorios,
Moto mensajería y envíos, Platería criolla, Soldadura, Torno y mecanizado,
Otros oficios.

- **Se sacaron** Carpintería metálica, Herrería artística y Herramientas y
  afilado: contadas en el sitio en vivo el 31/12, tenían 0 publicaciones
  activas cada una (de 98).
- **"Herramientas y afilado" pasó a "Herramientas y filos"** (nombre de
  Bruno: para que entren todos los cuchilleros).
- **"Escultura en metal" pasó a "Arte y escultura en metal"**: se juntó con
  "arte/piezas en metal" para no tener dos rubros casi iguales.
- **"Mates, bombillas y accesorios"**: "accesorios" (elegido por Alan) para
  que entre lo relacionado: materas, virolas, yerberas, letras para mates.
- **"Restauración de piezas" pasó a ser "Platería criolla"** (elegido por
  Alan): con el cambio, Restauración se quedaba sin publicaciones (la única
  era "Cuchillería", que pasó a Herramientas y filos).
- **Las publicaciones que ya existían se pasaron a su rubro nuevo**
  (`supabase/rubros-nuevos.sql`): 44 una por una (17 a Mates, bombillas y
  accesorios, 6 a Herramientas y filos, 6 a Cursos y clases, 4 a Moto
  mensajería y envíos, 6 a Arte y escultura en metal, 5 a Platería criolla)
  y todas las de "Escultura en metal" por el nombre. Cómo quedan las 98
  activas: Joyería 36, Mates 17, Arte y escultura 14, Cursos 6,
  Herramientas y filos 6, Platería criolla 5, Torno 5, Moto mensajería 4,
  Otros oficios 3 (antes 28), Soldadura 2. Sin esto, los rubros nuevos
  arrancaban vacíos y quien filtrara por uno nuevo no veía nada, porque la
  gente no puede cambiar el rubro después de los 20 minutos. Criterio: solo
  las que encajan claro por título y descripción; las dudosas quedaron
  donde estaban ("Matrices" en Torno; "Maestro/a" en Soldadura; "TAU",
  "Servicio de Lapidación" y "Trabajo en taller" en Joyería; flores de
  tela, letras de alpaca para cuero y un "busco detalles de cobre" en
  Otros). El SQL apaga el control de los 20 minutos solo durante el
  cambio, dentro de una transacción, y lo vuelve a prender; no toca
  títulos, descripciones, fechas, fotos ni me gusta. En el repo van solo
  los id (es público); la lista con títulos se revisó en el chat.
- Una publicación que todavía tenga un rubro viejo (borrada, de alguien
  suspendido, o hecha justo antes del cambio) lo conserva y lo sigue viendo
  al editarla (`opcionesDeRubro`, igual que con "Rejas y portones").
- La respuesta de Preguntas frecuentes de la portada ("¿Qué oficios pueden
  participar?") ahora dice: "Todos los oficios del metal: joyería, platería
  criolla, mates y bombillas, cuchillería, arte y escultura en metal,
  soldadura, torno y mecanizado y más. También se publican cursos y
  clases."
- **Encabezado de la tarjeta** (revisión en vivo del mismo día): con
  nombres largos como "Mates, bombillas y accesorios", la etiqueta del
  rubro compartía el renglón con el corazón y el botón de guardar, y los
  empujaba afuera de la tarjeta en computadora (en celulares de 320 px ya
  pasaba antes con rubros como "Joyería y bijouterie" si el número de me
  gusta tenía 3 cifras). Ahora "Ofrezco/Busco" y los botones van en el
  primer renglón y el rubro en su propio renglón de ancho completo (feed,
  Favoritos, perfil y "Mis publicaciones"); si aun así no entra, se parte
  en dos renglones. Prueba: `web/e2e/rubros-tarjeta.spec.ts` (todos los
  rubros, 18 anchos de 320 a 1920 px).
- **Ajustes después de la revisión de Bruno** (mismo día,
  `supabase/rubros-ajustes.sql`, 3 publicaciones por su id):
  - La matera (la publicación se llama "Platería criolla", pero la foto es
    una matera de cuero) pasó de Platería criolla a Mates, bombillas y
    accesorios (pedido de Alan).
  - Flores de tela y tocados pasó de Otros oficios a Joyería y bijouterie.
    Bruno: "flores de tela entra en bijutería"; un rubro "Tocados" aparte
    no va. Dejó abierta la idea de un rubro más relacionado con la moda
    para tocados y flores (no se hizo: es para charlar).
  - Letras de alpaca para trabajos sobre cuero pasó de Otros oficios a
    Joyería y bijouterie. Bruno: "la joyería no necesariamente tiene que
    ser una joya, tiene que ser el trabajo de un artesano que hace un
    producto, salvo que sea mecanizado" (lo mecanizado va a Torno y
    mecanizado).
  - Cómo quedan las 98 activas: Joyería 38, Mates 18, Arte y escultura 14,
    Cursos 6, Herramientas y filos 6, Torno 5, Platería criolla 4, Moto
    mensajería 4, Soldadura 2, Otros oficios 1 (el "busco detalles de
    cobre"). No hizo falta publicar nada en el sitio: los rubros ya
    existían.
- Si se vuelven a cambiar los nombres, hay que pasar también las
  publicaciones que ya existen (si no, quedan con el nombre viejo y no
  aparecen al filtrar por el nuevo). Prueba: `web/tests/unit/rubros.test.ts`.

## Próximas ideas (no implementadas, para charlar)

- Paginado real contra el servidor para el feed, si la comunidad crece
  mucho (hoy se trae todo de una sola consulta — ver "Feed infinito").
- Moderación de denuncias desde HQ Metales (hoy solo se listan; no hay un
  flujo para marcarlas como revisadas/resueltas ni para actuar sobre ellas
  desde el panel más allá de suspender o eliminar a la persona a mano).
