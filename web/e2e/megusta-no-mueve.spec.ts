import { test, expect, type Page } from "@playwright/test";

// Dar me gusta en "Buscar en la comunidad" no puede mover la publicación de
// lugar (ver reglas.md, "Orden del feed"): el 29/12/2026 Alan tocó el
// corazón y la publicación "desapareció" — el me gusta cambiaba su puntaje
// en el sorteo y la lista se reordenaba en el momento. Ese mismo día, en el
// perfil público de una persona, el corazón se pintaba pero el número no
// subía hasta recargar. Toda llamada a Supabase se responde acá: ninguna sale
// a la base real.

const ANA = "5b1c2d3e-4f50-4617-8a9b-0c1d2e3f4a5c";
const AUTOR = "9a9a9a9a-9a9a-4a9a-8a9a-9a9a9a9a9a9a";

function b64url(o: unknown) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
const EXP = Math.floor(Date.now() / 1000) + 3600;
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

// Todas de hace 10 días: van al sorteo ponderado por me gusta (las de las
// últimas 24 h van primero por fecha y no se mueven con los me gusta).
const HACE_10 = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
const PUBLICACIONES = Array.from({ length: 30 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  titulo: `trabajo número ${i + 1}`,
  categoria: "Platería",
  descripcion: null,
  tipo: "ofrezco",
  created_at: HACE_10,
  autor_id: AUTOR,
  nombre: "cabiria",
  apellido: "pérez",
  provincia: "CABA",
  ciudad: null,
  foto_paths: [],
  likes_count: i % 4,
}));

async function mockear(page: Page, likes: string[]) {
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
                nombre: "ana",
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
  await page.route("**/rest/v1/comunidad_publicaciones?**", (r) => r.fulfill(json(PUBLICACIONES)));
  await page.route("**/rest/v1/perfil_publico?**", (r) =>
    r.fulfill(
      json([{ id: AUTOR, nombre: "cabiria", apellido: "pérez", provincia: "CABA", ciudad: null, descripcion: null, created_at: "2026-01-01T00:00:00Z" }])
    )
  );
  await page.route("**/rest/v1/publicacion_likes?**", (r) => {
    const metodo = r.request().method();
    if (metodo === "GET") return r.fulfill(json(likes.map((publicacion_id) => ({ publicacion_id }))));
    return r.fulfill({ status: metodo === "POST" ? 201 : 204, body: "" });
  });
}

async function ingresar(page: Page) {
  await page.goto("/buscar");
  await page.getByRole("button", { name: "Ingresar" }).first().click();
  await page.getByLabel("Email").fill("ana@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText("Hola, Ana")).toBeVisible();
  await expect(page.locator(".card-name").first()).toBeVisible();
}

const ordenEnPantalla = (page: Page) => page.locator(".card-name").allTextContents();
/** Al bajar, el scroll infinito suma más trabajos al final: lo que importa es
 * que los que ya estaban sigan en el mismo lugar. */
async function mismosLugares(page: Page, antes: string[]) {
  expect((await ordenEnPantalla(page)).slice(0, antes.length)).toEqual(antes);
}

for (const [ancho, alto] of [
  [1366, 900],
  [390, 844],
] as const) {
  test.describe(`Me gusta en Buscar (${ancho}px)`, () => {
    test.use({ viewport: { width: ancho, height: alto } });

    test("dar y sacar me gusta no mueve ninguna publicación de lugar", async ({ page }) => {
      await mockear(page, []);
      await ingresar(page);
      const antes = (await ordenEnPantalla(page)).slice(0, 10);
      expect(antes.length).toBe(10);

      for (let i = 0; i < antes.length; i++) {
        const boton = page.locator(".card").filter({ has: page.getByText(antes[i], { exact: true }) }).locator(".like-btn");
        const numero = Number(await boton.innerText().then((t) => t.replace(/\D/g, "")));
        await boton.click();
        await expect(boton).toHaveAttribute("aria-pressed", "true");
        await expect(boton).toContainText(String(numero + 1));
        await mismosLugares(page, antes);
      }
      for (let i = 0; i < antes.length; i++) {
        const boton = page.locator(".card").filter({ has: page.getByText(antes[i], { exact: true }) }).locator(".like-btn");
        await boton.click();
        await expect(boton).toHaveAttribute("aria-pressed", "false");
        await mismosLugares(page, antes);
      }
    });

    test("en el perfil de una persona, el número de me gusta sube y baja al instante", async ({ page }) => {
      await mockear(page, []);
      await ingresar(page);
      const primera = page.locator(".card").first();
      const titulo = (await primera.locator(".card-name").innerText()).trim();
      await primera.locator(`a[href="/perfil/${AUTOR}"]`).click();
      await expect(page.getByRole("heading", { level: 2, name: /Cabiria/ })).toBeVisible();

      const boton = page.locator(".card").filter({ has: page.getByText(titulo, { exact: true }) }).locator(".like-btn");
      const numero = Number((await boton.innerText()).replace(/\D/g, ""));
      await boton.click();
      await expect(boton).toHaveAttribute("aria-pressed", "true");
      await expect(boton).toContainText(String(numero + 1));
      await boton.click();
      await expect(boton).toHaveAttribute("aria-pressed", "false");
      await expect(boton).toContainText(String(numero));
      await boton.click();
      await expect(boton).toContainText(String(numero + 1));

      // Al volver a los trabajos, la misma publicación muestra el mismo número.
      await page.getByRole("button", { name: /Volver a los trabajos/ }).click();
      const enBuscar = page.locator(".card").filter({ has: page.getByText(titulo, { exact: true }) }).locator(".like-btn");
      await expect(enBuscar).toHaveAttribute("aria-pressed", "true");
      await expect(enBuscar).toContainText(String(numero + 1));
    });
  });
}
