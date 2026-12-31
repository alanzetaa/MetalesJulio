import { test, expect, type Page } from "@playwright/test";
import { CATEGORIES } from "../src/constants/categories";

// Rubros nuevos (31/12/2026, ver reglas.md, "Rubros nuevos"): con nombres
// largos como "Mates, bombillas y accesorios", la etiqueta del rubro no se
// podía partir en dos renglones y empujaba el corazón y el botón de guardar
// afuera de la tarjeta (se vio en el sitio en vivo, en computadora). Esta
// prueba recorre todos los rubros en muchos anchos de pantalla. Toda llamada
// a Supabase se responde acá: ninguna sale a la base real.

const AUTOR = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const HACE_10 = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
const PUBLICACIONES = CATEGORIES.flatMap((categoria, i) =>
  (["ofrezco", "busco"] as const).map((tipo, j) => ({
    id: `00000000-0000-4000-8000-${String(i * 2 + j + 1).padStart(12, "0")}`,
    titulo: `trabajo de ${categoria.toLowerCase()}`,
    categoria,
    descripcion: "Descripción de prueba.",
    tipo,
    created_at: HACE_10,
    autor_id: AUTOR,
    nombre: "ana",
    apellido: "g",
    provincia: "CABA",
    ciudad: null,
    foto_paths: [],
    likes_count: 128,
  }))
);

async function mockear(page: Page) {
  await page.route(/\/(rest|auth|storage|functions)\/v1\//, (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  await page.route("**/rest/v1/comunidad_publicaciones_publica?**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PUBLICACIONES) })
  );
}

/** Ningún botón de la tarjeta se sale de ella, y nada se sale de la pantalla. */
async function botonesAdentro(page: Page) {
  const fuera = await page.evaluate(() => {
    const problemas: string[] = [];
    for (const card of Array.from(document.querySelectorAll<HTMLElement>(".card"))) {
      const c = card.getBoundingClientRect();
      for (const sel of [".like-btn", ".save-btn", ".badge-link", ".badge-tipo"]) {
        const el = card.querySelector<HTMLElement>(sel);
        if (!el) continue;
        const b = el.getBoundingClientRect();
        if (b.right > c.right + 0.5 || b.left < c.left - 0.5) {
          problemas.push(`${card.querySelector(".badge-link")?.textContent} → ${sel}`);
        }
      }
      // El corazón y el rubro no se pisan.
      const like = card.querySelector<HTMLElement>(".card-top-actions")?.getBoundingClientRect();
      const rubro = card.querySelector<HTMLElement>(".badge-link")?.getBoundingClientRect();
      if (like && rubro && rubro.right > like.left + 0.5 && rubro.top < like.bottom && rubro.bottom > like.top) {
        problemas.push(`${card.querySelector(".badge-link")?.textContent} → el rubro pisa los botones`);
      }
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problemas.push("la página se sale a lo ancho");
    return problemas;
  });
  expect(fuera).toEqual([]);
}

test("con todos los rubros, el corazón y el botón de guardar quedan adentro de la tarjeta en cualquier ancho", async ({ page }) => {
  test.setTimeout(120_000);
  await mockear(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/buscar");
  await expect(page.locator(".card").first()).toBeVisible();
  for (const ancho of [320, 360, 375, 390, 414, 480, 600, 700, 768, 820, 900, 1024, 1100, 1180, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    // Que se vean todas (el feed carga de a 10 al bajar).
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
    }
    await expect(page.locator(".card")).toHaveCount(PUBLICACIONES.length);
    await test.step(`${ancho}px`, () => botonesAdentro(page));
    if (process.env.CAPTURAS && [320, 390, 1024, 1366].includes(ancho)) {
      await page.locator(".card", { hasText: "Mates, bombillas y accesorios" }).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.CAPTURAS}/rubros-${ancho}.png` });
    }
  }
});
