import { test, expect } from "@playwright/test";
import { erroresDeConsola } from "./consola";

test.describe("Página pública", () => {
  // Ninguna llamada sale a la base real: lo no previsto responde vacío y el
  // conteo de miembros (contar_miembros, que la portada pide al cargar)
  // responde 42. Antes, varios de estos tests le pedían el conteo a la base
  // de producción; y en CI, sin un proyecto real de Supabase, esa llamada
  // fallaba con timing no determinístico (Chrome loguea el fallo de red como
  // "error" de consola a veces antes y a veces después del assert).
  test.beforeEach(async ({ page }) => {
    await page.route(/\/(rest|auth|storage|functions)\/v1\//, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "[]" })
    );
    await page.route("**/rest/v1/rpc/contar_miembros", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "42" })
    );
  });

  test("no muestra ningún error de consola al cargar", async ({ page }) => {
    const errors = erroresDeConsola(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /artesanos y oficios del metal/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("abre el modal de login al clickear Ingresar", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.getByRole("heading", { name: "Ingresar" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    // exact: el botón del ojito se llama "Mostrar contraseña" y también matchearía.
    await expect(page.getByLabel("Contraseña", { exact: true })).toBeVisible();
  });

  test("abre el modal de registro desde Sumate gratis", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sumate gratis", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Crear mi cuenta" })).toBeVisible();
  });

  test("muestra el contador real de miembros (sin animación si se pide reducir movimiento)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByText("42 personas ya forman parte de la comunidad")).toBeAttached();
    await expect(page.locator(".fj-count-num")).toHaveText("42");
  });

  test("en el celular el menú se abre con el botón e Ingresar queda a la vista", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const comoFunciona = page.getByRole("link", { name: "Cómo funciona" });
    await expect(comoFunciona).toBeHidden();
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await expect(comoFunciona).toBeVisible();
    // La sesión no persiste: Ingresar tiene que estar a un toque en el encabezado.
    await page.getByRole("banner").getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Ingresar" })).toBeVisible();
  });

  test("desde login se puede ir a 'olvidé mi contraseña'", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
    await expect(page.getByRole("heading", { name: "Recuperar contraseña" })).toBeVisible();
  });

  test("valida el formulario de login antes de enviarlo", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
    await expect(page.getByText("Ingresá un email válido")).toBeVisible();
  });

  test("el login se cierra con Escape y el foco vuelve a Ingresar", async ({ page }) => {
    await page.goto("/");
    const ingresar = page.getByRole("button", { name: "Ingresar" }).first();
    await ingresar.click();
    await expect(page.getByRole("dialog", { name: "Ingresar" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(ingresar).toBeFocused();
  });
});
