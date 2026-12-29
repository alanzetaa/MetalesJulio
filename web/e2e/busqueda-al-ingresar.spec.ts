import { test, expect, type Page } from "@playwright/test";

// El visitante que buscaba algo e ingresa para escribir vuelve con la misma
// búsqueda (al ingresar, el buscador se arma de nuevo).
function b64url(o: unknown) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
const YO = "9a9a9a9a-1111-4222-8333-444444444444";
const EXP = Math.floor(Date.now() / 1000) + 3600;
const JWT = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: YO, role: "authenticated", aud: "authenticated", exp: EXP })}.firma`;
const USER = { id: YO, aud: "authenticated", role: "authenticated", email: "beto@ejemplo.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const PERFIL = {
  id: YO, nombre: "beto", apellido: "p", dni: "30111222", cuit: null, email: "beto@ejemplo.test", ubicacion: null,
  ciudad: "Rosario, Santa Fe", provincia: "Santa Fe", descripcion: null, whatsapp: null, instagram: null, contacto_email: null,
  suspendido_hasta: null, notificar_mensajes: true, terminos_version_aceptada: 2, terminos_aceptados_at: "2026-12-20T00:00:00Z",
  ultima_actividad: null, created_at: "2026-01-01T00:00:00Z",
};
const PUBS = Array.from({ length: 12 }, (_, i) => ({
  id: `11111111-2222-4333-8444-${String(i).padStart(12, "0")}`,
  titulo: i === 7 ? "anillo de plata cincelado" : `trabajo numero ${i}`,
  categoria: "Joyería",
  descripcion: "hecho a mano",
  tipo: "ofrezco",
  created_at: "2026-11-01T12:00:00Z",
  autor_id: `3f2a1b4c-5d6e-4f70-8a9b-0000000000${String(i).padStart(2, "0")}`,
  nombre: "ana", apellido: "g", provincia: "CABA", ciudad: null, foto_paths: [], likes_count: i,
}));

async function mockear(page: Page, pubs: unknown[] = PUBS) {
  const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route(/supabase\.co|nominatim\.openstreetmap\.org/, (r) => r.fulfill({ ...json([]), headers: { "content-range": "0-0/0" } }));
  const sesion = { access_token: JWT, token_type: "bearer", expires_in: 3600, expires_at: EXP, refresh_token: "r", user: USER };
  await page.route("**/auth/v1/token?grant_type=password", (r) => r.fulfill(json(sesion)));
  await page.route("**/auth/v1/user", (r) => r.fulfill(json(USER)));
  await page.route("**/rest/v1/profiles?**", (r) => r.fulfill(json(r.request().method() === "GET" ? [PERFIL] : [])));
  await page.route("**/rest/v1/rpc/es_super_admin", (r) => r.fulfill(json(false)));
  for (const vista of ["comunidad_publicaciones", "comunidad_publicaciones_publica"]) {
    await page.route(`**/rest/v1/${vista}?**`, (r) => r.fulfill(json(pubs)));
  }
  // Como la base: solo existe el perfil de quien tiene alguna publicación.
  await page.route("**/rest/v1/perfil_publico?**", (r) => {
    const id = new URL(r.request().url()).searchParams.get("id")?.replace(/^eq\./, "");
    const pub = (pubs as Array<{ autor_id: string; nombre: string; apellido: string }>).find((p) => p.autor_id === id);
    return r.fulfill(json(pub ? [{ id, nombre: pub.nombre, apellido: pub.apellido, provincia: "CABA", ciudad: null, descripcion: null, created_at: "2026-01-01T00:00:00Z" }] : []));
  });
}

test("la búsqueda del visitante después de ingresar por email", async ({ page }) => {
  await mockear(page);
  await page.goto("/buscar");
  await page.getByLabel("¿Qué estás buscando?").fill("cincelado");
  await expect(page.locator(".card")).toHaveCount(1);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await page.getByLabel("Email").fill("beto@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText("Hola, Beto")).toBeVisible();
  await expect(page).toHaveURL(/\/buscar$/);
  const valor = await page.getByLabel("¿Qué estás buscando?").inputValue();
  expect(valor, "la búsqueda del visitante se conserva").toBe("cincelado");
  await expect(page.locator(".card")).toHaveCount(1);
});

// El visitante que tocó "Enviar mensaje" e ingresó: se le abre ese mensaje
// solo (al ingresar el feed se vuelve a mezclar y le costaría encontrarlo).
const MATE = "11111111-2222-4333-8444-0000000000aa";
function tresPubs(autorMate: string) {
  return [
    { ...PUBS[0], id: "11111111-2222-4333-8444-0000000000a1", titulo: "anillo de plata", likes_count: 3 },
    { ...PUBS[1], id: MATE, titulo: "mate de alpaca", autor_id: autorMate, nombre: "carla", apellido: "m" },
    { ...PUBS[2], id: "11111111-2222-4333-8444-0000000000a3", titulo: "cuchillo criollo" },
  ];
}
const OTRA = "3f2a1b4c-5d6e-4f70-8a9b-0000000000cc";

async function ingresarDesdeElAviso(page: Page) {
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await page.getByLabel("Email").fill("beto@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText("Hola, Beto")).toBeVisible();
}

test("al ingresar se abre el mensaje que el visitante quería mandar (sin haber buscado nada)", async ({ page }) => {
  await mockear(page, tresPubs(OTRA));
  await page.goto("/buscar");
  await page.locator(".card", { hasText: "Mate de alpaca" }).getByRole("button", { name: "Enviar mensaje" }).click();
  await ingresarDesdeElAviso(page);
  await expect(page).toHaveURL(/\/buscar$/);
  const ventana = page.locator(".modal", { hasText: "Sobre:" });
  await expect(ventana).toBeVisible();
  await expect(ventana.getByRole("button", { name: "Mate de alpaca" })).toBeVisible();
  await expect(ventana.getByRole("button", { name: "Carla M." })).toBeVisible();
  // Se abre una sola vez: al cerrarla no vuelve a aparecer.
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
  await expect(page.locator(".card")).toHaveCount(3);
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
});

test("no se abre el mensaje si la publicación resulta ser de quien ingresó", async ({ page }) => {
  await mockear(page, tresPubs(YO));
  await page.goto("/buscar");
  await page.locator(".card", { hasText: "Mate de alpaca" }).getByRole("button", { name: "Enviar mensaje" }).click();
  await ingresarDesdeElAviso(page);
  // Las propias no aparecen en el buscador: quedan las otras dos y ninguna ventana.
  await expect(page.locator(".card")).toHaveCount(2);
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
});

test("si después de tocar Mensaje intentó otra cosa, al ingresar no se abre el mensaje viejo", async ({ page }) => {
  await mockear(page, tresPubs(OTRA));
  await page.goto("/buscar");
  await page.locator(".card", { hasText: "Mate de alpaca" }).getByRole("button", { name: "Enviar mensaje" }).click();
  await page.locator(".modal").getByRole("button", { name: "Cerrar" }).click();
  await page.locator(".card", { hasText: "Anillo de plata" }).getByRole("button", { name: /Me gusta/ }).click();
  await ingresarDesdeElAviso(page);
  await expect(page.locator(".card")).toHaveCount(3);
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
});

test("quien todavía no tenía perfil: lo completa y al volver se le abre el mensaje", async ({ page }) => {
  await mockear(page, tresPubs(OTRA));
  // Cuenta sin perfil hasta que guarda "Mi perfil".
  let guardado = false;
  await page.route("**/rest/v1/profiles?**", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(guardado ? [PERFIL] : []) });
    guardado = true;
    return r.fulfill({ status: 201, contentType: "application/json", body: "[]" });
  });
  await page.route(/nominatim\.openstreetmap\.org\/search/, (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ display_name: "Rosario, Santa Fe, Argentina", address: { city: "Rosario", state: "Santa Fe" } }]),
    })
  );
  await page.goto("/buscar");
  await page.locator(".card", { hasText: "Mate de alpaca" }).getByRole("button", { name: "Enviar mensaje" }).click();
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await page.getByLabel("Email").fill("beto@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  // Sin perfil va primero a completarlo.
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
  await page.getByLabel("Nombre *").fill("Beto");
  await page.getByLabel("Apellido *").fill("Pérez");
  await page.getByLabel("DNI *").fill("30111222");
  await page.getByLabel("Ciudad *").fill("Rosa");
  await page.getByRole("button", { name: /^Rosario/ }).click();
  await page.getByRole("checkbox", { name: /acepto los términos/i }).check();
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  // Vuelve al buscador y se abre el mensaje que quería mandar.
  await expect(page).toHaveURL(/\/buscar$/);
  const ventana = page.locator(".modal", { hasText: "Sobre:" });
  await expect(ventana).toBeVisible();
  await expect(ventana.getByRole("button", { name: "Mate de alpaca" })).toBeVisible();
});

test("si después de tocar Mensaje se fue al perfil de otro artesano, al ingresar y volver al buscador no se abre el mensaje viejo", async ({ page }) => {
  await mockear(page, tresPubs(OTRA));
  await page.goto("/buscar");
  await page.locator(".card", { hasText: "Mate de alpaca" }).getByRole("button", { name: "Enviar mensaje" }).click();
  await page.locator(".modal").getByRole("button", { name: "Cerrar" }).click();
  // Se va al perfil de otra persona (sin recargar) e ingresa desde ahí.
  await page.locator(".card", { hasText: "Anillo de plata" }).getByRole("link", { name: "Ana G." }).click();
  await expect(page).toHaveURL(/\/perfil\/3f2a1b4c/);
  await page.locator(".app-topbar").getByRole("button", { name: "Ingresar" }).click();
  await page.getByLabel("Email").fill("beto@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText("Hola, Beto")).toBeVisible();
  await expect(page).toHaveURL(/\/perfil\/3f2a1b4c/);
  // Más tarde abre el buscador: está vacío y no aparece ninguna ventana de mensaje.
  await page.getByRole("link", { name: /Buscar en la comunidad/ }).click();
  await expect(page).toHaveURL(/\/buscar$/);
  await expect(page.locator(".card")).toHaveCount(3);
  await expect(page.locator(".modal", { hasText: "Sobre:" })).toHaveCount(0);
});
