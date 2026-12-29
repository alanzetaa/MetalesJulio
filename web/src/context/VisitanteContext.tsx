import { createContext, useContext } from "react";
import type { AccionSinCuenta } from "../lib/visitas";

/**
 * Modo visitante (sin cuenta) de "Buscar en la comunidad" y de los perfiles
 * públicos -- ver reglas.md, "Comunidad abierta". AppShell lo provee; las
 * páginas lo usan para saber si tienen que leer las vistas públicas y para
 * pedir que la persona se sume cuando intenta dar me gusta, guardar o
 * escribir. Sin provider (por ejemplo en un test) se comporta como miembro.
 */
interface VisitanteValue {
  esVisitante: boolean;
  pedirCuenta: (accion: AccionSinCuenta) => void;
}

const VisitanteContext = createContext<VisitanteValue>({
  esVisitante: false,
  pedirCuenta: () => undefined,
});

export const VisitanteProvider = VisitanteContext.Provider;

export function useVisitante(): VisitanteValue {
  return useContext(VisitanteContext);
}
