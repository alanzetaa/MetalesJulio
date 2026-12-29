/**
 * Versión actual de los Términos y Condiciones. Si el texto cambia de forma
 * relevante, subir este número (no alcanza con editar el texto solo) --
 * eso hace que a TODAS las personas les vuelva a aparecer la casilla
 * destildada, y no van a poder publicar ni mandar mensajes hasta que
 * vuelvan a aceptar. Ver reglas.md ("Términos y Condiciones").
 *
 * Excepción, diciembre de 2026: el texto cambió (la comunidad pasa a ser
 * abierta y se suma el registro de visitas) pero el número quedó en 2, por
 * decisión explícita del dueño: nadie tiene que volver a aceptar nada. El
 * texto nuevo lo aceptan quienes completan el perfil desde el cambio; quién
 * aceptó qué texto se sabe por la fecha (terminos_aceptados_at, que pone la
 * base). Ver reglas.md ("Comunidad abierta").
 *
 * IMPORTANTE: este número también está hardcodeado en la base (">= 2"), en
 * las policies insert_own_publicaciones, insert_mensajes e
 * insert_denuncia_tras_intercambio (supabase-schema.sql y
 * supabase/comunidad-abierta.sql) -- hay que actualizar todos los lugares a
 * la vez (mismo patrón que CATEGORIES, documentado en CLAUDE.md).
 */
export const TERMINOS_VERSION_ACTUAL = 2;
