import { test, expect, type Page } from "@playwright/test";
import { erroresDeConsola } from "./consola";

// Campanita de avisos de me gusta (ver reglas.md, "Avisos de me gusta
// (campanita)"). Toda llamada a Supabase se responde acá: ninguna sale a la
// base real. Con CAPTURAS=<carpeta> guarda capturas para revisar el diseño.

const ANA = "5b1c2d3e-4f50-4617-8a9b-0c1d2e3f4a5c";

function b64url(o: unknown) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
const EXP = Math.floor(Date.now() / 1000) + 3600;
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

function diaArgentina(haceDias: number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() - haceDias * 24 * 60 * 60 * 1000));
}
const HOY = diaArgentina(0);
const AYER = diaArgentina(1);
const HACE_4 = diaArgentina(4);

interface Renglon {
  publicacion_id: string;
  titulo: string;
  dia: string;
  cantidad: number;
  nuevos: number;
  ultimo_at: string;
}

function renglonesDePrueba(): Renglon[] {
  return [
    { publicacion_id: "p1", titulo: "anillo de plata con piedra", dia: HOY, cantidad: 2, nuevos: 2, ultimo_at: `${HOY}T18:30:00.123456+00:00` },
    { publicacion_id: "p2", titulo: "mate de alpaca cincelado.", dia: AYER, cantidad: 3, nuevos: 1, ultimo_at: `${AYER}T21:10:00.5+00:00` },
    { publicacion_id: "p3", titulo: "aros de cobre martillado", dia: HACE_4, cantidad: 4, nuevos: 0, ultimo_at: `${HACE_4}T14:00:00+00:00` },
  ];
}

async function mockear(page: Page, base: { renglones: Renglon[]; marcados: (string | null)[] }, nombre = "ana") {
  const JWT = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: ANA, role: "authenticated", aud: "authenticated", exp: EXP })}.firma`;
  const USER = {
    id: ANA,
    aud: "authenticated",
    role: "authenticated",
    email: "ana@ejemplo.test",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  await page.route(/\/(rest|auth|storage|functions)\/v1\//, (r) => r.fulfill({ ...json([]), headers: { "content-range": "0-0/0" } }));
  await page.route("**/auth/v1/token?grant_type=password", (r) =>
    r.fulfill(json({ access_token: JWT, token_type: "bearer", expires_in: 3600, expires_at: EXP, refresh_token: "r", user: USER }))
  );
  await page.route("**/auth/v1/user", (r) => r.fulfill(json(USER)));
  await page.route("**/rest/v1/profiles?**", (r) =>
    r.fulfill(
      json(
        r.request().method() === "GET"
          ? [
              {
                id: ANA,
                nombre,
                apellido: "gómez",
                dni: "1",
                cuit: null,
                email: "ana@ejemplo.test",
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
              },
            ]
          : []
      )
    )
  );
  await page.route("**/rest/v1/rpc/es_super_admin", (r) => r.fulfill(json(false)));
  await page.route("**/rest/v1/rpc/mis_avisos_me_gusta", (r) => r.fulfill(json(base.renglones)));
  await page.route("**/rest/v1/rpc/marcar_avisos_me_gusta_vistos", (r) => {
    const { p_hasta } = JSON.parse(r.request().postData() || "{}") as { p_hasta: string | null };
    base.marcados.push(p_hasta);
    const hasta = p_hasta ?? "9999";
    base.renglones = base.renglones.map((x) => (x.ultimo_at <= hasta ? { ...x, nuevos: 0 } : x));
    return r.fulfill({ status: 204, body: "" });
  });
}

async function ingresar(page: Page, saludo = "Hola, Ana") {
  await page.goto("/buscar");
  await page.getByRole("button", { name: "Ingresar" }).first().click();
  await page.getByLabel("Email").fill("ana@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText(saludo)).toBeVisible();
}

async function capturar(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS;
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png` });
}

/** Nada se sale de la pantalla a lo ancho, y el panel entra entero. */
async function sinDesbordes(page: Page) {
  const { scroll, ancho } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ancho: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(ancho);
  const abierto = (await page.locator(".avisos-panel").count()) > 0;
  const panel = abierto ? await page.locator(".avisos-panel").boundingBox() : null;
  if (panel) {
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(ancho + 0.5);
  }
}

