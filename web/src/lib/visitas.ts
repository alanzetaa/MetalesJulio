import { supabase } from "./supabaseClient";
import type { RegistrarEventoArgs } from "./database.types";

/**
 * Registro propio de visitas para HQ Metales (ver reglas.md, "Estadísticas de
 * visitas"). Sin terceros, sin IP, sin nombre ni email: "visitante" es un
 * número al azar que se guarda en este navegador, y "sesion" otro que se
 * renueva después de 30 minutos sin actividad. Ningún evento guarda la
 * cuenta: del "ingreso" (iniciar sesión) la base anota solo si es alguien del
 * equipo y si la cuenta es nueva (es_equipo / cuenta_nueva, los calcula ella
 * con auth.uid(), nunca los manda el navegador).
 *
 * Todo es "tirar y olvidar": si falla, no se reintenta ni se muestra nada.
 * La base además descarta en silencio cualquier valor fuera de lista y tiene
 * topes por día y por visitante (ver supabase/comunidad-abierta.sql).
 */

export type EventoVisita = RegistrarEventoArgs["p_evento"];
export type Origen = "directo" | "instagram" | "facebook" | "whatsapp" | "google" | "mail" | "otro";
export type Dispositivo = "celular" | "tablet" | "compu";
/** Qué quiso hacer alguien sin cuenta cuando le pedimos que se sume. */
export type AccionSinCuenta = "me_gusta" | "guardar" | "mensaje";

