import { test, expect, type Page } from "@playwright/test";
import { erroresDeConsola } from "./consola";

// Comunidad abierta (ver reglas.md): sin cuenta se ven los trabajos; publicar,
// escribir, dar me gusta y guardar piden registrarse. Toda llamada a Supabase
// se responde acá: ninguna sale a la base real.

const AUTOR = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const PUBLICACION = {
  id: "11111111-2222-4333-8444-555555555555",
  titulo: "anillo de plata cincelado",
  categoria: "Joyería",
  descripcion: "hecho a mano, a pedido",
  tipo: "ofrezco",
  created_at: "2026-12-01T12:00:00Z",
  autor_id: AUTOR,
  nombre: "ana",
  apellido: "g",
  provincia: "CABA",
  ciudad: null,
  foto_paths: [],
  likes_count: 3,
};

async function mockearSupabase(page: Page) {
  const pedidos: string[] = [];
  page.on("request", (req) => {
    if (/\/(rest|auth|storage)\/v1\//.test(req.url())) pedidos.push(req.method() + " " + req.url());
  });
  // Primero lo genérico: cualquier cosa no prevista responde vacío.
  await page.route(/\/(rest|auth|storage)\/v1\//, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  await page.route("**/rest/v1/rpc/contar_miembros", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "306" })
  );
  await page.route("**/rest/v1/comunidad_publicaciones_publica?**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([PUBLICACION]) })
  );
  await page.route("**/rest/v1/perfil_publico_publica?**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: AUTOR, nombre: "ana", apellido: "g", provincia: "CABA", ciudad: null, descripcion: "Orfebre.", created_at: "2026-01-01" },
      ]),
    })
  );
  return pedidos;
}

test.describe("Comunidad abierta", () => {
  test("desde la portada se llega a los trabajos sin cuenta, leyendo solo la vista pública", async ({ page }) => {
    const pedidos = await mockearSupabase(page);
    const errores = erroresDeConsola(page);
    await page.goto("/");
    await page.getByRole("link", { name: "Ver los trabajos de la comunidad" }).click();
    await expect(page).toHaveURL(/\/buscar$/);
    await expect(page.getByText("Anillo de plata cincelado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Sumate/ })).toBeVisible();
    expect(pedidos.some((p) => p.includes("/rest/v1/comunidad_publicaciones_publica?"))).toBe(true);
    expect(pedidos.some((p) => p.includes("/rest/v1/comunidad_publicaciones?"))).toBe(false);
    expect(pedidos.some((p) => p.includes("/rest/v1/mensajes"))).toBe(false);
    expect(errores).toEqual([]);
  });

  test("sin cuenta, los buscadores no indexan los trabajos y el pie abre los Términos", async ({ page }) => {
    await mockearSupabase(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /artesanos y oficios del metal/i })).toBeVisible();
    await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);
    await page.getByRole("link", { name: "Ver los trabajos de la comunidad" }).click();
    await expect(page.getByText("Anillo de plata cincelado")).toBeVisible();
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", "noindex, noimageindex");
    await page.getByRole("contentinfo").getByRole("button", { name: "Términos y Condiciones" }).click();
    await expect(page.getByRole("dialog", { name: "Términos y Condiciones" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("me gusta, guardar y mensaje piden sumarse, sin escribir nada en la base", async ({ page }) => {
    const pedidos = await mockearSupabase(page);
    await page.goto("/buscar");
    await expect(page.getByText("Anillo de plata cincelado")).toBeVisible();

    await page.getByRole("button", { name: /me gusta/i }).click();
    await expect(page.getByText("Para dar me gusta, necesitás una cuenta. Registrarte es gratis.")).toBeVisible();
    await page.getByRole("button", { name: "Cerrar" }).click();

    await page.getByTitle("Guardar publicación").click();
    await expect(page.getByText(/Para guardar publicaciones, necesitás una cuenta/)).toBeVisible();
    await page.getByRole("button", { name: "Cerrar" }).click();

    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(page.getByText(/Para escribirle a alguien de la comunidad, necesitás una cuenta y completar tu perfil con tu DNI/)).toBeVisible();
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await expect(page.getByRole("heading", { name: "Crear mi cuenta" })).toBeVisible();

    expect(pedidos.filter((p) => !p.startsWith("GET "))).toEqual([]);
  });

  test("el nombre del autor lleva a su perfil público, también sin cuenta", async ({ page }) => {
    await mockearSupabase(page);
    await page.goto("/buscar");
    await page.getByRole("link", { name: "Ana G." }).click();
    await expect(page).toHaveURL(new RegExp(`/perfil/${AUTOR}$`));
    await expect(page.getByRole("heading", { name: "Ana G." })).toBeVisible();
    await expect(page.getByText("Orfebre.")).toBeVisible();
  });

  test("sin cuenta, Mensajes, Favoritos y Mi perfil siguen mandando a la portada", async ({ page }) => {
    await mockearSupabase(page);
    for (const ruta of ["/mensajes", "/guardados", "/publicaciones", "/perfil", "/admin/estadisticas"]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: /artesanos y oficios del metal/i }), ruta).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
    }
  });

  test("en el celular nada se sale de la pantalla (portada y buscador)", async ({ page }) => {
    await mockearSupabase(page);
    for (const ancho of [320, 360, 390]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      for (const ruta of ["/", "/buscar"]) {
        await page.goto(ruta);
        await page.waitForLoadState("networkidle");
        const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(desborde, `${ruta} a ${ancho}px`).toBeLessThanOrEqual(0);
      }
      await expect(page.getByRole("button", { name: /Sumate/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
    }
  });
  test("el encabezado de visitante queda en una sola fila y el lema nunca se pisa con los botones", async ({ page }) => {
    await mockearSupabase(page);
    for (const ancho of [400, 481, 500, 535, 560, 600, 821, 900, 1015, 1060, 1100, 1280]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.goto("/buscar");
      await expect(page.getByText("Anillo de plata cincelado")).toBeVisible();
      const medidas = await page.evaluate(() => {
        const header = document.querySelector(".app-topbar-visitante") as HTMLElement;
        const slogan = header.querySelector(".app-slogan") as HTMLElement | null;
        const acciones = header.querySelector(".app-topbar-actions") as HTMLElement;
        const logo = header.querySelector(".logo") as HTMLElement;
        const s = slogan && getComputedStyle(slogan).display !== "none" ? slogan.getBoundingClientRect() : null;
        const a = acciones.getBoundingClientRect();
        const l = logo.getBoundingClientRect();
        return {
          alto: header.getBoundingClientRect().height,
          pisaBotones: s ? s.right > a.left : false,
          pisaLogo: s ? s.left < l.right : false,
        };
      });
      expect(medidas.alto, `alto a ${ancho}px`).toBeLessThan(80);
      expect(medidas.pisaBotones, `lema contra los botones a ${ancho}px`).toBe(false);
      expect(medidas.pisaLogo, `lema contra el logo a ${ancho}px`).toBe(false);
    }
  });
});
