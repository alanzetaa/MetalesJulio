import { test, expect, type Page, type Route } from "@playwright/test";
import { crc32, deflateSync } from "node:zlib";
import { erroresDeConsola } from "./consola";

// "Contactá a un administrador" (ver reglas.md): un miembro le escribe a HQ
// Metales con hasta 2 fotos, y HQ contesta desde "Mensajes de la comunidad",
// también con fotos. Toda llamada a Supabase se responde acá: ninguna sale a
// la base real. La sesión no persiste entre recargas, así que se ingresa con
// el formulario y se navega con el menú.
//
// Con CAPTURAS=<carpeta> guarda capturas de pantalla para revisar el diseño.

const PEPITO = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const ADMIN = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";

function b64url(o: unknown) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
const EXP = Math.floor(Date.now() / 1000) + 3600;

function usuario(id: string, email: string) {
  return {
    id,
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
}

function perfil(id: string, nombre: string, apellido: string) {
  return {
    id,
    nombre,
    apellido,
    dni: "1",
    cuit: null,
    email: "x@ejemplo.test",
    ubicacion: null,
    ciudad: null,
    provincia: "CABA",
    descripcion: null,
    whatsapp: null,
    instagram: null,
    contacto_email: null,
    suspendido_hasta: null,
    notificar_mensajes: true,
    terminos_version_aceptada: 2,
    terminos_aceptados_at: null,
    ultima_actividad: null,
    created_at: "2026-01-01T00:00:00Z",
  };
}

/** Una "captura de pantalla" de mentira: un PNG de verdad, con un degradé. */
function fotoDePrueba(ancho: number, alto: number, tono: [number, number, number]): Buffer {
  const filas: Buffer[] = [];
  for (let y = 0; y < alto; y++) {
    const fila = Buffer.alloc(1 + ancho * 3);
    for (let x = 0; x < ancho; x++) {
      const k = 0.55 + 0.45 * ((x + y) / (ancho + alto));
      fila[1 + x * 3] = Math.round(tono[0] * k);
      fila[2 + x * 3] = Math.round(tono[1] * k);
      fila[3 + x * 3] = Math.round(tono[2] * k);
    }
    filas.push(fila);
  }
  const bloque = (tipo: string, datos: Buffer) => {
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(cuerpo) >>> 0);
    return Buffer.concat([largo, cuerpo, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; // 8 bits
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque("IHDR", ihdr),
    bloque("IDAT", deflateSync(Buffer.concat(filas))),
    bloque("IEND", Buffer.alloc(0)),
  ]);
}
const FOTO_BRONCE = fotoDePrueba(640, 420, [201, 167, 110]);
const FOTO_GRIS = fotoDePrueba(480, 640, [150, 160, 170]);

interface Consulta {
  id: string;
  usuario_id: string;
  de_admin: boolean;
  cuerpo: string;
  foto_paths: string[];
  created_at: string;
  leido_at: string | null;
}

/** La base de mentira de esta prueba: lo que se manda queda acá. */
function crearBase() {
  return {
    consultas: [] as Consulta[],
    subidas: [] as string[],
    borradas: [] as string[],
    respuestasHQ: [] as Record<string, unknown>[],
  };
}
type Base = ReturnType<typeof crearBase>;

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function mockear(page: Page, base: Base, quien: { id: string; email: string; nombre: string; apellido: string; admin: boolean }) {
  const JWT = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: quien.id, role: "authenticated", aud: "authenticated", exp: EXP })}.firma`;
  const USER = usuario(quien.id, quien.email);
  // Primero lo genérico: cualquier cosa no prevista responde vacío.
  await page.route(/\/(rest|auth|storage|functions)\/v1\//, (r) => r.fulfill({ ...json([]), headers: { "content-range": "0-0/0" } }));
  await page.route("**/auth/v1/token?grant_type=password", (r) =>
    r.fulfill(json({ access_token: JWT, token_type: "bearer", expires_in: 3600, expires_at: EXP, refresh_token: "r", user: USER }))
  );
  await page.route("**/auth/v1/user", (r) => r.fulfill(json(USER)));
  await page.route("**/rest/v1/profiles?**", (r) =>
    r.fulfill(json(r.request().method() === "GET" ? [perfil(quien.id, quien.nombre, quien.apellido)] : []))
  );
  await page.route("**/rest/v1/rpc/es_super_admin", (r) => r.fulfill(json(quien.admin)));

  // La charla del miembro (solo la propia, como la base).
  await page.route("**/rest/v1/consultas_admin**", (r: Route) => {
    const req = r.request();
    const mias = base.consultas.filter((c) => c.usuario_id === quien.id);
    if (req.method() === "HEAD") {
      const sinLeer = mias.filter((c) => c.de_admin && !c.leido_at).length;
      return r.fulfill({ status: 200, headers: { "content-range": `*/${sinLeer}` }, body: "" });
    }
    if (req.method() === "GET") return r.fulfill(json(mias));
    if (req.method() === "POST") {
      const cuerpo = JSON.parse(req.postData() || "{}") as Partial<Consulta>;
      base.consultas.push({
        id: `c${base.consultas.length + 1}`,
        usuario_id: String(cuerpo.usuario_id),
        de_admin: false,
        cuerpo: String(cuerpo.cuerpo),
        foto_paths: cuerpo.foto_paths ?? [],
        created_at: new Date().toISOString(),
        leido_at: null,
      });
      return r.fulfill({ status: 201, body: "" });
    }
    if (req.method() === "PATCH") {
      for (const c of mias) if (c.de_admin && !c.leido_at) c.leido_at = new Date().toISOString();
      return r.fulfill({ status: 204, body: "" });
    }
    return r.fulfill(json([]));
  });

  // La carpeta privada de fotos: subir, borrar, links firmados y la foto en sí.
  await page.route(/\/storage\/v1\/object\/(sign\/)?consultas-fotos(\/|$|\?)/, (r: Route) => {
    const req = r.request();
    const url = new URL(req.url());
    if (url.pathname.endsWith("/object/sign/consultas-fotos") && req.method() === "POST") {
      const { paths } = JSON.parse(req.postData() || "{}") as { paths: string[] };
      return r.fulfill(json(paths.map((p) => ({ path: p, signedURL: `/object/sign/consultas-fotos/${p}?token=t`, error: null }))));
    }
    if (url.pathname.includes("/object/sign/consultas-fotos/") && req.method() === "GET") {
      const path = decodeURIComponent(url.pathname.split("/object/sign/consultas-fotos/")[1]);
      const n = base.consultas.flatMap((c) => c.foto_paths).indexOf(path);
      return r.fulfill({ status: 200, contentType: "image/png", body: n % 2 === 0 ? FOTO_BRONCE : FOTO_GRIS });
    }
    if (req.method() === "POST") {
      const path = decodeURIComponent(url.pathname.split("/object/consultas-fotos/")[1]);
      base.subidas.push(path);
      return r.fulfill(json({ Key: `consultas-fotos/${path}`, Id: "x" }));
    }
    if (req.method() === "DELETE") {
      const { prefixes } = JSON.parse(req.postData() || "{}") as { prefixes: string[] };
      base.borradas.push(...prefixes);
      return r.fulfill(json([]));
    }
    return r.fulfill(json([]));
  });

  // HQ Metales: todas las consultas, con el nombre de quien escribe.
  await page.route("**/rest/v1/rpc/admin_listar_consultas", (r) =>
    r.fulfill(
      json(
        base.consultas.map((c) => ({
          ...c,
          usuario_nombre: c.usuario_id === PEPITO ? "pepito" : null,
          usuario_apellido: c.usuario_id === PEPITO ? "pérez" : null,
        }))
      )
    )
  );
  await page.route("**/rest/v1/rpc/admin_responder_consulta", (r) => {
    const args = JSON.parse(r.request().postData() || "{}") as { p_usuario: string; p_cuerpo: string; p_foto_paths: string[] };
    base.respuestasHQ.push(args);
    base.consultas.push({
      id: `c${base.consultas.length + 1}`,
      usuario_id: args.p_usuario,
      de_admin: true,
      cuerpo: args.p_cuerpo,
      foto_paths: args.p_foto_paths,
      created_at: new Date().toISOString(),
      leido_at: null,
    });
    return r.fulfill({ status: 204, body: "" });
  });
}

async function ingresar(page: Page, email: string, saludo: string) {
  await page.goto("/buscar");
  await page.getByRole("button", { name: "Ingresar" }).first().click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText(saludo)).toBeVisible();
}

async function irA(page: Page, celular: boolean, enlace: string) {
  if (celular) await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("link", { name: enlace, exact: true }).click();
  const cerrar = page.getByRole("button", { name: "Cerrar menú" });
  if (celular && (await cerrar.isVisible())) await cerrar.click();
}

async function capturar(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS;
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png` });
}

