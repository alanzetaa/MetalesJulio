import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useToast } from "../context/ToastContext";
import { comprimirImagen, esHeic, FotoNoSoportadaError } from "../utils/imageCompression";
import { MAX_FOTO_BYTES } from "../utils/publicaciones";

export interface FotoElegida {
  file: File;
  /** Vista previa local (URL.createObjectURL), se libera al quitarla. */
  url: string;
}

/**
 * Fotos para adjuntar a un mensaje de "Contactá a un administrador". Mismos
 * límites que las fotos de una publicación: se comprimen al elegirlas (la
 * vista previa ya muestra lo que se va a subir, sin los datos de la cámara),
 * 5MB como mucho cada una. A diferencia de "Nueva publicación", se van
 * sumando de a una o de a varias hasta el máximo, como en un chat.
 */
export function useSelectorFotos(max: number) {
  const { showToast } = useToast();
  const [fotos, setFotos] = useState<FotoElegida[]>([]);
  const [procesando, setProcesando] = useState(false);
  // Descarta el resultado de una selección vieja si se limpió (o se envió)
  // mientras se comprimía.
  const seleccionRef = useRef(0);
  const fotosRef = useRef<FotoElegida[]>([]);
  fotosRef.current = fotos;

  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  async function agregar(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const elegidos = Array.from(input.files ?? []);
    // Para poder volver a elegir la misma foto después de quitarla.
    input.value = "";
    if (!elegidos.length) return;
    if (elegidos.some((f) => !f.type.startsWith("image/") && !esHeic(f))) {
      showToast("Solo se pueden mandar fotos.");
      return;
    }
    const lugar = max - fotosRef.current.length;
    if (lugar <= 0) {
      showToast(`Podés mandar hasta ${max} fotos por mensaje.`);
      return;
    }
    if (elegidos.length > lugar) {
      showToast(`Podés mandar hasta ${max} fotos por mensaje: se van a usar las primeras.`);
    }
    const seleccion = ++seleccionRef.current;
    setProcesando(true);
    let comprimidos: File[];
    try {
      comprimidos = await Promise.all(elegidos.slice(0, lugar).map((f) => comprimirImagen(f)));
    } catch (err) {
      if (seleccion !== seleccionRef.current) return;
      setProcesando(false);
      showToast(err instanceof FotoNoSoportadaError ? err.message : "No pudimos procesar esas fotos.");
      return;
    }
    if (seleccion !== seleccionRef.current) return;
    setProcesando(false);
    if (comprimidos.some((f) => f.size > MAX_FOTO_BYTES)) {
      showToast("Cada foto no puede pesar más de 5MB.");
      return;
    }
    const nuevas = comprimidos.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setFotos((previas) => {
      const todas = [...previas, ...nuevas];
      todas.slice(max).forEach((f) => URL.revokeObjectURL(f.url));
      return todas.slice(0, max);
    });
  }

  function quitar(indice: number) {
    setFotos((previas) => {
      const quitada = previas[indice];
      if (quitada) URL.revokeObjectURL(quitada.url);
      return previas.filter((_, i) => i !== indice);
    });
  }

  function limpiar() {
    seleccionRef.current++;
    setProcesando(false);
    setFotos((previas) => {
      previas.forEach((f) => URL.revokeObjectURL(f.url));
      return [];
    });
  }

  return { fotos, procesando, agregar, quitar, limpiar };
}
