/**
 * Las rutas de fotos de una publicación, descartando lo que no sea un texto
 * (null, listas dentro de la lista). La base ya lo rechaza al guardar, pero
 * una sola publicación con una lista rota no puede romper el buscador entero
 * para todos (fotoUrl con algo que no es texto tiraba un error).
 */
export function fotosValidas(paths: unknown): string[] {
  if (!Array.isArray(paths)) return [];
  return paths.filter((p): p is string => typeof p === "string" && p.length > 0);
}