/** Que cada foto de la charla se vea de verdad (cargó la imagen, no "Foto no disponible"). */
async function fotosCargadas(page: Page, cantidad: number) {
  const fotos = page.getByRole("dialog").locator(".consulta-foto img");
  await expect(fotos).toHaveCount(cantidad);
  for (let i = 0; i < cantidad; i++) {
    await expect.poll(() => fotos.nth(i).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
}

for (const [ancho, alto, celular] of [
  [1366, 900, false],
  [390, 844, true],
] as const) {
  test.describe(`Contactá a un administrador (${ancho}px)`, () => {
    test.use({ viewport: { width: ancho, height: alto } });

    test("un miembro le escribe al administrador con 2 fotos, a su carpeta privada", async ({ page }) => {
      const base = crearBase();
      const errores = erroresDeConsola(page);
      await mockear(page, base, { id: PEPITO, email: "pepito@ejemplo.test", nombre: "pepito", apellido: "pérez", admin: false });
      await ingresar(page, "pepito@ejemplo.test", "Hola, Pepito");
      await irA(page, celular, "Mensajes");

      // Botón chico arriba a la derecha, aparte de la lista de conversaciones.
      const boton = page.locator(".mensajes-acciones .consulta-admin-btn");
      await expect(boton).toHaveText("Contactá a un administrador");
      await expect(page.locator(".conv-list .consulta-admin-btn")).toHaveCount(0);
      await capturar(page, `1-mensajes-${ancho}`);

      await boton.click();
      const ventana = page.getByRole("dialog");
      await expect(ventana).toContainText("Contanos tu consulta");
      await ventana.locator("#consultaFotos").setInputFiles([
        { name: "captura.png", mimeType: "image/png", buffer: FOTO_BRONCE },
        { name: "error.png", mimeType: "image/png", buffer: FOTO_GRIS },
      ]);
      await expect(ventana.getByAltText("Foto 2 elegida")).toBeVisible();
      // Con 2 fotos, ya no ofrece sumar más.
      await expect(ventana.getByText("Sumar otra foto")).toHaveCount(0);
      await ventana.getByLabel("Tu mensaje para el administrador").fill("No me deja subir la foto del anillo, me sale este error.");
      await capturar(page, `2-ventana-antes-de-enviar-${ancho}`);
      await ventana.getByRole("button", { name: "Enviar" }).click();

      await expect(page.getByText("¡Listo! Le llegó al equipo. Te respondemos por acá.")).toBeVisible();
      expect(base.consultas).toHaveLength(1);
      const [enviada] = base.consultas;
      expect(enviada.usuario_id).toBe(PEPITO);
      expect(enviada.cuerpo).toBe("No me deja subir la foto del anillo, me sale este error.");
      expect(enviada.foto_paths).toHaveLength(2);
      for (const p of enviada.foto_paths) expect(p).toMatch(new RegExp(`^${PEPITO}/[^/]+$`));
      expect([...base.subidas].sort()).toEqual([...enviada.foto_paths].sort());
      expect(base.borradas).toEqual([]);

      // La charla muestra el mensaje con sus fotos (link firmado).
      await expect(ventana.locator(".msg-bubble-mine")).toContainText("No me deja subir la foto del anillo");
      await fotosCargadas(page, 2);
      await capturar(page, `3-ventana-enviado-${ancho}`);

      // La foto se abre grande, encima de todo.
      await ventana.getByRole("button", { name: "Ver foto 1 de 2" }).click();
      await expect(page.locator(".lightbox img, [class*=lightbox] img").first()).toBeVisible();
      await capturar(page, `4-foto-grande-${ancho}`);
      await page.keyboard.press("Escape");

      expect(errores).toEqual([]);
    });

    test("HQ ve la consulta en Mensajes de la comunidad y contesta con foto", async ({ page }) => {
      const base = crearBase();
      base.consultas.push({
        id: "c1",
        usuario_id: PEPITO,
        de_admin: false,
        cuerpo: "No me deja subir la foto del anillo, me sale este error.",
        foto_paths: [`${PEPITO}/captura.png`],
        created_at: "2026-12-27T15:30:00Z",
        leido_at: null,
      });
      const errores = erroresDeConsola(page);
      await mockear(page, base, { id: ADMIN, email: "admin@ejemplo.test", nombre: "alan", apellido: "z", admin: true });
      await ingresar(page, "admin@ejemplo.test", "Hola, Alan");
      await irA(page, celular, "HQ Metales");

      await expect(page.getByText("1 consulta sin responder")).toBeVisible();
      const fila = page.locator("tr", { hasText: "Pepito Pérez → Administrador" });
      await expect(fila).toBeVisible();
      if (celular) await fila.locator(".admin-table-summary").click();
      await expect(fila.getByText("Sin responder")).toBeVisible();
      // Entera dentro de su celda, no cortada por el ancho de la columna.
      const celda = await fila.locator(".admin-table-cell-consulta").boundingBox();
      const etiqueta = await fila.getByText("Sin responder").boundingBox();
      expect(etiqueta!.x + etiqueta!.width).toBeLessThanOrEqual(celda!.x + celda!.width + 0.5);
      expect(etiqueta!.y + etiqueta!.height).toBeLessThanOrEqual(celda!.y + celda!.height + 0.5);
      await expect(fila).toContainText("· 1 foto");
      await fila.scrollIntoViewIfNeeded();
      await capturar(page, `5-hq-tabla-${ancho}`);

      await fila.getByText("Consulta al administrador").click();
      const ventana = page.getByRole("dialog");
      await expect(ventana).toContainText("Pepito Pérez ↔ Administrador");
      await fotosCargadas(page, 1);
      await ventana.locator("#respuestaConsultaFotos").setInputFiles([
        { name: "solucion.png", mimeType: "image/png", buffer: FOTO_GRIS },
      ]);
      await expect(ventana.getByAltText("Foto 1 elegida")).toBeVisible();
      await ventana.getByLabel("Respuesta para Pepito Pérez").fill("Hola Pepito, probá de nuevo: ya lo arreglamos.");
      await capturar(page, `6-hq-respuesta-${ancho}`);
      await ventana.getByRole("button", { name: "Responder" }).click();

      await expect(page.getByText("Respuesta enviada.")).toBeVisible();
      expect(base.respuestasHQ).toHaveLength(1);
      const [r] = base.respuestasHQ as { p_usuario: string; p_cuerpo: string; p_foto_paths: string[] }[];
      expect(r.p_usuario).toBe(PEPITO);
      expect(r.p_cuerpo).toBe("Hola Pepito, probá de nuevo: ya lo arreglamos.");
      expect(r.p_foto_paths).toHaveLength(1);
      // La foto de la respuesta va a la carpeta de Pepito (la única que él puede ver).
      expect(r.p_foto_paths[0]).toMatch(new RegExp(`^${PEPITO}/[^/]+$`));
      expect(base.subidas).toEqual(r.p_foto_paths);

      // La respuesta aparece en la charla, del lado del administrador.
      await expect(ventana.locator(".msg-bubble-mine")).toContainText("ya lo arreglamos");
      await fotosCargadas(page, 2);
      await capturar(page, `7-hq-respondido-${ancho}`);
      await ventana.getByRole("button", { name: "Cerrar" }).click();
      await expect(page.getByText("1 consulta sin responder")).toHaveCount(0);
      await expect(page.locator("tr", { hasText: "Administrador → Pepito Pérez" })).toBeVisible();
      expect(errores).toEqual([]);
    });

    test("al miembro le aparece la respuesta sin leer y, al abrirla, queda leída", async ({ page }) => {
      const base = crearBase();
      base.consultas.push(
        {
          id: "c1",
          usuario_id: PEPITO,
          de_admin: false,
          cuerpo: "No me deja subir la foto del anillo.",
          foto_paths: [],
          created_at: "2026-12-27T15:30:00Z",
          leido_at: null,
        },
        {
          id: "c2",
          usuario_id: PEPITO,
          de_admin: true,
          cuerpo: "Hola Pepito, probá de nuevo: ya lo arreglamos.",
          foto_paths: [`${PEPITO}/solucion.png`],
          created_at: "2026-12-27T16:00:00Z",
          leido_at: null,
        }
      );
      const errores = erroresDeConsola(page);
      await mockear(page, base, { id: PEPITO, email: "pepito@ejemplo.test", nombre: "pepito", apellido: "pérez", admin: false });
      await ingresar(page, "pepito@ejemplo.test", "Hola, Pepito");
      await irA(page, celular, "Mensajes");

      const fijo = page.locator(".mensajes-acciones .consulta-admin-btn");
      await expect(fijo).toContainText("Contactá a un administrador");
      await expect(fijo.locator(".nav-badge")).toHaveText("1");
      await expect(fijo).toHaveAccessibleName("Contactá a un administrador (1 respuesta sin leer)");
      await capturar(page, `8-mensajes-respuesta-sin-leer-${ancho}`);

      await fijo.click();
      const ventana = page.getByRole("dialog");
      await expect(ventana.locator(".msg-bubble-other")).toContainText("ya lo arreglamos");
      await fotosCargadas(page, 1);
      await expect.poll(() => base.consultas[1].leido_at).not.toBeNull();
      await ventana.getByRole("button", { name: "Cerrar" }).click();
      await expect(fijo.locator(".nav-badge")).toHaveCount(0);
      expect(errores).toEqual([]);
    });
  });
}