for (const [ancho, alto] of [
  [1366, 900],
  [390, 844],
] as const) {
  test.describe(`Campanita de me gusta (${ancho}px)`, () => {
    test.use({ viewport: { width: ancho, height: alto } });

    test("avisa cuántos me gusta nuevos hay, los lista sin decir quién y al abrir los marca como vistos", async ({ page }) => {
      const base = { renglones: renglonesDePrueba(), marcados: [] as (string | null)[] };
      const errores = erroresDeConsola(page);
      await mockear(page, base);
      await ingresar(page);

      const campana = page.getByRole("button", { name: "Avisos: 3 me gusta nuevos" });
      await expect(campana).toBeVisible();
      await expect(campana.locator(".avisos-campana-numero")).toHaveText("3");
      await sinDesbordes(page);
      await capturar(page, `1-campana-con-numero-${ancho}`);

      await campana.click();
      const panel = page.getByRole("dialog", { name: "Avisos" });
      await expect(panel).toBeVisible();
      const items = panel.getByRole("listitem");
      await expect(items).toHaveCount(3);
      await expect(items.nth(0)).toContainText("Tu publicación Anillo de plata con piedra recibió 2 me gusta nuevos");
      await expect(items.nth(0)).toContainText("hoy");
      await expect(items.nth(1)).toContainText("Tu publicación Mate de alpaca cincelado recibió 3 me gusta, 1 nuevo");
      await expect(items.nth(1)).toContainText("ayer");
      await expect(items.nth(2)).toContainText("Tu publicación Aros de cobre martillado recibió 4 me gusta");
      await expect(items.nth(2)).toContainText(`${HACE_4.slice(8, 10)}/${HACE_4.slice(5, 7)}`);

      // Marcó hasta el último me gusta mostrado, tal cual vino (con microsegundos).
      await expect.poll(() => base.marcados).toEqual([`${HOY}T18:30:00.123456+00:00`]);
      // El número se fue; lo nuevo sigue resaltado mientras el panel está abierto.
      await expect(page.getByRole("button", { name: "Avisos", exact: true })).toBeVisible();
      await expect(page.locator(".avisos-campana-numero")).toHaveCount(0);
      await expect(items.nth(0)).toHaveClass(/is-nuevo/);
      await expect(items.nth(2)).not.toHaveClass(/is-nuevo/);
      await sinDesbordes(page);
      await capturar(page, `2-panel-abierto-${ancho}`);

      // Tocar un aviso lleva a Mis publicaciones y cierra el panel.
      await items.nth(1).getByRole("link").click();
      await expect(page).toHaveURL(/\/publicaciones$/);
      // "Mis publicaciones" se carga aparte: hasta que aparece, la página no
      // cambió del todo (y al cambiar, la campanita se cierra).
      await expect(page.getByRole("heading", { name: "Mis publicaciones" })).toBeVisible();
      await expect(panel).toHaveCount(0);

      // Al volver a abrir, ya nada es nuevo.
      await page.getByRole("button", { name: "Avisos", exact: true }).click();
      await expect(panel.getByRole("listitem").nth(0)).toContainText("recibió 2 me gusta");
      await expect(panel.getByRole("listitem").nth(0)).not.toContainText("nuevo");
      await capturar(page, `3-panel-ya-visto-${ancho}`);
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);

      expect(errores).toEqual([]);
    });

    test("sin me gusta en el último mes: la campanita sola y un mensaje que lo explica", async ({ page }) => {
      const base = { renglones: [] as Renglon[], marcados: [] as (string | null)[] };
      const errores = erroresDeConsola(page);
      await mockear(page, base);
      await ingresar(page);

      const campana = page.getByRole("button", { name: "Avisos", exact: true });
      await expect(campana).toBeVisible();
      await expect(page.locator(".avisos-campana-numero")).toHaveCount(0);
      await campana.click();
      await expect(page.getByRole("dialog", { name: "Avisos" })).toContainText(
        "Todavía no tenés avisos. Cuando alguien le ponga me gusta a una de tus publicaciones, te vas a enterar acá."
      );
      await sinDesbordes(page);
      await capturar(page, `4-panel-vacio-${ancho}`);
      expect(base.marcados).toEqual([]);
      expect(errores).toEqual([]);
    });
  });
}

// La barra de arriba ya se desbordó una vez en celulares angostos (ver
// reglas.md, "barra superior de la app logueada desbordaba"): con la
// campanita y un nombre largo, todo tiene que seguir entrando.
test("celulares angostos con un nombre largo: la campanita y el menú quedan a la vista", async ({ page }) => {
  const base = { renglones: renglonesDePrueba(), marcados: [] as (string | null)[] };
  await page.setViewportSize({ width: 390, height: 844 });
  await mockear(page, base, "maximiliano");
  await ingresar(page, "Hola, Maximiliano");
  for (const ancho of [320, 360, 375, 390, 412, 414]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    const campana = page.getByRole("button", { name: /^Avisos/ });
    const menu = page.getByRole("button", { name: "Abrir menú" });
    for (const boton of [campana, menu]) {
      const caja = await boton.boundingBox();
      expect(caja, `${ancho}px`).not.toBeNull();
      expect(caja!.x, `${ancho}px`).toBeGreaterThanOrEqual(0);
      expect(caja!.x + caja!.width, `${ancho}px`).toBeLessThanOrEqual(ancho + 0.5);
    }
    await sinDesbordes(page);
    await capturar(page, `5-angosto-${ancho}`);
  }
  // Abierta en el más angosto, el panel entra entero.
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole("button", { name: /^Avisos/ }).click();
  await expect(page.getByRole("dialog", { name: "Avisos" })).toBeVisible();
  await sinDesbordes(page);
  await capturar(page, "6-angosto-320-abierto");
});
