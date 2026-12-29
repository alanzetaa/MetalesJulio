import { Modal } from "../ui/Modal";
import type { AccionSinCuenta } from "../../lib/visitas";

// Escribir pide además el perfil completo (con DNI): se avisa de entrada
// para que nadie se sorprenda después de crear la cuenta.
const TEXTO_ACCION: Record<AccionSinCuenta, string> = {
  me_gusta: "Para dar me gusta, necesitás una cuenta.",
  guardar: "Para guardar publicaciones, necesitás una cuenta.",
  mensaje: "Para escribirle a alguien de la comunidad, necesitás una cuenta y completar tu perfil con tu DNI.",
};

interface Props {
  /** null = cerrado */
  accion: AccionSinCuenta | null;
  onClose: () => void;
  onCrearCuenta: () => void;
  onIngresar: () => void;
}

/**
 * Lo que ve un visitante sin cuenta cuando intenta dar me gusta, guardar o
 * mandar un mensaje (ver reglas.md, "Comunidad abierta"): mirar es libre,
 * participar pide cuenta, igual que siempre.
 */
export function SumateModal({ accion, onClose, onCrearCuenta, onIngresar }: Props) {
  return (
    <Modal open={accion !== null} onClose={onClose} title="Sumate a la comunidad">
      <p style={{ marginTop: 0 }}>
        {accion ? `${TEXTO_ACCION[accion]} ` : ""}Registrarte es gratis.
      </p>
      <div className="form-actions">
        <button type="button" className="btn btn-outline-dark" onClick={onIngresar}>
          Ya tengo cuenta
        </button>
        <button type="button" className="btn btn-dark" onClick={onCrearCuenta}>
          Crear mi cuenta
        </button>
      </div>
    </Modal>
  );
}
