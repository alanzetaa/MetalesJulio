/**
 * Avisos de "me gusta" de la campanita (ver reglas.md, "Avisos de me gusta
 * (campanita)" y supabase/avisos-me-gusta.sql). Solo cantidades: la base
 * nunca dice quién dio cada me gusta.
 */
import { capitalizarOracion } from "./format";

/** Un renglón de la campanita: los me gusta de UNA publicación en UN día. */
export interface AvisoMeGusta {
  publicacion_id: string;
  titulo: string;
  /** Día en hora argentina, "AAAA-MM-DD". */
  dia: string;
  cantidad: number;
  /** Los que llegaron después de la última vez que se abrió la campanita. */
  nuevos: number;
  /** Fecha del último me gusta de ese renglón (ISO). */
  ultimo_at: string;
}

const ZONA = "America/Argentina/Buenos_Aires";

/** La fecha de hoy en Argentina, "AAAA-MM-DD". */
export function hoyArgentina(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

/** "hoy", "ayer" o "26/12". */
export function etiquetaDiaAviso(dia: string, hoy: string): string {
  if (dia === hoy) return "hoy";
  const [a, m, d] = hoy.split("-").map(Number);
  const ayer = new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
  if (dia === ayer) return "ayer";
  const [, mes, diaMes] = dia.split("-");
  return `${diaMes}/${mes}`;
}

/**
 * "2 me gusta nuevos", "1 me gusta nuevo", "3 me gusta" (ninguno nuevo) o
 * "3 me gusta, 2 nuevos" (algunos ya se habían visto).
 */
export function textoAviso(cantidad: number, nuevos: number): string {
  if (nuevos <= 0) return `${cantidad} me gusta`;
  const nuevoPalabra = nuevos === 1 ? "nuevo" : "nuevos";
  if (nuevos >= cantidad) return `${cantidad} me gusta ${nuevoPalabra}`;
  return `${cantidad} me gusta, ${nuevos} ${nuevoPalabra}`;
}

/**
 * El título como va adentro de la frase de la campanita: primera letra en
 * mayúscula y sin el punto final (ni coma, punto y coma o dos puntos), porque
 * "…calado de rata. recibió 1 me gusta" se leía cortado. "!" y "?" quedan:
 * son parte de lo que la persona quiso decir. Solo para la campanita; en el
 * resto del sitio el título se ve tal cual lo escribió.
 */
export function tituloParaAviso(titulo: string | null | undefined): string {
  return capitalizarOracion(String(titulo ?? "").replace(/[\s.,;:…]+$/u, ""));
}

/** Cuántos me gusta nuevos hay en total (el número rojo de la campanita). */
export function totalNuevos(avisos: AvisoMeGusta[]): number {
  return avisos.reduce((suma, a) => suma + Math.max(0, Number(a.nuevos) || 0), 0);
}

/** El número que se muestra en la campanita: hasta 99, después "99+". */
export function numeroCampana(n: number): string {
  return n > 99 ? "99+" : String(n);
}

/**
 * La fecha del último me gusta que se está mostrando (para "ya los vi"), tal
 * cual la mandó la base. No se pasa por Date a propósito: la base guarda
 * microsegundos ("…:00.123456+00:00") y Date los corta a milésimas; con la
 * fecha recortada, ese último me gusta quedaba DESPUÉS de "visto hasta" y
 * seguía contando como nuevo para siempre.
 */
export function ultimoMostrado(avisos: AvisoMeGusta[]): string | null {
  let max: { t: number; texto: string } | null = null;
  for (const a of avisos) {
    const t = new Date(a.ultimo_at).getTime();
    if (Number.isNaN(t)) continue;
    // Misma milésima: gana el texto mayor (mismo formato, más microsegundos).
    if (max === null || t > max.t || (t === max.t && a.ultimo_at > max.texto)) max = { t, texto: a.ultimo_at };
  }
  return max?.texto ?? null;
}

/** Clave de un renglón (una publicación en un día). */
export function claveAviso(a: Pick<AvisoMeGusta, "publicacion_id" | "dia">): string {
  return `${a.publicacion_id}|${a.dia}`;
}
