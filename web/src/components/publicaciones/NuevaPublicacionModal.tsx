import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "../ui/Modal";
import { supabase, FOTOS_BUCKET } from "../../lib/supabaseClient";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { CATEGORIES } from "../../constants/categories";
import { MAX_FOTOS, MAX_FOTO_BYTES, FOTO_CACHE_CONTROL, buildFotoPath } from "../../utils/publicaciones";
import { contieneInsulto } from "../../utils/moderacion";
import { capitalizarOracion } from "../../utils/format";
import { comprimirImagen, FotoNoSoportadaError } from "../../utils/imageCompression";
import type { TipoPublicacion } from "../../lib/database.types";
import { publicacionSchema, type PublicacionFormValues } from "./publicacionSchema";

interface NuevaPublicacionModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function NuevaPublicacionModal({ open, onClose, onCreated }: NuevaPublicacionModalProps) {
  const { session } = useAuth();
  const { showToast } = useToast();
  const [tipo, setTipo] = useState<TipoPublicacion>("ofrezco");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  // Comprimir (y sobre todo convertir una HEIC) tarda unos segundos: mientras
  // tanto no se deja publicar, porque saldría sin las fotos. El contador
  // descarta el resultado de una selección vieja si la persona eligió otras
  // fotos (o cerró el modal) antes de que terminara.
  const [procesando, setProcesando] = useState(false);
  const seleccionRef = useRef(0);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PublicacionFormValues>({
    resolver: zodResolver(publicacionSchema),
    defaultValues: { titulo: "", categoria: "", descripcion: "" },
  });

  function handleClose() {
    reset({ titulo: "", categoria: "", descripcion: "" });
    setTipo("ofrezco");
    seleccionRef.current++;
    setProcesando(false);
    setFiles([]);
    reemplazarPreviews([]);
    onClose();
  }

  function reemplazarPreviews(nuevos: File[]) {
    setPreviews((viejas) => {
      viejas.forEach((url) => URL.revokeObjectURL(url));
      return nuevos.map((f) => URL.createObjectURL(f));
    });
  }

  async function handleFotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const elegidos = Array.from(input.files ?? []).slice(0, MAX_FOTOS);
    if ((input.files?.length ?? 0) > MAX_FOTOS) {
      showToast(`Máximo ${MAX_FOTOS} fotos — se van a usar las primeras ${MAX_FOTOS}.`);
    }
    const seleccion = ++seleccionRef.current;
    setProcesando(true);
    // Se comprime acá (al elegir), no recién al subir, para que la
    // vista previa ya muestre lo que realmente se va a subir — ver
    // reglas.md ("Compresión de fotos").
    let comprimidos: File[];
    try {
      comprimidos = await Promise.all(elegidos.map((f) => comprimirImagen(f)));
    } catch (err) {
      if (seleccion !== seleccionRef.current) return;
      setProcesando(false);
      input.value = "";
      setFiles([]);
      reemplazarPreviews([]);
      showToast(err instanceof FotoNoSoportadaError ? err.message : "No pudimos procesar esas fotos.");
      return;
    }
    if (seleccion !== seleccionRef.current) return;
    setProcesando(false);
    setFiles(comprimidos);
    reemplazarPreviews(comprimidos);
  }

  async function onSubmit(values: PublicacionFormValues) {
    if (!session) return;
    if (contieneInsulto(values.titulo) || contieneInsulto(values.descripcion)) {
      showToast("El título o la descripción contienen lenguaje que no está permitido.");
      return;
    }
    if (files.some((f) => f.size > MAX_FOTO_BYTES)) {
      showToast("Cada foto no puede pesar más de 5MB.");
      return;
    }

    setSubiendo(true);
    let fotoPaths: string[] = [];
    if (files.length) {
      const uploads = await Promise.all(
        files.map(async (file) => {
          const path = buildFotoPath(session.user.id, file.name);
          const res = await supabase.storage.from(FOTOS_BUCKET).upload(path, file, { cacheControl: FOTO_CACHE_CONTROL });
          return { res, path };
        })
      );
      const fallo = uploads.find((u) => u.res.error);
      if (fallo?.res.error) {
        setSubiendo(false);
        showToast(`Error al subir una foto: ${fallo.res.error.message}`);
        return;
      }
      fotoPaths = uploads.map((u) => u.path);
    }

    const { error } = await supabase.from("publicaciones").insert({
      user_id: session.user.id,
      titulo: capitalizarOracion(values.titulo),
      categoria: values.categoria,
      descripcion: values.descripcion ? capitalizarOracion(values.descripcion) : null,
      tipo,
      foto_paths: fotoPaths,
    });
    setSubiendo(false);
    if (error) {
      showToast(`Error al publicar: ${error.message}`);
      return;
    }
    showToast("¡Publicación creada!");
    handleClose();
    onCreated();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Nueva publicación" maxWidth={460} sinEscape>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
        <div className="form-row">
          <div className="field">
            <label>¿Qué es esta publicación? *</label>
            <div className="tipo-toggle">
              <button
                type="button"
                className={"tipo-toggle-btn" + (tipo === "ofrezco" ? " active" : "")}
                onClick={() => setTipo("ofrezco")}
              >
                Ofrezco
              </button>
              <button
                type="button"
                className={"tipo-toggle-btn" + (tipo === "busco" ? " active" : "")}
                onClick={() => setTipo("busco")}
              >
                Busco
              </button>
            </div>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="pubTitulo">Título *</label>
            <input id="pubTitulo" placeholder="Ej: Mate de alpaca con virola grabada" maxLength={300} {...register("titulo")} />
            {errors.titulo && <p className="field-error">{errors.titulo.message}</p>}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="pubCategoria">Rubro *</label>
            <select id="pubCategoria" {...register("categoria")}>
              <option value="">Elegí un rubro</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {errors.categoria && <p className="field-error">{errors.categoria.message}</p>}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="pubDescripcion">Descripción</label>
            <textarea
              id="pubDescripcion"
              rows={3}
              placeholder="Contá los detalles de este trabajo o artesanía"
              maxLength={5000}
              {...register("descripcion")}
            />
            <p className="hint">
              Se ve en la comunidad, también para quien no tiene cuenta. No pongas teléfonos, mails ni direcciones: te
              escriben por mensaje.
            </p>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="pubFoto">Fotos (opcional, hasta {MAX_FOTOS})</label>
            <div className="file-input-label">
              <label htmlFor="pubFoto" className="btn btn-outline-dark">
                Elegir fotos
              </label>
              <span className="file-input-status">
                {procesando
                  ? "Procesando fotos…"
                  : files.length > 0 ? `${files.length} foto${files.length === 1 ? "" : "s"} elegida${files.length === 1 ? "" : "s"}` : "Ninguna foto elegida"}
              </span>
            </div>
            <input
              id="pubFoto"
              type="file"
              accept="image/*"
              multiple
              className="visually-hidden"
              onChange={(e) => void handleFotoChange(e)}
            />
            <p className="hint">
              Fotos del trabajo o artesanía. Máximo {MAX_FOTOS}, 5MB cada una. Se ven también sin cuenta.
            </p>
            <div className="pub-foto-preview-row">
              {previews.map((src) => (
                <img key={src} src={src} alt="" />
              ))}
            </div>
          </div>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-outline-dark" onClick={handleClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-dark" disabled={subiendo || procesando}>
            Publicar
          </button>
        </div>
      </form>
    </Modal>
  );
}
