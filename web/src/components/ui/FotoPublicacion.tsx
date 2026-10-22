import { useState } from "react";
import { fotoUrl } from "../../lib/supabaseClient";

interface FotoPublicacionProps {
  path: string;
  className?: string;
  // Las miniaturas de las cards se cargan recién cuando están por entrar
  // en pantalla; el lightbox (una sola foto, la que se pidió ver) no.
  lazy?: boolean;
  onClick?: () => void;
}

/**
 * Foto de una publicación desde Storage. Si el navegador no la puede
 * mostrar (por ejemplo una HEIC vieja de iPhone en Chrome, ver reglas.md
 * "Fotos HEIC"), muestra un aviso en vez del ícono de imagen rota.
 */
export function FotoPublicacion({ path, className, lazy = true, onClick }: FotoPublicacionProps) {
  const [rotaPath, setRotaPath] = useState<string | null>(null);

  if (rotaPath === path) {
    return (
      <span
        className={"foto-no-disponible" + (className ? ` ${className}` : "")}
        role="img"
        aria-label="Foto no disponible"
        onClick={onClick}
      >
        Foto no disponible
      </span>
    );
  }

  return (
    <img
      className={className}
      src={fotoUrl(path)}
      alt=""
      loading={lazy ? "lazy" : "eager"}
      decoding="async"
      onClick={onClick}
      onError={() => setRotaPath(path)}
    />
  );
}
