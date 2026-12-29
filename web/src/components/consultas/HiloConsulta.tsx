import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useUrlsFirmadas } from "../../hooks/useUrlsFirmadas";
import { useLightbox } from "../../hooks/useLightbox";
import { formatFecha } from "../../utils/format";
import { fotosValidas } from "../../utils/fotosValidas";
import { NOMBRE_ADMINISTRADOR, ordenarCharla } from "../../utils/consultas";
import { FotoPublicacion } from "../ui/FotoPublicacion";
import { Lightbox } from "../publicaciones/Lightbox";

export interface MensajeDeCharla {
  id: string;
  de_admin: boolean;
  cuerpo: string;
  foto_paths: string[] | null;
  created_at: string;
}

interface HiloConsultaProps {
  filas: MensajeDeCharla[];
  /**
   * Desde dónde se mira: la persona (sus mensajes a la derecha) o HQ Metales
   * (las respuestas del administrador a la derecha, y cada burbuja dice quién
   * escribió).
   */
  lado: "persona" | "hq";
  nombrePersona?: string;
  cargando?: boolean;
  vacio: ReactNode;
}

/**
 * La charla con el administrador, con las fotos de cada mensaje (de la
 * carpeta privada, con link firmado). Tocar una foto la abre grande.
 */
export function HiloConsulta({ filas, lado, nombrePersona, cargando, vacio }: HiloConsultaProps) {
  const hilo = ordenarCharla(filas);
  const todasLasFotos = hilo.flatMap((m) => fotosValidas(m.foto_paths));
  const { data: urls, isFetching: pidiendoLinks } = useUrlsFirmadas(todasLasFotos);
  const lightbox = useLightbox();
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [hilo.length]);

  return (
    <>
      <div className="msg-thread" ref={threadRef}>
        {cargando ? (
          <div className="hint">Cargando…</div>
        ) : hilo.length === 0 ? (
          <div className="hint">{vacio}</div>
        ) : (
          hilo.map((m) => {
            const mio = lado === "hq" ? m.de_admin : !m.de_admin;
            const fotos = fotosValidas(m.foto_paths);
            return (
              <div key={m.id} className={"msg-bubble " + (mio ? "msg-bubble-mine" : "msg-bubble-other")}>
                {lado === "hq" && (
                  <strong className="msg-bubble-autor">{m.de_admin ? NOMBRE_ADMINISTRADOR : nombrePersona}</strong>
                )}
                {m.cuerpo}
                {fotos.length > 0 && (
                  <span className="consulta-fotos">
                    {fotos.map((p, i) => (
                      <button
                        key={p}
                        type="button"
                        className="consulta-foto"
                        aria-label={`Ver foto ${i + 1} de ${fotos.length}`}
                        onClick={() => lightbox.open(fotos, i)}
                      >
                        {urls?.[p] ? (
                          <FotoPublicacion path={p} src={urls[p]} />
                        ) : pidiendoLinks ? (
                          <span className="consulta-foto-cargando" aria-hidden="true" />
                        ) : (
                          <FotoPublicacion path={p} src="" />
                        )}
                      </button>
                    ))}
                  </span>
                )}
                <span className="msg-bubble-fecha">{formatFecha(m.created_at)}</span>
              </div>
            );
          })
        )}
      </div>
      {/* En el body, encima de todo, y no adentro de la ventana de la charla
          (que tiene su propio scroll). */}
      {lightbox.fotos &&
        createPortal(
          <Lightbox
            fotoPaths={lightbox.fotos}
            index={lightbox.index}
            onClose={lightbox.close}
            onIndexChange={lightbox.setIndex}
            urls={urls ?? {}}
          />,
          document.body
        )}
    </>
  );
}
