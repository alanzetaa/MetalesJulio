import type { ChangeEvent } from "react";
import type { FotoElegida } from "../../hooks/useSelectorFotos";
import { Icono } from "../ui/Icono";

interface SelectorFotosProps {
  id: string;
  fotos: FotoElegida[];
  max: number;
  procesando: boolean;
  deshabilitado?: boolean;
  onAgregar: (e: ChangeEvent<HTMLInputElement>) => void;
  onQuitar: (indice: number) => void;
}

/** Botón para sumar fotos a un mensaje, con la vista previa de cada una y su "x". */
export function SelectorFotos({ id, fotos, max, procesando, deshabilitado, onAgregar, onQuitar }: SelectorFotosProps) {
  const lleno = fotos.length >= max;
  return (
    <div className="consulta-selector">
      {fotos.map((f, i) => (
        <span key={f.url} className="consulta-preview">
          <img src={f.url} alt={`Foto ${i + 1} elegida`} />
          <button type="button" aria-label={`Quitar la foto ${i + 1}`} onClick={() => onQuitar(i)} disabled={deshabilitado}>
            <Icono nombre="cerrar" tamano={13} />
          </button>
        </span>
      ))}
      {!lleno && (
        <label
          htmlFor={id}
          className={"btn btn-outline-dark consulta-sumar-foto" + (procesando || deshabilitado ? " is-disabled" : "")}
          aria-disabled={procesando || deshabilitado ? true : undefined}
        >
          {procesando ? "Procesando foto…" : fotos.length ? "Sumar otra foto" : "Sumar fotos"}
        </label>
      )}
      <input
        id={id}
        type="file"
        accept="image/*"
        multiple
        className="visually-hidden"
        disabled={procesando || deshabilitado || lleno}
        onChange={onAgregar}
      />
      <span className="consulta-selector-hint">Hasta {max} fotos.</span>
    </div>
  );
}
