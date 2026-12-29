---
name: Comunidad Metales Julio
description: 'Comunidad de oficios del metal. Portada pública "Forja" (carbón, bronce y brasa) y app interna clara heredada de la tienda.'
colors:
  # Portada pública (.fj, web/src/styles/landing.css). Cada clave es una variable --fj-*.
  fj-bg: "#0E0D0C"
  fj-bg-2: "#12100E"
  fj-panel: "#141210"
  fj-line: "#2A2621"
  fj-text: "#EDE6DA"
  fj-muted: "#B9B0A2"
  fj-faint: "#8F877B"
  fj-bronze: "#C9A76E"
  fj-gold: "#F3DDB0"
  fj-bronze-deep: "#8C6A3A"
  fj-cream: "#F1ECE3"
  fj-ink: "#171512"
  fj-ink-muted: "#4A443B"
  ember: "#FF8C28" # sin variable: va en línea, con alfa, dentro de los resplandores radiales
  # App interna (:root de web/src/styles/global.css). Cada clave es una variable --color-*.
  color-primary: "#040404"
  color-accent: "#b3986a"
  color-accent-text: "#806539"
  color-text: "#080808"
  color-muted: "#6b6b6b"
  color-bg: "#ffffff"
  color-bg-soft: "#f5f4f2"
  color-border: "rgba(8,8,8,.1)"
  color-admin: "#f5c451"
typography:
  display:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "clamp(38px, 5.8vw, 88px)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "0.005em"
  numeral:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "clamp(84px, 9vw, 136px)"
    fontWeight: 700
    lineHeight: 0.86
    letterSpacing: "-0.02em"
    fontFeature: '"tnum"'
  headline:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "clamp(36px, 5vw, 64px)"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
  body-lead:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(16px, 1.3vw, 19px)"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.06em"
  label-tracked:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: "0.14em"
rounded:
  # Portada: valores literales en landing.css (no hay variables de radio).
  fj-pill: "999px"
  fj-disclosure: "14px"
  fj-icon-button: "12px"
  # App: --radius y --radius-lg de global.css; las píldoras de la app usan 40px literal.
  radius: "10px"
  radius-lg: "20px"
  app-pill: "40px"
spacing:
  # Portada: valores literales en landing.css.
  fj-gutter: "24px"
  fj-gutter-sm: "20px"
  fj-section: "112px"
  fj-section-sm: "80px"
components:
  fj-button-solid:
    backgroundColor: "{colors.fj-bronze}"
    textColor: "{colors.fj-bg}"
    typography: "{typography.label}"
    rounded: "{rounded.fj-pill}"
    padding: "0 22px"
    height: "44px"
  fj-button-solid-hover:
    backgroundColor: "{colors.fj-gold}"
  fj-button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.fj-gold}"
    typography: "{typography.label}"
    rounded: "{rounded.fj-pill}"
    padding: "0 22px"
    height: "44px"
  fj-button-ghost-hover:
    backgroundColor: "rgba(201,167,110,.14)"
  fj-icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.fj-text}"
    rounded: "{rounded.fj-icon-button}"
    size: "44px"
  fj-header:
    backgroundColor: "rgba(14,13,12,.86)"
    textColor: "{colors.fj-text}"
    padding: "12px 24px"
  fj-nav-link:
    textColor: "{colors.fj-text}"
    padding: "12px 0"
  fj-nav-link-hover:
    textColor: "{colors.fj-gold}"
  fj-hero:
    backgroundColor: "{colors.fj-bg}"
    textColor: "{colors.fj-text}"
    padding: "72px 24px 96px"
  fj-count-band:
    backgroundColor: "{colors.fj-bg-2}"
    textColor: "{colors.fj-text}"
    padding: "48px 24px 88px"
  fj-cream-band:
    backgroundColor: "{colors.fj-cream}"
    textColor: "{colors.fj-ink}"
    padding: "112px 24px"
  fj-step:
    textColor: "{colors.fj-ink}"
    padding: "24px 0 0"
  fj-faq-item:
    backgroundColor: "{colors.fj-panel}"
    textColor: "{colors.fj-text}"
    rounded: "{rounded.fj-disclosure}"
    padding: "22px 26px"
  fj-footer:
    backgroundColor: "#0A0908"
    textColor: "{colors.fj-muted}"
    padding: "56px 24px 32px"
  app-button-accent:
    backgroundColor: "{colors.color-accent}"
    textColor: "{colors.color-primary}"
    rounded: "{rounded.app-pill}"
    padding: "11px 20px"
  app-button-dark:
    backgroundColor: "{colors.color-primary}"
    textColor: "{colors.color-bg}"
    rounded: "{rounded.app-pill}"
    padding: "11px 20px"
  app-button-outline-dark:
    backgroundColor: "transparent"
    textColor: "{colors.color-text}"
    rounded: "{rounded.app-pill}"
    padding: "11px 20px"
  app-input:
    backgroundColor: "{colors.color-bg}"
    textColor: "{colors.color-text}"
    rounded: "{rounded.radius}"
    padding: "12px 14px"
  app-modal:
    backgroundColor: "{colors.color-bg}"
    textColor: "{colors.color-text}"
    rounded: "{rounded.radius-lg}"
    width: "420px"
