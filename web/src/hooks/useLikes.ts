import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import type { ComunidadPublicacionRow } from "../lib/database.types";

export const COMUNIDAD_PUBLICACIONES_KEY = ["comunidadPublicaciones"];
/** La misma lista leída sin cuenta, desde la vista pública (ver BuscarPage). */
export const COMUNIDAD_PUBLICACIONES_PUBLICA_KEY = ["comunidadPublicacionesPublica"];
/** Las publicaciones de una persona, en su perfil público: [PREFIJO, userId]. */
export const PUBLICACIONES_DE_KEY = "publicacionesDe";

/** Suma (o resta) me gusta a una publicación en una lista ya cargada. */
function cambiarLikes(prev: ComunidadPublicacionRow[] | undefined, id: string, delta: number) {
  return prev?.map((p) =>
    p.id === id ? { ...p, likes_count: Math.max(0, (Number(p.likes_count) || 0) + delta) } : p
  );
}

/** Compartido entre BuscarPage y GuardadosPage -- ambos muestran publicaciones
 * de la vista comunidad_publicaciones y necesitan la misma lógica de like. */
export function useLikes(userId: string | undefined) {
  const queryClient = useQueryClient();
  const likesKey = ["misLikes", userId];

  const { data: misLikedIds = new Set<string>() } = useQuery({
    queryKey: likesKey,
    enabled: Boolean(userId),
    queryFn: async (): Promise<Set<string>> => {
      const { data } = await supabase
        .from("publicacion_likes")
        .select("publicacion_id")
        .eq("user_id", userId as string);
      return new Set((data ?? []).map((l) => l.publicacion_id));
    },
  });

  // El número del corazón se actualiza en todas las listas cargadas donde
  // aparece la publicación: la comunidad (Buscar y Favoritos) y el perfil
  // público de su autor. Antes solo en la primera: en el perfil el corazón se
  // pintaba pero el número no subía hasta recargar (29/12/2026).
  function actualizarNumeros(id: string, delta: number) {
    queryClient.setQueryData<ComunidadPublicacionRow[]>(COMUNIDAD_PUBLICACIONES_KEY, (prev) =>
      cambiarLikes(prev, id, delta)
    );
    queryClient.setQueriesData<ComunidadPublicacionRow[]>({ queryKey: [PUBLICACIONES_DE_KEY] }, (prev) =>
      cambiarLikes(prev, id, delta)
    );
  }

  async function toggleLike(id: string): Promise<string | null> {
    if (!userId) return null;
    const yaLiked = misLikedIds.has(id);
    if (yaLiked) {
      const { error } = await supabase
        .from("publicacion_likes")
        .delete()
        .eq("publicacion_id", id)
        .eq("user_id", userId);
      if (error) return error.message;
      queryClient.setQueryData<Set<string>>(likesKey, (prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      actualizarNumeros(id, -1);
    } else {
      const { error } = await supabase.from("publicacion_likes").insert({ publicacion_id: id, user_id: userId });
      if (error) return error.message;
      queryClient.setQueryData<Set<string>>(likesKey, (prev) => new Set(prev).add(id));
      actualizarNumeros(id, 1);
    }
    return null;
  }

  return { misLikedIds, toggleLike };
}
