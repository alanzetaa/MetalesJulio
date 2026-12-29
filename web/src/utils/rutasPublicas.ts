/**
 * Páginas que se pueden ver sin cuenta (ver reglas.md, "Comunidad abierta"):
 * el buscador de la comunidad y el perfil público de cada persona. Todo lo
 * demás de la app (Favoritos, Mis publicaciones, Mensajes, Mi perfil, HQ
 * Metales) sigue pidiendo sesión y manda a la portada si no la hay.
 *
 * "/perfil" a secas es "Mi perfil" (privado); "/perfil/<id>" es el público.
 */
export function esRutaPublica(pathname: string): boolean {
  const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return limpio === "/buscar" || /^\/perfil\/[^/]+$/.test(limpio);
}
