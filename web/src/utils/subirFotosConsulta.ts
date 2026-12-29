import { supabase, CONSULTAS_BUCKET } from "../lib/supabaseClient";
import { buildFotoPath } from "./publicaciones";

export const ERROR_SUBIR_FOTO = "No se pudo subir una foto. Probá con otra (JPG o PNG, de hasta 5MB).";

/**
 * Sube las fotos de un mensaje de "Contactá a un administrador" a la carpeta
 * privada, dentro de la carpeta de la persona de la charla ({usuario_id}/...):
 * la base solo acepta fotos de esa carpeta en esa charla, también en las
 * respuestas de HQ. Si alguna falla, borra las que sí subió y no devuelve
 * ninguna (el mensaje no se manda a medias).
 */
export async function subirFotosConsulta(
  carpeta: string,
  files: File[]
): Promise<{ paths: string[]; error: string | null }> {
  if (!files.length) return { paths: [], error: null };
  const subidas = await Promise.all(
    files.map(async (file) => {
      const path = buildFotoPath(carpeta, file.name);
      const { error } = await supabase.storage.from(CONSULTAS_BUCKET).upload(path, file, {
        contentType: file.type || "image/jpeg",
      });
      return { path, error };
    })
  );
  if (subidas.some((s) => s.error)) {
    await borrarFotosSueltas(subidas.filter((s) => !s.error).map((s) => s.path));
    return { paths: [], error: ERROR_SUBIR_FOTO };
  }
  return { paths: subidas.map((s) => s.path), error: null };
}

/**
 * Borra fotos que se subieron para un mensaje que al final no se mandó. La
 * base solo deja borrar fotos que no quedaron en ningún mensaje: lo que ya se
 * mandó no se puede borrar.
 */
export async function borrarFotosSueltas(paths: string[]): Promise<void> {
  if (!paths.length) return;
  await supabase.storage.from(CONSULTAS_BUCKET).remove(paths);
}
