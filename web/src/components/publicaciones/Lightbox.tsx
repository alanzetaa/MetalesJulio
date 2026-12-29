import type { MouseEvent } from "react";
import { FotoPublicacion } from "../ui/FotoPublicacion";
import { Icono } from "../ui/Icono";

interface LightboxProps {
  fotoPaths: string[] | null;
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  /** Para fotos de la carpeta privada: foto -> link firmado (ver useUrlsFirmadas). */
  urls?: Record<string, string>;
}

export function Lightbox({ fotoPaths, index, onClose, onIndexChange, urls }: LightboxProps) {
  if (!fotoPaths || !fotoPaths.length) return null;
  const haySeveras = fotoPaths.length > 1;

  function handleOverlayClick(e: MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  function prev() {
    onIndexChange((index - 1 + fotoPaths!.length) % fotoPaths!.length);
  }

  function next() {
    onIndexChange((index + 1) % fotoPaths!.length);
  }

  return (
    <div className="modal-overlay open" onMouseDown={handleOverlayClick}>
      <div className="lightbox-inner">
        <button type="button" className="lightbox-close" aria-label="Cerrar" onClick={onClose}>
          <Icono nombre="cerrar" tamano={28} />
        </button>
        <button
          type="button"
          className="lightbox-nav lightbox-prev"
          aria-label="Foto anterior"
          hidden={!haySeveras}
          onClick={prev}
        >
          <Icono nombre="anterior" tamano={22} />
        </button>
        <FotoPublicacion
          className="lightbox-img"
          path={fotoPaths[index]}
          lazy={false}
          src={urls ? (urls[fotoPaths[index]] ?? "") : undefined}
        />
        <button
          type="button"
          className="lightbox-nav lightbox-next"
          aria-label="Foto siguiente"
          hidden={!haySeveras}
          onClick={next}
        >
          <Icono nombre="siguiente" tamano={22} />
        </button>
        <span className="lightbox-counter">{haySeveras ? `${index + 1} / ${fotoPaths.length}` : ""}</span>
      </div>
    </div>
  );
}