const CLAVE = "mj_visitas";
const SESION_MS = 30 * 60 * 1000;
// Solo el sitio de producción anota visitas: ni localhost, ni las vistas
// previas de Vercel (que usan la misma base y ensuciarían los números).
const DOMINIOS_PRODUCCION = ["comunidadmetalesjulio.com.ar", "metalesjulio.vercel.app"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Pasa la dirección de la página a una forma sin datos de nadie: el id de un
 * perfil se reemplaza por ":id" (y se manda aparte). null = no se anota (por
 * ejemplo /baja, que llega desde el link de un mail, o una dirección que no
 * existe y que igual termina redirigiendo a la portada).
 */
export function normalizarRuta(pathname: string): { ruta: string; perfilId: string | null } | null {
  const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const perfil = /^\/perfil\/([^/]+)$/.exec(limpio);
  if (perfil) {
    return UUID.test(perfil[1]) ? { ruta: "/perfil/:id", perfilId: perfil[1].toLowerCase() } : null;
  }
  const conocidas = [
    "/",
    "/buscar",
    "/guardados",
    "/publicaciones",
    "/mensajes",
    "/perfil",
    "/admin",
    "/admin/seguridad",
    "/admin/estadisticas",
    "/suspendido",
  ];
  return conocidas.includes(limpio) ? { ruta: limpio, perfilId: null } : null;
}

/** Solo el dominio del sitio de donde vino (sin ruta ni parámetros), o null. */
export function hostDe(referrer: string): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

function esDe(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith("." + dominio);
}

/**
 * Sitios que figuran como "anterior" sin ser de donde llegó la persona: la
 * vuelta del login con Google pasa por accounts.google.com y por Supabase
 * (*.supabase.co). Se tratan como si no hubiera sitio anterior; si no, cada
 * ingreso con Google se contaba como una visita llegada desde Google.
 */
function esReferenteIgnorado(host: string): boolean {
  return esDe(host, "accounts.google.com") || esDe(host, "supabase.co");
}

/**
 * Las apps de Android (por ejemplo, al tocar un link en WhatsApp) avisan como
 * sitio anterior "android-app://" + el nombre de su paquete. Map y no un
 * objeto, para que un nombre como "constructor" no encuentre nada heredado.
 */
const APPS_ANDROID = new Map<string, Origen>([
  ["com.whatsapp", "whatsapp"],
  ["com.whatsapp.w4b", "whatsapp"],
  ["com.instagram.android", "instagram"],
  ["com.facebook.katana", "facebook"],
  ["com.facebook.orca", "facebook"],
  ["com.facebook.lite", "facebook"],
  ["com.google.android.gm", "mail"],
  ["com.google.android.googlequicksearchbox", "google"],
]);

/**
 * Lo que se anota como sitio anterior: el dominio (como hostDe), o el nombre
 * del paquete si vino de una app de Android ("android-app://com.whatsapp/"
 * → "com.whatsapp"; se lee a mano porque los Chrome viejos no le sacan el
 * host a una dirección "android-app:"). null si no hay, si no se entiende o
 * si es la vuelta del login con Google (ver esReferenteIgnorado).
 */
export function referenteDe(referrer: string): string | null {
  const app = /^android-app:\/\/([a-z0-9._-]+)/i.exec(referrer);
  const host = app ? app[1].toLowerCase() : hostDe(referrer);
  if (!host || esReferenteIgnorado(host)) return null;
  return host;
}

/**
 * De dónde llegó la persona. Primero manda la marca "utm_source" del link (si
 * algún día se agrega a los links de los reels o de los mails), después el
 * navegador interno de Instagram/Facebook (que muchas veces no avisa de dónde
 * viene), y por último el sitio anterior.
 */
export function clasificarOrigen(input: {
  utmSource: string | null;
  userAgent: string;
  referrerHost: string | null;
  propioHost: string;
}): Origen {
  const utm = (input.utmSource ?? "").trim().toLowerCase();
  if (utm) {
    if (["instagram", "ig"].includes(utm)) return "instagram";
    if (["facebook", "fb"].includes(utm)) return "facebook";
    if (["whatsapp", "wa"].includes(utm)) return "whatsapp";
    if (utm === "google") return "google";
    if (["mail", "email", "e-mail", "newsletter", "resend"].includes(utm)) return "mail";
    return "otro";
  }
  const ua = input.userAgent;
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";

  const host = input.referrerHost;
  if (!host || esDe(host, input.propioHost) || esReferenteIgnorado(host)) return "directo";
  const app = APPS_ANDROID.get(host);
  if (app) return app;
  if (esDe(host, "instagram.com")) return "instagram";
  if (esDe(host, "facebook.com") || esDe(host, "fb.com") || esDe(host, "fb.me")) return "facebook";
  if (esDe(host, "whatsapp.com") || esDe(host, "wa.me")) return "whatsapp";
  if (
    esDe(host, "mail.google.com") ||
    esDe(host, "outlook.live.com") ||
    esDe(host, "outlook.office.com") ||
    esDe(host, "mail.yahoo.com")
  ) {
    return "mail";
  }
  // google.com, google.com.ar, google.es, google.co.uk... pero no "google.com.otro-sitio.net".
  if (/(^|\.)google\.(com|[a-z]{2})(\.[a-z]{2})?$/.test(host)) return "google";
  return "otro";
}

export function detectarDispositivo(userAgent: string, maxTouchPoints: number): Dispositivo {
  // El iPad nuevo se presenta como una Mac; lo delata la pantalla táctil.
  if (/iPad|Tablet/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "tablet";
  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(userAgent)) return "celular";
  return "compu";
}

/** Robots de buscadores, vistas previas de links (WhatsApp, Facebook) y navegadores automatizados. */
export function esRobot(userAgent: string, webdriver: boolean): boolean {
  if (webdriver) return true;
  // Los celulares CUBOT dicen "CUBOT" en su user agent, y eso contiene "bot":
  // sin esto se descartaban como robots.
  const ua = userAgent.replace(/cubot/gi, "");
  return /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|whatsapp|preview|pingdom|uptime|monitor|python|curl|wget|node-fetch|axios|vercel/i.test(
    ua
  );
}

export function debeRegistrar(hostname: string, esProduccion: boolean): boolean {
  if (!esProduccion) return false;
  const host = hostname.toLowerCase();
  return DOMINIOS_PRODUCCION.some((d) => esDe(host, d));
}

interface Guardado {
  visitante: string;
  sesion: string;
  ultima: number;
  origen: Origen;
  referente: string | null;
}

function nuevoId(): string {
  return crypto.randomUUID();
}

function leerGuardado(): Partial<Guardado> | null {
  try {
    const raw = window.localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Partial<Guardado>) : null;
  } catch {
    return null;
  }
}

/**
 * Devuelve los ids de este navegador, renovando la sesión si pasaron más de
 * 30 minutos desde el último evento. El origen se decide al empezar cada
 * sesión y se mantiene hasta que termina (si no, una recarga de página
 * contaría la misma visita como "directo").
 */
