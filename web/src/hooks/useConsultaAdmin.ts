import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import type { ConsultaAdminRow } from "../lib/database.types";
import { fotosValidas } from "../utils/fotosValidas";
import { mensajeErrorConsulta } from "../utils/consultas";
import { borrarFotosSueltas, subirFotosConsulta } from "../utils/subirFotosConsulta";

export function consultaAdminKey(userId: string | undefined) {
  return ["consultaAdmin", userId];
}

/**
 * La charla de quien mira con "el administrador" (HQ Metales) -- ver
 * reglas.md, "Contactá a un administrador". La usan el renglón fijo de
 * "Mensajes" (para el resumen) y la ventana de la charla (con marcarLeidas:
 * al abrirla, las respuestas de HQ quedan leídas).
 */
export function useConsultaAdmin({ marcarLeidas = false }: { marcarLeidas?: boolean } = {}) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const queryKey = consultaAdminKey(userId);

  const query = useQuery({
    queryKey,
    enabled: Boolean(userId),
    queryFn: async (): Promise<ConsultaAdminRow[]> => {
      const { data, error } = await supabase
        .from("consultas_admin")
        .select("id, usuario_id, de_admin, cuerpo, foto_paths, created_at, leido_at")
        .eq("usuario_id", userId as string)
        .order("created_at", { ascending: true });
      // Sin la tabla todavía (el sitio nuevo se publica unos minutos antes de
      // correr el SQL) o sin conexión: como si no hubiera escrito nunca.
      if (error) return [];
      return (data ?? []).map((f) => ({ ...f, foto_paths: fotosValidas(f.foto_paths) }));
    },
  });

  useEffect(() => {
    if (!marcarLeidas || !userId || !query.data) return;
    if (!query.data.some((f) => f.de_admin && !f.leido_at)) return;
    void supabase
      .from("consultas_admin")
      .update({ leido_at: new Date().toISOString() })
      .eq("usuario_id", userId)
      .eq("de_admin", true)
      .is("leido_at", null)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ["unreadCount", userId] });
        void queryClient.invalidateQueries({ queryKey: consultaAdminKey(userId) });
      });
  }, [marcarLeidas, query.data, userId, queryClient]);

  async function enviar(cuerpo: string, fotos: File[]): Promise<{ error: string | null }> {
    if (!userId) return { error: "Tenés que ingresar para escribir." };
    const { paths, error: errorFotos } = await subirFotosConsulta(userId, fotos);
    if (errorFotos) return { error: errorFotos };
    const { error } = await supabase.from("consultas_admin").insert({ usuario_id: userId, cuerpo, foto_paths: paths });
    if (error) {
      await borrarFotosSueltas(paths);
      return { error: mensajeErrorConsulta(error) };
    }
    void queryClient.invalidateQueries({ queryKey: consultaAdminKey(userId) });
    return { error: null };
  }

  return { filas: query.data ?? [], isLoading: query.isLoading, enviar };
}
