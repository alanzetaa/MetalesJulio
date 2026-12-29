import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { registrarEvento } from "../lib/visitas";
import { esRutaPublica } from "../utils/rutasPublicas";

/**
 * Decide si la página actual cuenta como "vista". Solo se anotan las páginas
 * que la persona de verdad llega a ver:
 *  - sin sesión: la portada y las páginas públicas (buscar y perfiles). El
 *    resto (Mensajes, Mi perfil, HQ...) manda a la portada, así que anotarlas
 *    sumaría páginas que nadie vio (por ejemplo, un F5 en /mensajes, que
 *    desloguea porque la sesión no se guarda).
 *  - con sesión: todo menos la portada, que a quien ya inició sesión lo manda
 *    directo a /buscar o /perfil.
 */
export function cuentaComoVista(pathname: string, conSesion: boolean): boolean {
  const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (conSesion) return limpio !== "/";
  return limpio === "/" || esRutaPublica(limpio);
}

/**
 * Anota una "vista" cada vez que cambia la página y un "ingreso" cuando
 * alguien inicia sesión (ver lib/visitas.ts y reglas.md, "Estadísticas de
 * visitas"). Va montado una sola vez, en App.
 */
export function useRegistrarVisitas() {
  const { pathname } = useLocation();
  const { session, loadingSession } = useAuth();
  const userId = session?.user.id;
  const conSesion = Boolean(userId);
  const anteriorRef = useRef<string | undefined>(undefined);
  // Última página anotada: si cambia solo el estado de la sesión (por
  // ejemplo, termina de cargar, o alguien inicia sesión y se queda en la misma
  // página), no se vuelve a contar la misma vista.
  const ultimaVistaRef = useRef<string | null>(null);

  useEffect(() => {
    // Hasta saber si hay sesión no se puede decidir si la página cuenta.
    if (loadingSession) return;
    if (ultimaVistaRef.current === pathname) return;
    if (!cuentaComoVista(pathname, conSesion)) return;
    ultimaVistaRef.current = pathname;
    registrarEvento("vista", { pathname });
  }, [pathname, conSesion, loadingSession]);

  useEffect(() => {
    if (loadingSession) return;
    const anterior = anteriorRef.current;
    anteriorRef.current = userId;
    // Solo de "sin sesión" a "con sesión". Pasar de una cuenta a otra sin
    // salir (el "Ver como" de HQ Metales) no es un ingreso nuevo.
    if (userId && !anterior) registrarEvento("ingreso");
  }, [userId, loadingSession]);
}

/** Lo mismo como componente, para montarlo dentro del Router y del AuthProvider. */
export function RegistroDeVisitas() {
  useRegistrarVisitas();
  return null;
}