export function idsDeVisita(ahora: number, origenSiEmpieza: () => { origen: Origen; referente: string | null }): Guardado {
  const previo = leerGuardado();
  const visitante = previo?.visitante && UUID.test(previo.visitante) ? previo.visitante : nuevoId();
  const sigue =
    previo?.sesion &&
    UUID.test(previo.sesion) &&
    typeof previo.ultima === "number" &&
    ahora - previo.ultima < SESION_MS &&
    ahora >= previo.ultima &&
    typeof previo.origen === "string";
  const datos: Guardado = sigue
    ? {
        visitante,
        sesion: previo.sesion as string,
        ultima: ahora,
        origen: previo.origen as Origen,
        referente: previo.referente ?? null,
      }
    : { visitante, sesion: nuevoId(), ultima: ahora, ...origenSiEmpieza() };
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch {
    // Navegador sin almacenamiento (modo privado estricto): igual se anota,
    // pero cada página contará como una persona nueva.
  }
  return datos;
}

/**
 * Origen y sitio anterior a anotar a partir de document.referrer (función
 * pura, para poder probarla). El sitio anterior es el dominio o el paquete de
 * la app de Android (ver referenteDe), nunca el propio sitio.
 */
export function origenDe(input: {
  referrer: string;
  utmSource: string | null;
  userAgent: string;
  propioHost: string;
}): { origen: Origen; referente: string | null } {
  const referrerHost = referenteDe(input.referrer);
  const origen = clasificarOrigen({
    utmSource: input.utmSource,
    userAgent: input.userAgent,
    referrerHost,
    propioHost: input.propioHost,
  });
  const referente = referrerHost && !esDe(referrerHost, input.propioHost) ? referrerHost : null;
  return { origen, referente };
}

function origenActual(): { origen: Origen; referente: string | null } {
  return origenDe({
    referrer: document.referrer,
    utmSource: new URLSearchParams(window.location.search).get("utm_source"),
    userAgent: navigator.userAgent,
    propioHost: window.location.hostname.toLowerCase(),
  });
}

/**
 * Arma exactamente los parámetros que espera registrar_evento() en la base
 * (mismos nombres; ver supabase/comunidad-abierta.sql). Va aparte, como
 * función pura, para poder probarla: si un nombre o un formato no coincidiera
 * con la base, el evento se descartaría en silencio y las estadísticas
 * quedarían en cero sin que nadie se entere.
 */
export function armarParametros(input: {
  evento: EventoVisita;
  ruta: { ruta: string; perfilId: string | null } | null;
  detalle: AccionSinCuenta | null;
  ids: Pick<Guardado, "visitante" | "sesion" | "origen" | "referente">;
  dispositivo: Dispositivo;
}): RegistrarEventoArgs {
  return {
    p_visitante: input.ids.visitante,
    p_sesion: input.ids.sesion,
    p_evento: input.evento,
    p_ruta: input.ruta?.ruta ?? null,
    p_detalle: input.detalle,
    p_origen: input.ids.origen,
    p_referente: input.ids.referente,
    p_dispositivo: input.dispositivo,
    p_perfil: input.ruta?.perfilId ?? null,
  };
}

export function registrarEvento(
  evento: EventoVisita,
  opciones: { pathname?: string; detalle?: AccionSinCuenta } = {}
): void {
  try {
    if (!debeRegistrar(window.location.hostname, import.meta.env.PROD)) return;
    if (esRobot(navigator.userAgent, navigator.webdriver === true)) return;
    const ruta = normalizarRuta(opciones.pathname ?? window.location.pathname);
    // Una página vista solo se anota si es una dirección conocida.
    if (evento === "vista" && !ruta) return;
    const ids = idsDeVisita(Date.now(), origenActual);
    const parametros = armarParametros({
      evento,
      ruta,
      detalle: opciones.detalle ?? null,
      ids,
      dispositivo: detectarDispositivo(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    });
    void supabase.rpc("registrar_evento", parametros).then(
      () => undefined,
      () => undefined
    );
  } catch {
    // Nunca romper la página por una estadística.
  }
}