---

<!-- Encabezados y marcadores en inglés (Overview, Colors, Named Rules, "The ... Rule.", Do/Don't): son el esquema de DESIGN.md y las herramientas los leen tal cual, no traducirlos. El contenido va en español. Sidecar con rampas, sombras, movimiento y snippets: .impeccable/design.json -->

# Design System: Comunidad Metales Julio

## Overview

**Creative North Star: "La boca de la fragua"**

La portada pública es la boca de una fragua vista de frente: carbón cálido, una brasa que respira abajo del titular, chispas que suben y un número real que crece hasta encenderse. El calor no se pinta, se ilumina: la brasa es luz que sale de abajo, nunca un color de relleno. Sobre esa luz el texto habla con dos voces: Oswald en mayúscula para lo que se proclama, Montserrat para lo que se lee. El metal es bronce y oro: las acciones, la firma y el brillo que recorre el titular y el contador.

La densidad es baja y teatral en la mitad oscura (un titular, una bajada, una firma, un número) y se vuelve de taller en la banda crema, donde los pasos se apoyan como piezas sobre un banco, con un filete de tinta arriba en lugar de una caja. Esta dirección rechaza la portada clara de comunidad con íconos en tarjetas. Las formas son pocas: píldoras para las acciones, filetes de 1px para separar, esquinas suaves solo en los paneles de preguntas. El movimiento es ambiental (chispas, horizonte, brillo) con un solo gesto narrativo: la cuenta del contador, que frena al llegar al número real y destella una vez. La entrada, los botones, el giro del "+" y el destello usan la curva `cubic-bezier(.16,1,.3,1)`, y todo lo que se mueve se apaga con `prefers-reduced-motion`.

Este sistema rige solo la portada: todo cuelga de la clase `.fj`. Adentro, la app (buscador, publicaciones, guardados, mensajes, perfil, HQ Metales) sigue con su sistema claro heredado de la tienda, en `global.css`, y la portada no lo comparte a propósito. Los dos mundos tienen en común Montserrat, la familia del bronce, los botones píldora y el logo real (`web/src/assets/logo-icon.png`) con la marca en dos renglones, "METALES JULIO" sobre "Comunidad de oficios". Todo lo demás de la fragua (Oswald, carbón, oro, crema, brasa, chispas, brillo, contador) es exclusivo de la portada. La dirección "Forja" salió de una propuesta de Alan hecha en Claude Design; lo que manda es lo construido.

**Key Characteristics:**
- Carbón cálido de base, no negro neutro, con escalones tonales y filetes en lugar de sombras.
- Bronce y oro como metal: acciones, firma, enlaces y el brillo del titular y del contador.
- Brasa naranja solo como luz: resplandores radiales, filo del horizonte, chispas y destello.
- Oswald en mayúscula para titulares y números; Montserrat para todo lo que se lee.
- Una sola banda clara, crema, como banco de taller, con tinta oscura encima.
- Ingresar y Sumate gratis existen una sola vez, en el encabezado fijo.
- Movimiento ambiental más una cuenta que llega al número real; nada de contenido aparece desde invisible.

## Colors

Paleta de fragua: carbón cálido de base, bronce y oro como metal, brasa naranja solo como luz y una banda crema como banco de taller.

### Primary
- **Bronce de fragua** (#C9A76E, `fj-bronze`): el metal de la portada. Relleno del botón principal (Sumate gratis), borde de los botones píldora, firma del hero, subtítulo de la marca, títulos de columna y enlaces del pie, ícono "+" de las preguntas. Con alfa: 14% en el hover del botón fantasma, 50% en el borde de una pregunta abierta o con hover, 35% en la selección de texto. Da 8,5:1 sobre carbón.
- **Oro de colada** (#F3DDB0, `fj-gold`): el punto más caliente del metal. Texto del botón fantasma (Ingresar), hover de enlaces y del botón sólido, anillo de foco y punto alto del brillo dorado.
- **Bronce viejo** (#8C6A3A, `fj-bronze-deep`): el bronce que aguanta sobre crema. Solo los números de paso ("01 02 03", 52–64px): da 4,2:1, alcanza para tamaño display y no para texto chico.

### Secondary
- **Brasa** (#FF8C28, `ember`): solo como luz. Resplandor radial al pie del hero (24% de opacidad) y su derrame sobre la franja del contador (10%). Sus tonos más claros (filo del horizonte, chispas, destello) viven dentro de esos componentes; ver Components.

### Neutral
- **Carbón** (#0E0D0C, `fj-bg`): fondo base de la portada (hero, preguntas) y del `body` mientras la portada está montada, para que el rebote del scroll en el celular no muestre blanco. También el texto sobre el botón bronce.
- **Carbón de franja** (#12100E, `fj-bg-2`): un escalón arriba. Franja del contador y panel del menú desplegado.
- **Carbón de panel** (#141210, `fj-panel`): fondo de cada pregunta frecuente.
- **Filete de forja** (#2A2621, `fj-line`): todas las divisiones de 1px (borde del encabezado, bordes de la franja del contador, preguntas, pie, renglones del menú, borde del botón de menú). Es línea, nunca texto.
- **Humo** (#EDE6DA, `fj-text`): texto principal sobre carbón, en lugar de blanco puro (15,7:1).
- **Ceniza** (#B9B0A2, `fj-muted`): bajada, notas, respuestas y texto del pie (9:1).
- **Ceniza tenue** (#8F877B, `fj-faint`): el renglón más bajo del pie (derechos, aviso de no afiliación, Términos), 5,6:1 sobre el pie.
- **Crema de banco** (#F1ECE3, `fj-cream`): el único claro de la portada, fondo de la banda "Cómo funciona".
- **Tinta** (#171512, `fj-ink`): títulos y filete superior de los pasos sobre crema.
- **Tinta gastada** (#4A443B, `fj-ink-muted`): texto de los pasos sobre crema (8,2:1).

### App interna (global.css)
La app conserva la paleta clara que sale de la tienda. La portada no la usa, salvo para devolverles el color de texto a los modales.
- **Negro tienda** (#040404, `color-primary`): encabezado, barra lateral y botones oscuros de la app.
- **Bronce tienda** (#b3986a, `color-accent`): relleno del botón de acento y de las insignias, ítem activo de la barra lateral, subtítulo de la marca sobre negro. Nunca como texto sobre fondo claro: ahí no llega al contraste mínimo (2,8:1 sobre blanco).
- **Bronce texto** (#806539, `color-accent-text`): links y textos chicos sobre fondo claro (`.link-btn`: "¿Olvidaste tu contraseña?", autor de cada publicación, links de los mensajes, Términos). 5,5:1 sobre blanco y unos 5:1 sobre los fondos gris y crema.
- **Texto** (#080808, `color-text`), **gris** (#6b6b6b, `color-muted`), **blanco** (#ffffff, `color-bg`), **blanco hueso** (#f5f4f2, `color-bg-soft`) y **borde** (rgba(8,8,8,.1), `color-border`).
- **Amarillo admin** (#f5c451, `color-admin`): solo administración: HQ Metales y Seguridad en la barra lateral, el título de HQ Metales y el aviso de "ver como".

### Named Rules
**The Brasa Rule.** La brasa es luz, no pintura. El naranja vive solo en resplandores radiales, el filo del horizonte, las chispas y el destello del contador; nunca es el color plano de un botón, un texto, un ícono o una superficie.

**The Banco de Taller Rule.** El crema es el único claro de la portada y va como banda de ancho completo con tinta encima. Sobre crema el bronce claro desaparece (1,9:1): ahí va el bronce viejo, y solo en tamaño display.

**The Dos Bronces Rule.** El bronce de la portada (#C9A76E) es más claro y más cálido que el de la tienda (#b3986a). Son parientes, no intercambiables: cada uno se queda en su mundo.

## Typography

**Display Font:** Oswald (con Arial Narrow y sans-serif de respaldo), solo en la portada.
**Body Font:** Montserrat (con Arial y sans-serif de respaldo), en los dos mundos.

**Character:** Oswald, condensada y en mayúscula, tiene el peso de una letra estampada en chapa; Montserrat, geométrica y abierta, es la voz de la tienda y lleva todo lo que se lee de corrido. Las dos vienen de Google Fonts (Montserrat 400–800, Oswald 500–700); en la portada Oswald se usa en 600 y 700.

### Hierarchy
- **Display** (Oswald 700, clamp(38px, 5.8vw, 88px), interlineado 1.02, 0.005em, mayúscula, `text-wrap: balance`): el titular del hero, centrado. La segunda mitad lleva el brillo dorado.
- **Numeral** (Oswald 700, clamp(84px, 9vw, 136px), interlineado 0.86, -0.02em, cifras tabulares, ancho mínimo 3ch): el contador de miembros, con brillo dorado. Lleva un colchón de 0.06em arriba y 0.12em abajo, compensado con margen negativo, para que el recorte del degradado no aplaste las curvas de los dígitos.
- **Headline** (Oswald 700, clamp(36px, 5vw, 64px), interlineado 1, mayúscula, balance): títulos de sección. La frase que acompaña al contador baja a Oswald 600, clamp(22px, 2.3vw, 32px), interlineado 1.06; los números de paso son Oswald 600 de 64px (52px en celular).
- **Title** (Montserrat 700, 22px, interlineado 1.25): título de cada paso. Las preguntas frecuentes van en Montserrat 700 de 17px, interlineado 1.35.
- **Body** (Montserrat 400, 16px, interlineado 1.6): notas, pasos y respuestas. La bajada del hero sube a clamp(16px, 1.4vw, 21px). Medidas: bajada 62ch, pasos 42ch, respuestas 68ch, texto del contador 520px.
- **Label** (Montserrat 800, 13px, 0.06em, mayúscula): botones; 12px en tablet y celular, 11px con 0.04em desde 600px. Los rótulos espaciados (Montserrat 700, 12px, 0.14em, mayúscula, bronce) son los títulos de columna del pie; la firma del hero abre a 0.22em (11px y 0.16em en celular) y el subtítulo de la marca va en 11px, 600, 0.14em. El menú usa Montserrat 600 de 14px (16px desplegado).

En la app todo es Montserrat (interlineado base 1.5): botones de 13px, 700, mayúscula; rótulos de campo de 11px, 700, mayúscula, en gris.

### Named Rules
**The Oswald Mayúscula Rule.** Oswald va siempre en mayúscula y solo en titulares, el contador y los números de paso. Todo lo que se lee de corrido, incluidos títulos de paso y preguntas, va en Montserrat. La app no usa Oswald.

**The Firma Rule.** No hay rótulos chicos arriba de los títulos. La única línea chica en mayúscula espaciada del hero es la firma "Un proyecto de Metales Julio": va debajo de la bajada, entre dos filetes cortos (28px, 18px en celular), una sola vez.

## Layout

La portada es una columna de bandas de ancho completo que alternan material: carbón (hero), carbón de franja (contador), crema (cómo funciona), carbón (preguntas) y el pie, un escalón más oscuro. Cada banda centra su contenido en un contenedor: 1240px para encabezado, contador, pasos y pie; 1400px para el hero; 860px para las preguntas. Los costados respiran 24px (`fj-gutter`), 20px desde 860px para abajo (`fj-gutter-sm`) y 16px en el encabezado del celular.

- **Ritmo vertical:** las secciones de lectura arrancan con 112px (`fj-section`), 80px en celular (`fj-section-sm`). El hero ocupa toda la primera pantalla debajo del encabezado, con el contenido centrado y 72/88px de colchón (48/48px en celular), para que al entrar se vea solo el mensaje; el contador, 36/52px (32/48px en celular), aparece apenas se baja y recién ahí arranca su cuenta; las preguntas cierran con 88px (64px en celular); el pie, 56/32px.
- **Hero:** todo centrado, en columna, con 24px entre titular, bajada y firma (20px en celular).
- **Contador:** número y texto en fila, centrados, con 48px entre ambos; desde 860px se apilan y se centran.
- **Pasos:** grilla de tres columnas iguales con 40px de separación; desde 860px, una columna con 32px. El título de la banda va alineado a la izquierda y no pasa de 9em de ancho.
- **Pie:** columnas `auto-fit` de mínimo 220px, separadas 32px; abajo, una fila con derechos, aviso de no afiliación y Términos, separada por un filete.
- **Anclas:** las secciones dejan 72–80px de `scroll-margin-top` para que el encabezado fijo no tape el título al saltar desde el menú.

**Cortes observados:**
- ≤1100px: la navegación se pliega al botón de menú (44×44), que despliega un panel de carbón de franja debajo del encabezado.
- Pantallas bajas de computadora (≥861px de ancho y ≤820px de alto, como notebooks de 1366×768 o 1280×720 con la barra del navegador encima): el hero pasa a 48/60px con 20px entre piezas, el titular se limita a 11vh y el número del contador a 17vh, para que el hero entre entero en la primera pantalla.
- ≤860px: se apilan contador y pasos, los costados bajan a 20px y los botones del encabezado se compactan.
- ≤600px: desaparecen el subtítulo de la marca y la palabra "gratis" (queda "Sumate"); el logo baja a 24px.
- ≤470px: el nombre pasa a dos renglones ("METALES / JULIO") para que entren Ingresar, Sumate y el menú.
- <375px: queda solo el logo.
- ≤360px: la firma pierde los filetes y puede partirse en dos renglones.

### Named Rules
**The Un Solo Llamado Rule.** Ingresar y Sumate gratis existen una sola vez, en el encabezado fijo que acompaña todo el scroll. No se repiten en el hero, en el contador ni al final de la página.

**The Puerta Rule.** La portada no muestra contenido de la comunidad en sí misma: ni trabajos, ni tarjetas de publicaciones, ni rubros, ni carruseles. El único dato a la vista es el total de miembros (ver PRODUCT.md). Desde la comunidad abierta (diciembre 2026) el hero tiene un solo botón, "Ver los trabajos de la comunidad", que lleva a /buscar; no se repite en el encabezado.

## Elevation & Depth

La portada no usa sombras para elevar nada. La profundidad sale de dos fuentes: escalones de carbón (pie #0A0908, base, franja, panel) separados por filetes de 1px, y la luz de la fragua, que pone el calor abajo y deja el resto en penumbra. El encabezado fijo flota por transparencia (carbón al 86% con desenfoque de 10px), no por sombra. La app, en cambio, sí usa una sombra ambiental suave en tarjetas y paneles.

### Shadow Vocabulary
- **Resplandor de fragua** (`background: radial-gradient(ellipse 60% 55% at 50% 100%, rgba(255,140,40,.24), rgba(14,13,12,0) 70%)`): la brasa al pie del hero, sobre el carbón.
- **Derrame sobre el contador** (`background: radial-gradient(ellipse 50% 60% at 50% 0%, rgba(255,140,40,.10), rgba(18,16,14,0) 70%)`): la misma luz cayendo sobre la franja de abajo.
- **Halo de chispa** (`box-shadow: 0 0 8px 2px rgba(255,170,70,.8)`): cada chispa.
- **Destello** (`filter: drop-shadow(0 6px 30px rgba(255,170,70,.6))` en el pico): una sola vez, cuando el contador llega al número real.
- **Sombra de la app** (`box-shadow: 0 2px 10px rgba(0,0,0,.08)`, variable `--shadow`): tarjetas y paneles de la app. Al pasar el mouse, la tarjeta sube 4px con `0 10px 26px rgba(0,0,0,.13)`.

### Named Rules
**The Luz, No Sombra Rule.** En la portada nada se levanta con sombra. Lo único que proyecta algo es la luz (resplandor, chispas, destello), siempre en tono de brasa; si algo necesita separarse, sube un escalón de carbón o lleva filete.

## Shapes

El lenguaje de formas es de taller: pocas piezas, bordes nítidos, curvas solo donde se agarra algo.

- **Píldora** (999px) para todo botón con texto, con 44px de alto mínimo y borde de 1.5px en bronce.
- **Panel de pregunta** (14px): la única superficie con esquinas de la portada.
- **Botón de ícono** (12px): el botón de menú, único control cuadrado (44×44, borde de 1px en filete).
- **Filetes rectos** de 1px para separar bandas, preguntas y renglones; los pasos llevan un filete de tinta de 3px arriba en lugar de caja.
- **Anillo de foco** de 2px en oro, separado 3px, que sigue la forma de cada elemento: redondo en las píldoras, de 12px en el botón de menú y recto en enlaces, preguntas y Términos. Nunca se le fija un radio propio, porque deformaría las píldoras al recibir el foco.
- **Círculos** solo en las chispas (2–4px).
- **Íconos** de trazo en SVG en línea: trazo 1.8, puntas y uniones redondeadas, color heredado del texto (flecha de enlace externo 14px, "+" de las preguntas 22px, candado 18px, menú y cruz 24px).
- **App:** 10px en campos, 20px en tarjetas, paneles y modales, píldora de 40px en botones e insignias.
- **Íconos de la app:** el mismo trazo (1.8, puntas redondeadas, `currentColor`) desde `components/ui/Icono.tsx`: barra lateral, ojito de la contraseña, cruz de cerrar, flechas de la galería, botón de menú del celular, corazón de "me gusta" (vacío o lleno con `fill="currentColor"`), tildes y cruces de validación en Mi perfil y tilde de los filtros de Buscar. Mientras se busca una dirección se muestra un círculo que gira (`.giro`, más lento con "reducir movimiento"). El de guardar es `BookmarkIcon` (se rellena). Nada de emojis ni caracteres sueltos (×, ☰, ‹ ›) como íconos: se ven distinto en cada aparato e ignoran el color.

### Named Rules
**The Píldora Rule.** Toda acción con texto es una píldora, en los dos mundos. Las esquinas suaves quedan para contenedores, y el cuadrado redondeado, solo para el botón de ícono.

## Components

### Buttons
Píldoras de metal: firmes, en mayúscula, sin adornos.
- **Shape:** píldora (999px), 44px de alto mínimo, padding 0 22px (0 14px en tablet y celular, 0 12px desde 470px), borde de 1.5px en bronce.
- **Primary (Sumate gratis):** relleno bronce, texto carbón, Montserrat 800 de 13px, 0.06em, mayúscula. Hover: relleno y borde pasan a oro.
- **Ghost (Ingresar):** fondo transparente, texto oro, borde bronce. Hover: bronce al 14%.
- **Hover / Focus:** 0.2s en color, fondo y borde; el desplazamiento usa la curva de la portada. Al apretar baja 1px. Foco por teclado: anillo oro de 2px, separado 3px.
- **App:** píldoras de 40px, Montserrat 700 de 13px, 0.4px, mayúscula, padding 11px 20px. Variantes: oscuro (negro tienda, texto blanco), contorno oscuro (borde rgba(8,8,8,.3)) y acento (bronce tienda, texto negro). Hover por opacidad; al apretar, escala a 0.97.

### Cards / Containers
- **Pregunta frecuente:** panel de carbón, borde de 1px en filete, esquinas de 14px, padding 22px 26px (20px en celular). Con hover o abierta, el borde pasa a bronce al 50% (0.25s). Es un `details` nativo: el "+" en bronce gira 45° al abrirse y la respuesta va en ceniza, a 68ch.
- **Paso (banda crema):** sin caja. Filete superior de 3px en tinta, 24px de aire, número en Oswald 600 color bronce viejo, título en Montserrat 700 de 22px y texto en tinta gastada a 42ch, con 14px entre piezas.
- **Nota de privacidad:** debajo de los pasos, Montserrat 14px (#5C554A) con un candado de trazo (#7A5A2C) a la izquierda. Es la única mención de privacidad de la banda.
- **App:** tarjeta blanca con borde `color-border`, 20px de radio y de padding, sombra `--shadow`; sube 4px al pasar el mouse.

### Inputs / Fields
La portada no tiene campos propios: ingreso y registro son modales de la app.
- **Style (app):** borde de 1px rgba(8,8,8,.2), 10px de radio, padding 12px 14px, Montserrat 14px sobre blanco; rótulo arriba en 11px, 700, mayúscula, gris.
- **Focus (app):** contorno de 2px en bronce tienda, separado 1px.
- **Error (app):** mensaje de 12px en rojo (#dc2626) debajo del campo.

### Navigation
- **Encabezado fijo:** carbón al 86% con desenfoque de 10px y filete inferior; fila de 1240px con padding 12px 24px (10px 16px en celular). A la izquierda, la marca: logo real (30px de alto, 24px desde 600px) junto a "METALES JULIO" (Montserrat 800, 15px) sobre "COMUNIDAD DE OFICIOS" (11px, 600, 0.14em, bronce).
- **Menú:** Montserrat 600 de 14px en humo, hover oro, 28px entre enlaces; "Tienda oficial" lleva la flecha de enlace externo.
- **Acciones:** Ingresar (fantasma) y Sumate gratis (sólido), siempre a la vista, también en el celular: la sesión no persiste entre recargas y los miembros ingresan casi cada vez que entran.
- **Hasta 1100px (tablet y laptop chica):** el menú pasa al botón de 44×44 con ícono de tres líneas que se vuelve cruz (`aria-expanded`); el panel desplegado es carbón de franja, con renglones de 16px separados por filetes. La marca se comprime según los cortes de Layout hasta quedar solo el logo.

### Modales (de la app, dentro de la portada)
Ingresar, Registrarse, Recuperar contraseña y Términos son los modales claros de la app: blancos, 20px de radio, 420px de ancho máximo (560px en Términos), sobre una capa rgba(4,4,4,.55). Se dibujan dentro de `.fj` porque `Modal` no usa portal, así que `landing.css` les devuelve el color de texto de la app (`.fj .modal { color: var(--color-text) }`); sin eso heredarían el humo de la portada y el texto quedaría invisible sobre blanco. Adentro van los botones y campos de la app, no los de la fragua.

### Boca de fragua (hero)
La pieza que da nombre al sistema.
- **Fondo:** carbón con el resplandor de fragua anclado abajo, al centro.
- **Filo del horizonte:** línea de 2px en el borde inferior, degradado `transparent → #FFB35C → transparent`, que respira (opacidad 0.5 ↔ 0.95, 3s, ida y vuelta).
- **Chispas:** doce brasas de 2–4px en #FFC774 con halo, que nacen entre el 39% y el 61% del ancho, suben 440px con deriva lateral de −24 a 26px, titilan y se apagan (3.3–4.4s, demoras de 0 a 3.4s para que no se lea un patrón). Son decorativas (`aria-hidden`) y no capturan el puntero.
- **Entrada:** titular, bajada y firma suben 16px en 0.9s con la curva de la portada, escalonados cada 0.08s, ya visibles desde el primer cuadro.
- **Botón "Ver los trabajos de la comunidad"** (desde la comunidad abierta, diciembre 2026): píldora fantasma (`fj-btn-ghost`, 50px de alto, 14px) con flecha que se corre 3px al pasar el mouse, entre la bajada y la firma; sube con el resto de la entrada. En celular el texto puede pasar a dos líneas (13px). Es el único botón del hero: Ingresar y Sumate siguen solo en el encabezado.

### Brillo dorado
Degradado de texto `linear-gradient(100deg, #9C7A45 20%, #F3DDB0 40%, #C9A76E 55%, #9C7A45 75%)` al 200% de ancho, recortado al texto, que se desplaza en loop (6s, lineal). Va solo en dos lugares: la segunda línea del titular y el número del contador. Su tope más oscuro da 4,9:1 sobre carbón, por eso solo se usa en tamaño display.

### Contador de miembros
Acompaña al titular sin taparlo (decisión de Alan, 29/11/2026: con 266 el número todavía no impresiona y el mensaje del encuentro es lo principal): el número real de `contar_miembros()` en Numeral con brillo dorado, junto a la frase "personas ya forman parte de la comunidad" (Oswald 600) y una nota en ceniza.
- **Cuenta:** arranca cuando asoma el 10% del bloque, sube de 0 al número real en 2.2s con desaceleración exponencial (1 − 2^(−10p)) y al llegar destella una sola vez (1.6s).
- **Accesibilidad:** el número animado y la frase son `aria-hidden`; un texto oculto anuncia el número final. Con movimiento reducido, o sin IntersectionObserver, muestra el número final directo.
- **Estados:** mientras carga muestra "—"; si no se puede leer el número, el bloque cambia a la invitación "Sumate a la comunidad de oficios del metal", nunca a una cifra inventada.

### Named Rules
**The Número Real Rule.** El contador muestra el número real, entero, o una invitación. Nunca una cifra de ejemplo, redondeada, ni un "0" quieto a la vista.

**The Arranque Visible Rule.** Ningún contenido de la portada aparece desde invisible: lo que entra animado ya está en pantalla desde el primer cuadro y solo se desplaza. Las chispas son luz y sí se encienden y se apagan. Con `prefers-reduced-motion` se apagan chispas, brillo, horizonte y entrada, y la cuenta salta al número final.

## Do's and Don'ts

### Do:
- **Do** colgar toda regla de la portada de `.fj` (clases `fj-*`) y dejar `global.css` para la app; los selectores de elemento de la app (`header`, `footer`) se pisan con `.fj .fj-header` y `.fj .fj-footer`.
- **Do** usar el carbón (#0E0D0C) de base y subir de a un escalón (#12100E, #141210) para separar, siempre con filete de 1px (#2A2621).
- **Do** reservar el bronce (#C9A76E) para acciones, firma, rótulos y enlaces del pie, y el oro (#F3DDB0) para hover, foco y el texto del botón fantasma.
- **Do** escribir los titulares en Oswald 700 mayúscula con `text-wrap: balance`, y todo lo que se lee de corrido en Montserrat con interlineado 1.6 y medidas de 42 a 68ch.
- **Do** mantener Ingresar visible en el encabezado también en el celular; si falta lugar, primero caen el subtítulo de la marca y la palabra "gratis", después el nombre pasa a dos renglones y, por último, queda solo el logo.
- **Do** usar íconos SVG en línea de trazo 1.8 con puntas redondeadas y color heredado, `aria-hidden` cuando son decorativos.
- **Do** devolverle `color: var(--color-text)` a cualquier componente claro de la app que se dibuje dentro de `.fj` (hoy, los modales).
- **Do** apagar con `prefers-reduced-motion` todo lo ambiental (chispas, brillo, horizonte, entrada) y mostrar el número final del contador sin cuenta.
- **Do** darle el anillo de foco oro (2px, separado 3px) a todo lo enfocable de encabezado, contenido y pie.

### Don't:
- **Don't** usar la brasa (#FF8C28 y sus tonos) como color plano de botones, textos, íconos o superficies: solo como resplandor.
- **Don't** poner carruseles de trabajos, tarjetas de publicaciones, rubros ni ningún otro contenido de la comunidad en la portada; el único dato es el contador.
- **Don't** repetir Ingresar o Sumate en el hero ni al final de la página: ya están arriba, en el encabezado fijo.
- **Don't** poner rótulos chicos en mayúscula espaciada arriba de los títulos (eyebrows, kickers); la firma va debajo de la bajada.
- **Don't** usar sellos, tildes ni insignias de "verificado", ni la frase "identidad verificada": los miembros se registran con su DNI, que no se verifica contra registros oficiales (PRODUCT.md).
- **Don't** explicar la comunidad con grillas de tarjetas con íconos; los pasos van como columnas con filete arriba.
- **Don't** elevar con sombras en la portada; si algo necesita separarse, sube un escalón de carbón o lleva filete.
- **Don't** usar bronce claro u oro sobre crema (1,9:1 o menos), ni el bronce de la tienda como texto chico sobre blanco (2,8:1); sobre crema va el bronce viejo, solo en tamaño display.
- **Don't** hacer entrar textos, botones ni bloques desde opacidad cero: el hero arranca visible y solo se desplaza.
- **Don't** mezclar los mundos: ni Oswald, carbón o brasa en la app, ni los tokens claros de `global.css` en la portada.
- **Don't** reemplazar el logo real (`web/src/assets/logo-icon.png`) por isotipos dibujados.
