import { test, expect, type Page } from "@playwright/test";

// HQ Metales > Estadísticas con datos de ejemplo: el ingreso, el perfil, el
// permiso de súper admin y las estadísticas se responden acá (ninguna llamada
// sale a la base real). La sesión no persiste entre recargas, así que se
// ingresa con el formulario y se navega con el menú, sin recargar.

function b64url(o: unknown) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
const EXP = Math.floor(Date.now() / 1000) + 3600;
const JWT = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "admin-1", role: "authenticated", aud: "authenticated", exp: EXP })}.firma`;
const USER = {
  id: "admin-1",
  aud: "authenticated",
  role: "authenticated",
  email: "admin@ejemplo.test",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const PERFIL = {
  id: "admin-1",
  nombre: "alan",
  apellido: "z",
  dni: "1",
  cuit: null,
  email: "admin@ejemplo.test",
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

function serie<T>(dias: number, f: (dia: string, i: number) => T): T[] {
  const hoy = Date.UTC(2026, 11, 25);
  return Array.from({ length: dias }, (_, i) => f(new Date(hoy - (dias - 1 - i) * 86_400_000).toISOString().slice(0, 10), i));
}

/** Con miles de visitantes por día, así el eje dice "15.000" (más ancho que "40"). */
function estadisticas(dias: number, invitaciones: unknown = null) {
  const personas = (i: number) => 9000 + Math.round(5800 * Math.abs(Math.sin(i / 4)));
  return {
    generado_at: "2026-12-25T20:00:00Z",
    dias,
    desde: serie(dias, (d) => d)[0],
    hasta: "2026-12-25",
    visitas: {
      personas: 250_000,
      con_sesion: 9000,
      sesiones: 300_000,
      vistas: 900_000,
      tope_diario: 50_000,
      dias_tope: [],
      hoy: { personas: 12_000, con_sesion: 400, vistas: 40_000 },
      serie: serie(dias, (dia, i) => ({ dia, personas: personas(i), con_sesion: 300, vistas: personas(i) * 3 })),
      origenes: [{ origen: "instagram", sesiones: 120_000 }],
      referentes: [],
      dispositivos: [{ dispositivo: "celular", personas: 200_000 }],
      paginas: [{ ruta: "/buscar", vistas: 500_000 }],
      perfiles: [],
      embudo: { nuevos: 100, intentaron: 20, abrieron_registro: 15, se_registraron: 6, cuentas: 6, origenes: [] },
    },
    registros: {
      cuentas_total: 395,
      perfiles_total: 318,
      a_medias: 77,
      cuentas_periodo: 23,
      perfiles_periodo: 12,
      serie: serie(dias, (dia, i) => ({ dia, cuentas: i % 3, perfiles: i % 2 })),
    },
    comunidad: {
      publicaciones_activas: 160,
      ofrezco: 141,
      busco: 19,
      publicaciones_periodo: 14,
      mensajes_periodo: 9,
      conversaciones_periodo: 5,
      likes_periodo: 44,
      serie_mensajes: serie(dias, (dia, i) => ({ dia, mensajes: i % 4 })),
      rubros: [],
      provincias: [],
    },
    invitaciones,
    recordatorios: null,
  };
}

async function mockear(page: Page, invitaciones: unknown = null) {
  const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  // Primero lo genérico: cualquier cosa no prevista responde vacío.
  await page.route(/\/(rest|auth|storage|functions)\/v1\//, (r) =>
    r.fulfill({ ...json([]), headers: { "content-range": "0-0/0" } })
  );
  await page.route("**/auth/v1/token?grant_type=password", (r) =>
    r.fulfill(json({ access_token: JWT, token_type: "bearer", expires_in: 3600, expires_at: EXP, refresh_token: "r", user: USER }))
  );
  await page.route("**/auth/v1/user", (r) => r.fulfill(json(USER)));
  await page.route("**/rest/v1/profiles?**", (r) => r.fulfill(json(r.request().method() === "GET" ? [PERFIL] : [])));
  await page.route("**/rest/v1/rpc/es_super_admin", (r) => r.fulfill(json(true)));
  await page.route("**/rest/v1/rpc/admin_estadisticas", (r) => {
    const dias = (JSON.parse(r.request().postData() || "{}") as { p_dias?: number }).p_dias ?? 30;
    return r.fulfill(json(estadisticas(dias, invitaciones)));
  });
}

async function entrarAEstadisticas(page: Page, celular: boolean, invitaciones: unknown = null) {
  await mockear(page, invitaciones);
  await page.goto("/buscar");
  await page.getByRole("button", { name: "Ingresar" }).first().click();
  await page.getByLabel("Email").fill("admin@ejemplo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("cualquiera123");
  await page.getByRole("button", { name: "Ingresar", exact: true }).last().click();
  await expect(page.getByText("Hola, Alan")).toBeVisible();
  if (celular) await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("link", { name: "Estadísticas" }).click();
  await expect(page.getByRole("heading", { name: "Visitantes por día" })).toBeVisible();
}

test.describe("HQ Metales > Estadísticas: gráfico por día", () => {
  for (const [ancho, celular] of [
    [1366, false],
    [390, true],
  ] as const) {
    test(`las fechas quedan debajo de su columna aunque el eje tenga números anchos (${ancho}px)`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await entrarAEstadisticas(page, celular);
      const grafico = page.locator(".est-chart").first();
      await expect(grafico.locator(".est-cols-eje")).toContainText("15.000");
      const medidas = await grafico.evaluate((fig) => {
        const columnas = [...fig.querySelectorAll(".est-col")].map((c) => c.getBoundingClientRect());
        const fechas = [...fig.querySelectorAll(".est-cols-fechas > span")].map((f) => f.getBoundingClientRect());
        return {
          cantidad: [columnas.length, fechas.length],
          desvios: fechas.map((f, i) => Math.max(Math.abs(f.left - columnas[i].left), Math.abs(f.right - columnas[i].right))),
        };
      });
      expect(medidas.cantidad[1]).toBe(medidas.cantidad[0]);
      expect(Math.max(...medidas.desvios), "distancia entre cada fecha y su columna, en px").toBeLessThan(1);
    });
  }
});

test.describe("HQ Metales > Estadísticas: recuadros con números", () => {
  test("en la compu lo más importante entra en una sola pantalla y el detalle arranca cerrado", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await entrarAEstadisticas(page, false);
    const detalle = page.locator("details.est-detalle");
    await expect(detalle).not.toHaveAttribute("open");
    await expect(page.getByRole("heading", { name: "Desde qué aparato" })).toBeHidden();
    // Sin abrir el detalle, la página no pasa de una pantalla y media de alto
    // (con el encabezado de la sección, los filtros y el gráfico incluidos).
    const alto = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(alto).toBeLessThan(1600);
    // Al tocar el botón se ve el resto.
    await page.getByText("Ver todo el detalle").click();
    await expect(detalle).toHaveAttribute("open", "");
    await expect(page.getByRole("heading", { name: "Desde qué aparato" })).toBeVisible();
  });

  test("en el celular los recuadros van de a dos y ningún número grande se sale de su recuadro", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrarAEstadisticas(page, true);
    // Hay que cerrar el menú para que no tape la página.
    const cerrar = page.getByRole("button", { name: "Cerrar menú" });
    if (await cerrar.isVisible()) await cerrar.click();
    // Se abre el detalle para medir también los recuadros que hay ahí.
    await page.getByText("Ver todo el detalle").click();
    await expect(page.locator(".est-tiles-chicos .est-tile b").first()).toHaveText("120.000");
    await expect(page.locator(".est-tile b", { hasText: "900.000" })).toBeVisible();
    const medidas = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll<HTMLElement>(".est-tile")];
      const columnas = (sel: string) =>
        getComputedStyle(document.querySelector(sel) as HTMLElement).gridTemplateColumns.split(" ").filter(Boolean).length;
      return {
        cantidad: tiles.length,
        visibles: tiles.filter((t) => t.clientWidth > 0).length,
        columnasGrandes: columnas(".est-tiles:not(.est-tiles-chicos)"),
        columnasChicos: columnas(".est-tiles-chicos"),
        // Contenido más ancho que el recuadro (un número que no entra).
        desbordados: tiles.filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent),
        anchoPagina: document.documentElement.scrollWidth,
      };
    });
    expect(medidas.cantidad).toBeGreaterThan(10);
    expect(medidas.visibles).toBe(medidas.cantidad);
    expect(medidas.columnasGrandes).toBe(2);
    expect(medidas.columnasChicos).toBe(2);
    expect(medidas.desbordados).toEqual([]);
    expect(medidas.anchoPagina).toBeLessThanOrEqual(390);
  });
});

test.describe("HQ Metales > Estadísticas: gráfico por día con el dedo", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("el cartelito queda abierto al levantar el dedo y se cierra al tocar otro día o afuera", async ({ page }) => {
    await entrarAEstadisticas(page, true);
    const grafico = page.locator(".est-chart").first();
    const columnas = grafico.locator(".est-col");
    await columnas.nth(10).tap();
    await page.waitForTimeout(300);
    await expect(columnas.nth(10).locator(".est-tooltip")).toBeVisible();
    // Volver a tocar el mismo día: ya tiene el foco, así que lo único que
    // llega al levantar el dedo es "pointerleave" (en el iPhone, ni siquiera
    // el foco del primer toque).
    await columnas.nth(10).tap();
    await page.waitForTimeout(300);
    await expect(columnas.nth(10).locator(".est-tooltip")).toBeVisible();

    await columnas.nth(20).tap();
    await page.waitForTimeout(300);
    await expect(columnas.nth(20).locator(".est-tooltip")).toBeVisible();
    await expect(grafico.locator(".est-tooltip")).toHaveCount(1);

    await page.getByRole("heading", { name: "Estadísticas", exact: true }).tap();
    await expect(grafico.locator(".est-tooltip")).toHaveCount(0);
  });
});

/** La invitación por mail, pausada por el freno de rebotes (como en producción el 15/12). */
const INVITACION_EN_PAUSA = {
  activo: false,
  frenado_motivo: "Rebotó más del 3%: 2 de 50.",
  frenado_at: "2026-12-15T07:30:00Z",
  tope_diario: 50,
  enviadas: 450,
  enviadas_24h: 0,
  pendientes: 7700,
  bajas: 4,
  rebotes: 2,
  quejas: 0,
  se_sumaron: 9,
};

test.describe("HQ Metales > Estadísticas: invitación en pausa", () => {
  for (const [ancho, celular] of [
    [1366, false],
    [390, true],
  ] as const) {
    test(`el cartel dice "en pausa", explica el motivo y entra en la pantalla (${ancho}px)`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await entrarAEstadisticas(page, celular, INVITACION_EN_PAUSA);
      const cerrar = page.getByRole("button", { name: "Cerrar menú" });
      if (await cerrar.isVisible()) await cerrar.click();
      const cartel = page.locator(".est-estado.is-pausa");
      await expect(cartel).toBeVisible();
      await expect(cartel).toContainText("en pausa desde el 15/12, 04:30. Motivo: rebotó más del 3% (2 de 50).");
      await expect(cartel).toContainText("El sitio funciona normal.");
      await expect(page.getByText("frenada")).toHaveCount(0);
      const medidas = await cartel.evaluate((p) => ({
        desborda: p.scrollWidth > p.clientWidth + 1,
        anchoPagina: document.documentElement.scrollWidth,
      }));
      expect(medidas.desborda).toBe(false);
      expect(medidas.anchoPagina).toBeLessThanOrEqual(ancho);
      const carpeta = process.env.CAPTURAS;
      if (carpeta) await page.screenshot({ path: `${carpeta}/estadisticas-pausa-${ancho}.png` });
    });
  }
});
