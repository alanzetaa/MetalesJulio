/**
 * Orden alfabético (pedido de Bruno), con "Otros oficios" al final a
 * propósito: es el cajón de sastre y, si se ordenara estricto, quedaría en el
 * medio de la lista, donde nadie lo busca.
 *
 * Este array es la única fuente de verdad del orden: lo usan el desplegable de
 * rubro del buscador y los formularios de nueva/editar publicación.
 *
 * Rubros nuevos del 31/12/2026 (pedido de Bruno, ver reglas.md, "Rubros
 * nuevos"): se sumaron Cursos y clases, "Mates, bombillas y accesorios" y Moto
 * mensajería y envíos; "Herramientas y afilado" pasó a "Herramientas y filos"
 * (para que entren todos los cuchilleros), "Escultura en metal" a "Arte y
 * escultura en metal" y "Restauración de piezas" a "Platería criolla"; se
 * sacaron Carpintería metálica y Herrería artística (nadie los usaba). Las
 * publicaciones que ya existían se pasaron a su rubro nuevo con
 * supabase/rubros-nuevos.sql.
 *
 * "Rejas y portones" se sacó en diciembre de 2026 (pedido de Bruno: la
 * comunidad es de artesanos, nada de rejas ni portones). Una publicación que
 * todavía tiene un rubro viejo lo conserva: el formulario de editar lo sigue
 * ofreciendo solo para esa publicación (ver EditarPublicacionModal).
 */
export const CATEGORIES = [
  "Arte y escultura en metal",
  "Cursos y clases",
  "Herramientas y filos",
  "Joyería y bijouterie",
  "Mates, bombillas y accesorios",
  "Moto mensajería y envíos",
  "Platería criolla",
  "Soldadura",
  "Torno y mecanizado",
  "Otros oficios",
] as const;

export type Categoria = (typeof CATEGORIES)[number];
