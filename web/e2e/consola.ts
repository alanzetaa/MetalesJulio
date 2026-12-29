import type { Page } from "@playwright/test";

/**
 * Recursos externos que la página pide y que sin internet (o en un CI sin
 * salida a la red) no cargan: las tipografías de Google Fonts y el script de
 * Vercel (Analytics / Speed Insights). Chrome anota cada uno como "Failed to
 * load resource" en la consola; eso no es un error de la app.
 */
const RECURSOS_EXTERNOS = [
  /^https:\/\/fonts\.googleapis\.com\//,
  /^https:\/\/fonts\.gstatic\.com\//,
  /^https:\/\/va\.vercel-scripts\.com\//,
  /\/_vercel\/(insights|speed-insights)\//,
];

function esCargaExternaConocida(texto: string, url: string): boolean {
  return texto.startsWith("Failed to load resource") && RECURSOS_EXTERNOS.some((r) => r.test(url));
}

/**
 * Junta los errores de la página (excepciones y console.error). Se ignoran
 * SOLO las cargas fallidas de los recursos externos de arriba: cualquier otro
 * error sigue apareciendo y hace fallar el test.
 */
export function erroresDeConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on("pageerror", (err) => errores.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    if (esCargaExternaConocida(msg.text(), msg.location().url)) return;
    errores.push(msg.text());
  });
  return errores;
}
