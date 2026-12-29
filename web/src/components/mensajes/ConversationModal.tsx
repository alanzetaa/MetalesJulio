import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useConversationThread, type ConversationTarget } from "../../hooks/useConversationThread";
import { formatFecha, iniciales } from "../../utils/format";
import { TERMINOS_VERSION_ACTUAL } from "../../constants/terminos";
import { contieneInsulto } from "../../utils/moderacion";
import { Icono } from "../ui/Icono";

interface ConversationModalProps {
  target: ConversationTarget | null;
  onClose: () => void;
}

export function ConversationModal({ target, onClose }: ConversationModalProps) {
  const { session, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { messages, isLoading, sendMessage } = useConversationThread(target);
  // Igual que "Mis publicaciones": mandar mensajes exige haber aceptado la
  // versión ACTUAL de los Términos y Condiciones (ver reglas.md). La policy
  // insert_mensajes lo exige igual del lado del servidor.
  const puedeEnviar = profile?.terminos_version_aceptada === TERMINOS_VERSION_ACTUAL;
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  // A otra persona solo se llega por una publicación (ver reglas.md): el
  // perfil de quien no tiene ninguna publicación a la vista no existe para el
  // resto. En una conversación sobre una publicación propia, quien escribió
  // puede no tener publicaciones: entonces su nombre va sin enlace, en vez de
  // llevar a "No encontramos este perfil".
  const otraId = target?.otraId;
  const { data: perfilVisible = false } = useQuery({
    queryKey: ["perfilVisible", otraId],
    enabled: Boolean(otraId),
    queryFn: async () => {
      const { data } = await supabase.from("perfil_publico").select("id").eq("id", otraId as string).maybeSingle();
      return Boolean(data);
    },
  });

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    setBody("");
  }, [target?.publicacionId, target?.otraId]);

  if (!target) return null;

  function handleOverlayClick(e: MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  function irAlPerfil() {
    onClose();
    navigate(`/perfil/${target!.otraId}`);
  }

  function irALaPublicacion() {
    onClose();
    // Si la publicación es propia, está en "Mis publicaciones" (antes llevaba
    // al perfil de la otra persona, donde no estaba).
    navigate(target!.publicacionEsMia ? "/publicaciones" : `/perfil/${target!.otraId}#pub-${target!.publicacionId}`);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cuerpo = body.trim();
    if (!cuerpo) return;
    if (contieneInsulto(cuerpo)) {
      showToast("Ese mensaje contiene lenguaje que no está permitido.");
      return;
    }
    setSending(true);
    const { error } = await sendMessage(cuerpo);
    setSending(false);
    if (!error) {
      setBody("");
      return;
    }
    showToast(
      error.message.indexOf("personas nuevas por hora") !== -1
        ? "Alcanzaste el límite de mensajes a personas nuevas por hora. Podés seguir escribiéndole a alguien con quien ya hablaste, o esperar un rato."
        : error.message.indexOf("row-level security") !== -1
          ? // La base solo deja escribir con una publicación de por medio: al
            // autor de una publicación a la vista, o a quien ya le escribió a
            // uno. Pasa si la publicación se borró antes de que respondieran.
            "No se pudo enviar el mensaje: la publicación ya no está disponible."
          : `Error al enviar: ${error.message}`
    );
  }

  return (
    <div className="modal-overlay open" onMouseDown={handleOverlayClick}>
      <div className="modal" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="conv-avatar">{iniciales(target.otraNombre)}</span>
            <div>
              <h3>
                {perfilVisible ? (
                  <button type="button" className="link-btn" onClick={irAlPerfil}>
                    {target.otraNombre}
                  </button>
                ) : (
                  target.otraNombre
                )}
              </h3>
              <p className="hint" style={{ margin: "2px 0 0" }}>
                Sobre:{" "}
                <button type="button" className="link-btn" onClick={irALaPublicacion}>
                  {target.publicacionTitulo}
                </button>
              </p>
            </div>
          </div>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>
            <Icono nombre="cerrar" tamano={20} />
          </button>
        </div>
        <div className="modal-body">
          <div className="msg-thread" ref={threadRef}>
            {isLoading ? (
              <div className="hint">Cargando…</div>
            ) : messages.length === 0 ? (
              <div className="hint">Todavía no hay mensajes en esta conversación. ¡Escribí el primero!</div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={"msg-bubble " + (m.remitente_id === session?.user.id ? "msg-bubble-mine" : "msg-bubble-other")}
                >
                  {m.cuerpo}
                  <span className="msg-bubble-fecha">{formatFecha(m.created_at)}</span>
                </div>
              ))
            )}
          </div>
          {puedeEnviar ? (
            <form className="msg-compose" onSubmit={(e) => void handleSubmit(e)}>
              <textarea
                rows={2}
                placeholder="Escribí tu mensaje..."
                required
                maxLength={5000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <button type="submit" className="btn btn-dark" disabled={sending}>
                Enviar
              </button>
            </form>
          ) : (
            <p className="hint" style={{ margin: 0 }}>
              Para mandar mensajes, primero tenés que aceptar los Términos y Condiciones (actualizados) en{" "}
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
        </div>
      </div>
    </div>
  );
}
