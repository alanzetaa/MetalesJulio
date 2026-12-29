import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useConsultaAdmin } from "../../hooks/useConsultaAdmin";
import { useSelectorFotos } from "../../hooks/useSelectorFotos";
import { contieneInsulto } from "../../utils/moderacion";
import { MAX_FOTOS_CONSULTA, MAX_LARGO_CONSULTA, NOMBRE_ADMINISTRADOR } from "../../utils/consultas";
import { Modal } from "../ui/Modal";
import { HiloConsulta } from "./HiloConsulta";
import { SelectorFotos } from "./SelectorFotos";
import logoIcon from "../../assets/logo-icon.png";

interface ConsultaAdminModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * "Contactá a un administrador" (ver reglas.md): la charla de quien mira con
 * HQ Metales, igual que un mensaje pero con hasta 2 fotos. Las fotos solo las
 * ven la persona y HQ.
 */
export function ConsultaAdminModal({ open, onClose }: ConsultaAdminModalProps) {
  if (!open) return null;
  return <Charla onClose={onClose} />;
}

function Charla({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { filas, isLoading, enviar } = useConsultaAdmin({ marcarLeidas: true });
  const selector = useSelectorFotos(MAX_FOTOS_CONSULTA);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cuerpo = texto.trim();
    if (!cuerpo) {
      showToast("Escribí tu consulta.");
      return;
    }
    if (contieneInsulto(cuerpo)) {
      showToast("Ese mensaje contiene lenguaje que no está permitido.");
      return;
    }
    setEnviando(true);
    const { error } = await enviar(
      cuerpo,
      selector.fotos.map((f) => f.file)
    );
    setEnviando(false);
    if (error) {
      showToast(error);
      return;
    }
    setTexto("");
    selector.limpiar();
    showToast("¡Listo! Le llegó al equipo. Te respondemos por acá.");
  }

  return (
    <Modal
      open
      onClose={onClose}
      sinEscape
      maxWidth={480}
      title={
        <span className="consulta-titulo">
          <span className="conv-avatar conv-avatar-admin" aria-hidden="true">
            <img src={logoIcon} alt="" />
          </span>
          <span>
            {NOMBRE_ADMINISTRADOR}
            <span className="hint consulta-subtitulo">Equipo de la Comunidad Metales Julio</span>
          </span>
        </span>
      }
    >
      <HiloConsulta
        filas={filas}
        lado="persona"
        cargando={isLoading}
        vacio={
          <>
            Contanos tu consulta, un problema que tengas con la página o una sugerencia. Podés sumar hasta{" "}
            {MAX_FOTOS_CONSULTA} fotos (por ejemplo, una captura de pantalla). Solo las ve el equipo. Te respondemos por
            acá.
          </>
        }
      />
      {profile ? (
        <form className="consulta-compose" onSubmit={(e) => void handleSubmit(e)}>
          <label htmlFor="consultaTexto" className="visually-hidden">
            Tu mensaje para el administrador
          </label>
          <textarea
            id="consultaTexto"
            rows={3}
            placeholder="Escribí tu mensaje..."
            maxLength={MAX_LARGO_CONSULTA}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={enviando}
          />
          <div className="consulta-compose-pie">
            <SelectorFotos
              id="consultaFotos"
              fotos={selector.fotos}
              max={MAX_FOTOS_CONSULTA}
              procesando={selector.procesando}
              deshabilitado={enviando}
              onAgregar={(e) => void selector.agregar(e)}
              onQuitar={selector.quitar}
            />
            <button type="submit" className="btn btn-dark" disabled={enviando || selector.procesando}>
              {enviando ? "Enviando…" : "Enviar"}
            </button>
          </div>
        </form>
      ) : (
        <p className="hint" style={{ margin: 0 }}>
          Para escribirle al administrador, primero completá tu perfil en{" "}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              onClose();
              navigate("/perfil");
            }}
          >
            Mi perfil
          </button>
          .
        </p>
      )}
    </Modal>
  );
}
