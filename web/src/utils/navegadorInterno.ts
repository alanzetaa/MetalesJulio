/**
 * El navegador de adentro de Instagram o de Facebook (el que se abre al tocar
 * el link de la bio o de un reel). Ahí Google suele no dejar ingresar con
 * "Continuar con Google" (lo bloquea en navegadores internos de apps), así que
 * Ingresar y Crear mi cuenta avisan qué hacer. null = un navegador común.
 */
export function navegadorInterno(userAgent: string): "Instagram" | "Facebook" | null {
  if (/Instagram/i.test(userAgent)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(userAgent)) return "Facebook";
  return null;
}
