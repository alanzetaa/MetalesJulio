import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { totalNuevos, type AvisoMeGusta } from "../utils/avisos";

const POLL_MS = 60_000;

/**
 * Los me gusta que recibieron mis publicaciones en el último mes, para la
 * campanita del encabezado (ver reglas.md, "Avisos de me gusta (campanita)").
 * Igual que el número de Mensajes, sin Realtime: se pide al entrar y cada
 * 60 segundos mientras la app está abierta.
 */
export function useAvisosMeGusta() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const clave = ["avisosMeGusta", userId];

  const query = useQuery({
    queryKey: clave,
    enabled: Boolean(userId),
    queryFn: async (): Promise<AvisoMeGusta[]> => {
      const { data, error } = await supabase.rpc("mis_avisos_me_gusta");
      if (error) throw error;
      return (Array.isArray(data) ? (data as AvisoMeGusta[]) : []).map((a) => ({
        ...a,
        cantidad: Number(a.cantidad) || 0,
        nuevos: Number(a.nuevos) || 0,
      }));
    },
  });

  useEffect(() => {
    if (!userId) return;
    const id = setInterval(() => void query.refetch(), POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  /**
   * "Ya los vi" hasta el último me gusta que se mostró. Mientras responde la
   * base, lo mostrado deja de contar como nuevo (el número rojo se borra al
   * toque); después se vuelve a pedir la lista.
   */
  const marcarVistos = useCallback(
    async (hasta: string | null) => {
      queryClient.setQueryData<AvisoMeGusta[]>(clave, (actual) =>
        actual?.map((a) => (hasta && new Date(a.ultimo_at) <= new Date(hasta) ? { ...a, nuevos: 0 } : a))
      );
      await supabase.rpc("marcar_avisos_me_gusta_vistos", { p_hasta: hasta });
      await queryClient.invalidateQueries({ queryKey: clave });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, userId]
  );

  const avisos = query.data ?? [];
  return {
    avisos,
    nuevos: totalNuevos(avisos),
    cargando: query.isLoading,
    /** false si la base no tiene todavía las funciones (o falló sin datos previos): la campanita no se muestra. */
    disponible: !(query.isError && !query.data),
    marcarVistos,
  };
}
