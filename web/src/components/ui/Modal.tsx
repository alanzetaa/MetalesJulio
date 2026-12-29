import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Icono } from "./Icono";

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title: ReactNode;
  /** Si es true, no se muestra la "x" de cerrar, no se cierra clickeando afuera ni con Escape. */
  blocking?: boolean;
  /**
   * Si es true, Escape no lo cierra (la "x" y el clic afuera sí). Para los
   * formularios largos (publicar, editar, denunciar): una tecla fácil de tocar
   * sin querer no tiene que borrar lo escrito.
   */
  sinEscape?: boolean;
  maxWidth?: number;
  children: ReactNode;
}

/**
 * Modales abiertos, del de más abajo al de más arriba (por ejemplo, los
 * Términos abiertos desde otro modal): Escape cierra solo el de arriba.
 */
const abiertos: string[] = [];
/**
 * El último elemento al que un modal le devolvió el foco al cerrarse. Sirve
 * cuando el botón que abrió un modal ya no existe: por ejemplo, "Ya tengo
 * cuenta" del cartel "Sumate", que se cierra al abrir el ingreso. Sin esto,
 * al cerrar el ingreso el foco quedaba en ninguna parte (body).
 */
let ultimoFocoDevuelto: HTMLElement | null = null;

export function Modal(props: ModalProps) {
  if (!props.open) return null;
  return <ModalAbierto {...props} />;
}

/**
 * Montado solo mientras el modal está abierto: así "abrir" y "cerrar" son
 * montar y desmontar, y el foco se maneja en un solo efecto.
 */
function ModalAbierto({ onClose, title, blocking, sinEscape, maxWidth = 420, children }: ModalProps) {
  const id = useId();
  const idTitulo = `${id}-titulo`;
  const dialogoRef = useRef<HTMLDivElement | null>(null);
  // El elemento que tenía el foco al abrirse (casi siempre, el botón que lo
  // abrió). Se toma al dibujarlo por primera vez, antes de que nada de adentro
  // del modal pueda tomar el foco.
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  // El modal de nueva contraseña no tiene "x" a propósito (hay que terminar el
  // cambio): sin onClose, o con blocking, Escape tampoco lo cierra.
  const cerrable = !blocking && Boolean(onClose);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    abiertos.push(id);
    const dialogo = dialogoRef.current;
    if (dialogo && !dialogo.contains(document.activeElement)) dialogo.focus();
    return () => {
      const i = abiertos.lastIndexOf(id);
      if (i !== -1) abiertos.splice(i, 1);
      // Al cerrar, el foco vuelve a donde estaba (si ese elemento sigue en la
      // página: por ejemplo, el link de un modal que se cerró a la vez).
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
        ultimoFocoDevuelto = opener;
      } else if (ultimoFocoDevuelto?.isConnected) {
        ultimoFocoDevuelto.focus();
      }
    };
  }, [id, opener]);

  useEffect(() => {
    if (!cerrable || sinEscape) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      if (abiertos[abiertos.length - 1] !== id) return;
      e.preventDefault();
      onCloseRef.current?.();
    }
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [cerrable, sinEscape, id]);

  function handleOverlayClick(e: MouseEvent<HTMLDivElement>) {
    if (cerrable && e.target === e.currentTarget) onClose?.();
  }

  return (
    <div className="modal-overlay open" onMouseDown={handleOverlayClick}>
      <div
        className="modal"
        style={{ maxWidth }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? idTitulo : undefined}
        tabIndex={-1}
        ref={dialogoRef}
      >
        <div className="modal-header">
          <h3 id={idTitulo}>{title}</h3>
          {cerrable && (
            <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>
              <Icono nombre="cerrar" tamano={20} />
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
