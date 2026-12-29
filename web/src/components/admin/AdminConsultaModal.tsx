import { useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useToast } from "../../context/ToastContext";
import { useSelectorFotos } from "../../hooks/useSelectorFotos";
import type { AdminConsultaRow } from "../../lib/database.types";
import { MAX_FOTOS_CONSULTA, MAX_LARGO_CONSULTA } from "../../utils/consultas";
import { borrarFotosSueltas, subirFotosConsulta } from "../../utils/subirFotosConsulta";
import { Modal } from "../ui/Modal";
import { HiloConsulta } from "../consultas/HiloConsulta";
import { SelectorFotos } from "../consultas/SelectorFotos";

export interface AdminConsultaTarget {
  usuarioId: string;
  nombre: string;
}

interface AdminConsultaModalProps {
  target: AdminConsultaTarget | null;
  /** Todas las consultas ya cargadas en HQ: el hilo se arma filtrando acá. */
  consultas: AdminConsultaRow[];
  onClose: () => void;
  /** Para volver a pedir los datos de HQ después de contestar. */
  onRespondida: () => void;
}

/**
 * La charla de una persona con "el administrador", vista desde HQ Metales
 * ("Mensajes de la comunidad"), con la caja para contestarle. La respuesta
 * también puede llevar hasta 2 fotos (van a la carpeta de esa persona, que
 * solo ven ella y HQ). Al contestar, a la persona le llega un aviso por mail
 * (notificar-consulta), salvo que haya apagado los avisos en Mi perfil.
 */
export function AdminConsultaModal({ target, consultas, onClose, onRespondida }: AdminConsultaModalProps) {
  if (!target) return null;
  return <Charla key={target.usuarioId} target={target} consultas={consultas} onClose={onClose} onRespondida={onRespondida} />;
}

function Charla({
  target,
  consultas,
  onClose,
  onRespondida,
}: Omit<AdminConsultaModalProps, "target"> & { target: AdminConsultaTarget }) {
  const { showToast } = useToast();
  const selector = useSelectorFotos(MAX_FOTOS_CONSULTA);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const hilo = consultas.filter((c) => c.usuario_id === target.usuarioId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cuerpo = texto.trim();
    if (!cuerpo) {
      showToast("Escribí la respuesta.");
      return;
    }
    setEnviando(true);
    const { paths, error: errorFotos } = await subirFotosConsulta(
      target.usuarioId,
      selector.fotos.map((f) => f.file)
    );
    if (errorFotos) {
      setEnviando(false);
      showToast(errorFotos);
      return;
    }
    const { error } = await supabase.rpc("admin_responder_consulta", {
      p_usuario: target.usuarioId,
      p_cuerpo: cuerpo,
      p_foto_paths: paths,
    });
    if (error) {
      await borrarFotosSueltas(paths);
      setEnviando(false);
      showToast(`Error al responder: ${error.message}`);
      return;
    }
    setEnviando(false);
    setTexto("");
    selector.limpiar();
    showToast("Respuesta enviada.");
    onRespondida();
  }

  return (
    <Modal
      open
      onClose={onClose}
      sinEscape
      maxWidth={480}
      title={
        <>
          {target.nombre} ↔ Administrador
          <p className="hint" style={{ margin: "2px 0 0", fontWeight: 400 }}>
            Consulta al administrador
          </p>
        </>
      }
    >
      <HiloConsulta
        filas={hilo}
        lado="hq"
        nombrePersona={target.nombre}
        vacio="No se encontraron mensajes de esta consulta."
      />
      <form className="consulta-compose" onSubmit={(e) => void handleSubmit(e)}>
        <label htmlFor="respuestaConsulta" className="visually-hidden">
          Respuesta para {target.nombre}
        </label>
        <textarea
          id="respuestaConsulta"
          rows={3}
          placeholder={`Respondele a ${target.nombre}...`}
          maxLength={MAX_LARGO_CONSULTA}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={enviando}
        />
        <div className="consulta-compose-pie">
          <SelectorFotos
            id="respuestaConsultaFotos"
            fotos={selector.fotos}
            max={MAX_FOTOS_CONSULTA}
            procesando={selector.procesando}
            deshabilitado={enviando}
            onAgregar={(e) => void selector.agregar(e)}
            onQuitar={selector.quitar}
          />
          <button type="submit" className="btn btn-dark" disabled={enviando || selector.procesando}>
            {enviando ? "Enviando…" : "Responder"}
          </button>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Le llega como un mensaje del "Administrador", y un aviso por mail (salvo que haya apagado los avisos).
        </p>
      </form>
    </Modal>
  );
}
