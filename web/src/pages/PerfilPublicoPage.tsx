import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useLightbox } from "../hooks/useLightbox";
import { useLikes, PUBLICACIONES_DE_KEY } from "../hooks/useLikes";
import { useGuardados } from "../hooks/useGuardados";
import { useVisitante } from "../context/VisitanteContext";
import { PublicacionCard } from "../components/comunidad/PublicacionCard";
import { ConversationModal } from "../components/mensajes/ConversationModal";
import { Lightbox } from "../components/publicaciones/Lightbox";
import type { ConversationTarget } from "../hooks/useConversationThread";
import { capitalizarOracion, formatNombrePublico, iniciales } from "../utils/format";
import type { ComunidadPublicacionRow, PerfilPublicoPublicaRow } from "../lib/database.types";

export function PerfilPublicoPage() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // "Volver a los trabajos": si se llegó desde otra página del sitio, vuelve
  // a esa (con la búsqueda como estaba); si se entró directo por un link
  // (Instagram, WhatsApp), no hay a dónde volver dentro del sitio y va a la
  // lista de trabajos. El visitante no tiene el menú de los miembros, así que
  // sin esto solo le quedaba la flecha del navegador.
  // "Hay una página del sitio antes" se lee del número de paso que React
  // Router guarda en el historial (idx): un redirect con replace (por ejemplo
  // al volver del ingreso con Google) deja idx en 0 aunque cambie la clave,
  // y con navigate(-1) la persona se iría del sitio (y perdería la sesión,
  // que no persiste). location.key queda solo para las pruebas, que usan
  // MemoryRouter y no escriben en el historial del navegador.
  const volver = () => {
    const idx = (window.history.state as { idx?: unknown } | null)?.idx;
    const hayPaginaAntes = typeof idx === "number" ? idx > 0 : location.key !== "default";
    if (hayPaginaAntes) navigate(-1);
    else navigate("/buscar");
  };
  const { session } = useAuth();
  const { showToast } = useToast();
  const lightbox = useLightbox();
  const [conversationTarget, setConversationTarget] = useState<ConversationTarget | null>(null);
  // Sin cuenta, el perfil se lee de las vistas públicas (apellido solo con la
  // inicial; solo aparece quien tiene al menos una publicación activa). Ver
  // reglas.md, "Comunidad abierta".
  const { esVisitante, pedirCuenta } = useVisitante();
  const sufijo = esVisitante ? "Publica" : "";

  const { misLikedIds, toggleLike } = useLikes(session?.user.id);
  const { guardadoIds, toggleGuardado } = useGuardados(session?.user.id);

  const { data: perfil, isLoading: isLoadingPerfil } = useQuery({
    queryKey: ["perfilPublico" + sufijo, userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<PerfilPublicoPublicaRow | null> => {
      const { data } = await supabase
        .from(esVisitante ? "perfil_publico_publica" : "perfil_publico")
        .select("*")
        .eq("id", userId as string)
        .maybeSingle();
      return data;
    },
  });

  const { data: publicaciones = [], isLoading: isLoadingPublicaciones } = useQuery({
    queryKey: [PUBLICACIONES_DE_KEY + sufijo, userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<ComunidadPublicacionRow[]> => {
      const { data } = await supabase
        .from(esVisitante ? "comunidad_publicaciones_publica" : "comunidad_publicaciones")
        .select("*")
        .eq("autor_id", userId as string)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  // Ver el propio perfil público no tiene mucho sentido (ya tenés "Mis
  // publicaciones" y "Mi perfil" para eso) -- mandamos directo a editarlo.
  if (session && userId === session.user.id) {
    return <Navigate to="/perfil" replace />;
  }

  async function handleToggleLike(id: string) {
    if (esVisitante) {
      pedirCuenta("me_gusta");
      return;
    }
    const errorMessage = await toggleLike(id);
    if (errorMessage) showToast(`Error: ${errorMessage}`);
  }

  async function handleToggleGuardado(id: string) {
    if (esVisitante) {
      pedirCuenta("guardar");
      return;
    }
    const errorMessage = await toggleGuardado(id);
    if (errorMessage) showToast(`Error: ${errorMessage}`);
  }

  function handleMessage(item: ComunidadPublicacionRow) {
    if (esVisitante) {
      pedirCuenta("mensaje");
      return;
    }
    setConversationTarget({
      publicacionId: item.id,
      otraId: item.autor_id,
      publicacionTitulo: capitalizarOracion(item.titulo),
      otraNombre: formatNombrePublico(item.nombre, item.apellido),
    });
  }

  const isLoading = isLoadingPerfil || isLoadingPublicaciones;

  if (isLoading) {
    return (
      <div className="app-content-inner">
        <div className="empty-state">Cargando…</div>
      </div>
    );
  }

  if (!perfil) {
    return (
      <div className="app-content-inner">
        <div className="empty-state">
          <p style={{ margin: 0 }}>No encontramos este perfil.</p>
          <p style={{ margin: "10px 0 0" }}>
            <Link to="/buscar">Ver los trabajos de la comunidad</Link>
          </p>
        </div>
      </div>
    );
  }

  const nombreCompleto = formatNombrePublico(perfil.nombre, perfil.apellido);

  return (
    <div className="app-content-inner">
      <section className="app-section">
        <button type="button" className="link-btn perfil-volver" onClick={volver}>
          ← Volver a los trabajos
        </button>
        <div className="app-section-head" style={{ textAlign: "left" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span className="conv-avatar" style={{ width: 56, height: 56, fontSize: 20 }}>
              {iniciales(nombreCompleto)}
            </span>
            <div>
              <h2 style={{ margin: 0 }}>{nombreCompleto}</h2>
              <p className="hint" style={{ margin: "2px 0 0" }}>
                {perfil.ciudad || perfil.provincia || "Ubicación no especificada"}
              </p>
            </div>
          </div>
          {perfil.descripcion && <p style={{ marginTop: 14 }}>{perfil.descripcion}</p>}
        </div>

        <h3 style={{ marginBottom: 14 }}>Publicaciones</h3>
        <div className="grid">
          {publicaciones.length === 0 ? (
            <div className="empty-state">Todavía no publicó nada.</div>
          ) : (
            publicaciones.map((item) => (
              <PublicacionCard
                key={item.id}
                item={item}
                liked={misLikedIds.has(item.id)}
                guardado={guardadoIds.has(item.id)}
                onToggleLike={(id) => void handleToggleLike(id)}
                onToggleGuardado={(id) => void handleToggleGuardado(id)}
                onMessage={handleMessage}
                onOpenFoto={(fotos) => lightbox.open(fotos, 0)}
              />
            ))
          )}
        </div>
      </section>
      {!esVisitante && <ConversationModal target={conversationTarget} onClose={() => setConversationTarget(null)} />}
      <Lightbox
        fotoPaths={lightbox.fotos}
        index={lightbox.index}
        onClose={lightbox.close}
        onIndexChange={lightbox.setIndex}
      />
    </div>
  );
}
