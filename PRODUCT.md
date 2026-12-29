# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dos públicos con el mismo peso (confirmado por Alan, 29/11/2026):

- Artesanos y oficios del metal (joyeros, plateros, herreros, soldadores, torneros, escultores y afines) que quieren mostrar sus trabajos y conseguir clientes.
- Personas que buscan quién les haga un trabajo en metal o quieren comprar una artesanía.

La portada pública les habla a los dos con un solo mensaje: sumarse (en el encabezado) o, antes, mirar los trabajos (el botón del hero).

## Product Purpose

Comunidad Metales Julio: los miembros publican lo que ofrecen o lo que buscan, el resto los encuentra con un buscador por rubro y les escribe por la mensajería interna del sitio. El éxito es que la gente se registre, publique y converse dentro de la plataforma.

## Positioning

- Nace de Metales Julio, casa de venta de metales e insumos (Av. Warnes 702, CABA, tiendametalesjulio.com.ar). La relación formal con la tienda está sin definir: la portada dice "Un proyecto de Metales Julio" y el pie "Proyecto comunitario, no afiliado oficialmente a la tienda". Se mantienen las dos frases hasta que Bruno (dueño) lo defina.
- 100% oficios del metal.
- Cada miembro se registra con su DNI (único por persona). El sitio no verifica el DNI contra registros oficiales: no se promete "identidad verificada" (decisión de Alan, 29/11/2026).
- Todo el intercambio pasa por la mensajería propia del sitio; no se muestran WhatsApp ni Instagram de los miembros (reglas.md).

## Operating Context

- Comunidad abierta (pedido de Bruno, diciembre 2026): sin registrarse se ven los trabajos y las búsquedas en "Buscar en la comunidad" y los perfiles públicos. Publicar, escribir, dar me gusta y guardar piden cuenta. La portada en sí sigue sin mostrar trabajos: tiene el contador de miembros y un botón que lleva a los trabajos (reglas.md, "Comunidad abierta").
- Adentro: Buscar en la comunidad, Mis publicaciones, Guardados, Mensajes, Mi perfil y HQ Metales (administradores).
- Ingreso con Google o con email y contraseña. La sesión no persiste entre recargas, por decisión del dueño.
- El celular pesa mucho: el dueño pidió que el feed se sienta como Instagram en el teléfono (reglas.md).

## Capabilities and Constraints

- React 19 + TypeScript + Vite en `web/`, CSS propio (sin Tailwind), Supabase (Postgres, Auth, Storage, Edge Functions). Cada push a `master` publica en Vercel (https://metalesjulio.vercel.app).
- Todo lo visible va en español de Argentina, con voseo.
- Aceptar los Términos y Condiciones es obligatorio para publicar o mandar mensajes; se pueden leer sin registrarse desde el pie de la portada.
- Privacidad: DNI, CUIT, email de la cuenta, celular y dirección no se muestran en la comunidad (solo los ve el equipo de HQ); de la ubicación se muestran la ciudad y la provincia, y del apellido solo la inicial. Desde la comunidad abierta eso también lo ve quien no tiene cuenta.
- Las reglas de negocio vigentes están en `reglas.md`. `CLAUDE.md` describe la versión vieja (`index.html`) y está desactualizado.

## Brand Commitments

- Nombre: "Comunidad Metales Julio", con la marca "METALES JULIO · Comunidad de oficios".
- Logo real de Metales Julio (`web/src/assets/logo-icon.png`); no se reemplaza por logos inventados.
- La identidad visual sale de la tienda oficial (negro, bronce, Montserrat). El detalle va en DESIGN.md.
- Tono directo y sin exagerar.

## Evidence on Hand

- Contador real de miembros: 266 al 29/11/2026, en vivo desde `contar_miembros()`.
- Datos de la tienda: Av. Warnes 702, CABA; (011) 4854-6268 / 4857-3459; Instagram y Facebook @metales.julio.
- No hay testimonios, casos de éxito, prensa ni métricas públicas: no inventarlos.

## Product Principles

1. Mirar es libre, participar pide cuenta: la portada convence y lleva a los trabajos; publicar y escribir requieren registro con DNI.
2. Artesanos y quienes buscan pesan lo mismo.
3. Ninguna promesa que el sistema no cumpla.
4. El intercambio se queda adentro de la plataforma.
5. El celular es prioridad.

## Accessibility & Inclusion

Sin un requisito formal confirmado. Base de trabajo: contraste AA, uso completo con teclado y respeto por `prefers-reduced-motion`.
