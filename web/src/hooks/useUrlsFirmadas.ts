import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase, CONSULTAS_BUCKET } from "../lib/supabaseClient";

const VENCE_EN_SEGUNDOS = 60 * 60;
// Se piden de nuevo antes de que venzan, mientras la ventana siga abierta.
const RENOVAR_MS = 50 * 60 * 1000;

/**
 * Links para ver las fotos de "Contactá a un administrador". Esa carpeta es
 * privada: cada foto se ve con un link firmado que vence a la hora, y la base
 * solo se lo da a la persona que la mandó (o a la que le contestaron) y a HQ
 * Metales. Devuelve un mapa foto → link; una foto que no se pudo firmar (por
 * ejemplo, porque ya no existe) no aparece, y se muestra "Foto no disponible".
 */
export function useUrlsFirmadas(paths: string[]) {
  const unicas = [...new Set(paths)].sort();
  return useQuery({
    queryKey: ["urlsFirmadas", CONSULTAS_BUCKET, unicas],
    enabled: unicas.length > 0,
    staleTime: RENOVAR_MS,
    refetchInterval: RENOVAR_MS,
    // Cuando llega una foto nueva a la charla, las que ya se veían siguen a la
    // vista mientras se pide el link de la nueva.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data } = await supabase.storage.from(CONSULTAS_BUCKET).createSignedUrls(unicas, VENCE_EN_SEGUNDOS);
      const mapa: Record<string, string> = {};
      for (const d of data ?? []) {
        if (d.path && d.signedUrl && !d.error) mapa[d.path] = d.signedUrl;
      }
      return mapa;
    },
  });
}
