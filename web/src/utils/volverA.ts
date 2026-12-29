import { esRutaPublica } from "./rutasPublicas";

/**
 * "Volver a donde estabas": quien entra desde el modo visitante (por ejemplo,
 * desde el perfil de un artesano al que quería escribirle) y tiene que pasar
 * por el login con Google o por completar su perfil, vuelve después a esa
 * misma página en vez de caer en el buscador o en "Mis publicaciones" (ver
 * reglas.md, "Comunidad abierta").
 *
 * Vive en sessionStorage: sobrevive la ida y vuelta a Google en la misma
 * pestaña, pero no pasa a otras pestañas ni queda guardado al cerrar el
 * navegador. Además vence a los 30 minutos, para que una página vieja no
 * aparezca de sorpresa en un ingreso posterior. Solo se guardan páginas
 * públicas (buscar y perfiles), nunca otra cosa.
 */

const CLAVE = "mj_volver_a";
const VIGENCIA_MS = 30 * 60 * 1000;

/** Guarda la página si es pública; si no lo es, borra lo que hubiera. */
export function guardarVolverA(ruta: string, ahora: number = Date.now()): void {
  try {
    if (esRutaPublica(ruta)) {
      window.sessionStorage.setItem(CLAVE, JSON.stringify({ ruta, t: ahora }));
    } else {
      window.sessionStorage.removeItem(CLAVE);
    }
  } catch {
    // Sin almacenamiento disponible: simplemente no se vuelve.
  }
}

/** La página guardada, si existe, es pública y tiene menos de 30 minutos. No la borra. */
export function leerVolverA(ahora: number = Date.now()): string | null {
  try {
    const raw = window.sessionStorage.getItem(CLAVE);
    if (!raw) return null;
    const dato = JSON.parse(raw) as { ruta?: unknown; t?: unknown };
    if (typeof dato.ruta !== "string" || typeof dato.t !== "number") return null;
    if (ahora - dato.t > VIGENCIA_MS || ahora < dato.t) return null;
    return esRutaPublica(dato.ruta) ? dato.ruta : null;
  } catch {
    return null;
  }
}

export function borrarVolverA(): void {
  try {
    window.sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que hacer.
  }
}

/**
 * Lo que el visitante estaba buscando en /buscar cuando le pedimos que se
 * sume (texto, rubro y tipos). Al ingresar, el buscador se vuelve a armar de
 * cero (pasa de la vista de visitante a la de miembro) y sin esto volvía
 * vacío: quien buscó "cincelado" para escribirle a un artesano tenía que
 * buscarlo de nuevo. Mismo almacenamiento y vencimiento que la página.
 */
export interface BusquedaGuardada {
  texto: string;
  rubro: string;
  tipos: string[];
  /**
   * Id de la publicación a la que quería escribirle. Al volver se abre el
   * mensaje solo: el orden del feed se vuelve a mezclar al ingresar, así que
   * sin esto la persona tenía que encontrar de nuevo el trabajo.
   */
  mensajeA?: string;
}

const CLAVE_BUSQUEDA = "mj_busqueda_al_ingresar";

export function guardarBusqueda(b: BusquedaGuardada, ahora: number = Date.now()): void {
  try {
    window.sessionStorage.setItem(CLAVE_BUSQUEDA, JSON.stringify({ ...b, t: ahora }));
  } catch {
    // Sin almacenamiento: se vuelve al buscador vacío, como antes.
  }
}

export function borrarBusqueda(): void {
  try {
    window.sessionStorage.removeItem(CLAVE_BUSQUEDA);
  } catch {
    // Nada que hacer.
  }
}

/** La búsqueda guardada (si tiene menos de 30 minutos), y la borra: se usa una sola vez. */
export function tomarBusqueda(ahora: number = Date.now()): BusquedaGuardada | null {
  try {
    const raw = window.sessionStorage.getItem(CLAVE_BUSQUEDA);
    window.sessionStorage.removeItem(CLAVE_BUSQUEDA);
    if (!raw) return null;
    const d = JSON.parse(raw) as { texto?: unknown; rubro?: unknown; tipos?: unknown; mensajeA?: unknown; t?: unknown };
    if (typeof d.texto !== "string" || typeof d.rubro !== "string" || typeof d.t !== "number") return null;
    if (!Array.isArray(d.tipos) || !d.tipos.every((x) => typeof x === "string")) return null;
    if (ahora - d.t > VIGENCIA_MS || ahora < d.t) return null;
    const mensajeA = typeof d.mensajeA === "string" && d.mensajeA.length > 0 && d.mensajeA.length <= 64 ? d.mensajeA : undefined;
    return {
      texto: d.texto.slice(0, 200),
      rubro: d.rubro.slice(0, 100),
      tipos: d.tipos as string[],
      ...(mensajeA ? { mensajeA } : {}),
    };
  } catch {
    return null;
  }
}
