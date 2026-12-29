import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useLightbox } from "../hooks/useLightbox";
import { useInfiniteReveal } from "../hooks/useInfiniteReveal";
import { useLikes, COMUNIDAD_PUBLICACIONES_KEY, COMUNIDAD_PUBLICACIONES_PUBLICA_KEY } from "../hooks/useLikes";
import { useGuardados } from "../hooks/useGuardados";
import { useVisitante } from "../context/VisitanteContext";
import { CATEGORIES } from "../constants/categories";
import { matchesFilters } from "../utils/search";
import { ordenarFeedEstable, type FotoOrdenFeed } from "../utils/feedOrder";
import { PublicacionCard } from "../components/comunidad/PublicacionCard";
import { ConversationModal } from "../components/mensajes/ConversationModal";
import { Lightbox } from "../components/publicaciones/Lightbox";
import { Icono } from "../components/ui/Icono";
import type { ConversationTarget } from "../hooks/useConversationThread";
import { capitalizarOracion, formatNombrePublico } from "../utils/format";
import { borrarBusqueda, guardarBusqueda, tomarBusqueda } from "../utils/volverA";
import type { ComunidadPublicacionRow, TipoPublicacion } from "../lib/database.types";

const TIPO_FILTROS: { tipo: TipoPublicacion; label: string }[] = [
  { tipo: "ofrezco", label: "Ofrezco" },
  { tipo: "busco", label: "Busco" },
];

export function BuscarPage() {
  const { session, profile } = useAuth();
  const { showToast } = useToast();
  const lightbox = useLightbox();
  const userId = session?.user.id;
  // Sin cuenta se ve la comunidad igual (ver reglas.md, "Comunidad abierta"),
  // leyendo la vista pública: mismas publicaciones, apellido solo con la
  // inicial. Dar me gusta, guardar o escribir pide sumarse.
  const { esVisitante, pedirCuenta } = useVisitante();

  const [searchTerm, setSearchTerm] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  // Vacío = sin filtrar (se ven las dos clases de publicación), que es el
  // estado inicial. Prender los dos botones da el mismo resultado que
  // apagarlos, así que no hace falta un botón "Todas" aparte.
  const [tiposActivos, setTiposActivos] = useState<ReadonlySet<TipoPublicacion>>(new Set());
  const [conversationTarget, setConversationTarget] = useState<ConversationTarget | null>(null);
  // Publicación a la que el visitante quería escribirle antes de ingresar:
  // cuando carga la lista de miembros, se le abre el mensaje (ver abajo).
  const [mensajePendiente, setMensajePendiente] = useState<string | null>(null);

  // Quien estaba buscando sin cuenta e ingresó (o se registró) desde acá
  // vuelve con la misma búsqueda (ver guardarBusqueda en utils/volverA.ts).
  // Recién con el perfil cargado: quien se registra pasa primero por "Mi
  // perfil" (sin perfil, esta página se llega a montar un instante antes de
  // que lo manden ahí), y si se tomaba en ese instante, se perdía.
  useEffect(() => {
    if (esVisitante || !profile) return;
    const b = tomarBusqueda();
    if (!b) return;
    setSearchInput(b.texto);
    setSearchTerm(b.texto);
    setActiveCategory(b.rubro);
    setTiposActivos(new Set(b.tipos.filter((t): t is TipoPublicacion => t === "ofrezco" || t === "busco")));
    if (b.mensajeA) setMensajePendiente(b.mensajeA);
  }, [esVisitante, profile]);

  // Lo último que intentó es lo que cuenta: si no hay nada que recordar, se
  // borra lo que hubiera quedado de antes (por ejemplo, un mensaje que quiso
  // mandar y después no).
  function pedirCuentaRecordandoBusqueda(accion: "me_gusta" | "guardar" | "mensaje", mensajeA?: string) {
    if (mensajeA || searchTerm || activeCategory || tiposActivos.size > 0) {
      guardarBusqueda({
        texto: searchTerm,
        rubro: activeCategory,
        tipos: [...tiposActivos],
        ...(mensajeA ? { mensajeA } : {}),
      });
    } else {
      borrarBusqueda();
    }
    pedirCuenta(accion);
  }

  // Clickear el rubro de una publicación (desde acá, Favoritos o un perfil
  // público) navega a /buscar?rubro=X. Se aplica el filtro, se limpia el texto
  // —la idea es ver TODAS las de ese rubro, no cruzarlo con una búsqueda vieja—
  // y se saca el parámetro de la URL para que no quede pegado en recargas.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const rubro = searchParams.get("rubro");
    if (!rubro) return;
    setActiveCategory(rubro);
    setSearchInput("");
    setSearchTerm("");
    setSearchParams({}, { replace: true });
    window.scrollTo({ top: 0 });
  }, [searchParams, setSearchParams]);

  const { data: publicaciones = [], isLoading, isPending } = useQuery({
    // Clave distinta para cada vista: así lo que se cargó como visitante
    // nunca se muestra como si fuera la lista de miembros, ni al revés.
    queryKey: esVisitante ? COMUNIDAD_PUBLICACIONES_PUBLICA_KEY : COMUNIDAD_PUBLICACIONES_KEY,
    enabled: esVisitante || Boolean(userId),
    queryFn: async (): Promise<ComunidadPublicacionRow[]> => {
      const { data, error } = await supabase
        .from(esVisitante ? "comunidad_publicaciones_publica" : "comunidad_publicaciones")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        showToast(`No se pudo cargar la comunidad: ${error.message}`);
        return [];
      }
      return data ?? [];
    },
  });

  const { misLikedIds, toggleLike } = useLikes(userId);
  const { guardadoIds, toggleGuardado } = useGuardados(userId);

  // Recientes (últimas 24hs) primero, después orden aleatorio ponderado por
  // likes — ver reglas.md ("Orden del feed"). Se calcula una vez al entrar y
  // queda fijo mientras la persona está acá: dar me gusta cambia el número de
  // la publicación pero no su lugar (antes saltaba de lugar en el momento y
  // parecía que desaparecía, 29/12/2026). No se recalcula en cada tecla del
  // buscador.
  const fotoOrden = useRef<FotoOrdenFeed | null>(null);
  const ordenado = useMemo(() => {
    const { lista, foto } = ordenarFeedEstable(publicaciones, fotoOrden.current);
    fotoOrden.current = foto;
    return lista;
  }, [publicaciones]);

  // Las publicaciones propias no aparecen en el buscador de la comunidad —
  // ver reglas.md ("Buscar en la comunidad no muestra publicaciones
  // propias"). Se manejan aparte, desde "Mis publicaciones".
  const sinPropias = useMemo(() => ordenado.filter((item) => item.autor_id !== userId), [ordenado, userId]);

  const filtered = useMemo(
    () => sinPropias.filter((item) => matchesFilters(item, searchTerm, activeCategory, tiposActivos)),
    [sinPropias, searchTerm, activeCategory, tiposActivos]
  );

  // Scroll infinito estilo Instagram — ver reglas.md ("Feed infinito"). Los
  // tipos activos van en la clave de reinicio junto con el término y el
  // rubro: si no, cambiar el filtro dejaba la cantidad ya revelada de la
  // búsqueda anterior.
  const tiposKey = [...tiposActivos].sort().join(",");
  const { visibleCount, sentinelRef } = useInfiniteReveal(
    filtered.length,
    `${searchTerm}|${activeCategory}|${tiposKey}`,
    10
  );
  const visibleItems = filtered.slice(0, visibleCount);

  // Abre el mensaje que el visitante quería mandar, apenas está la lista de
  // miembros. Solo si la publicación sigue estando (activa, de alguien no
  // suspendido) y no es propia (sinPropias): si no, no se abre nada. Se usa
  // una sola vez.
  useEffect(() => {
    if (!mensajePendiente || esVisitante || isPending) return;
    const item = sinPropias.find((p) => p.id === mensajePendiente);
    setMensajePendiente(null);
    if (item) abrirConversacion(item);
  }, [mensajePendiente, esVisitante, isPending, sinPropias]);

  function toggleTipo(tipo: TipoPublicacion) {
    setTiposActivos((prev) => {
      const next = new Set(prev);
      if (next.has(tipo)) next.delete(tipo);
      else next.add(tipo);
      return next;
    });
  }

  async function handleToggleLike(id: string) {
    if (esVisitante) {
      pedirCuentaRecordandoBusqueda("me_gusta");
      return;
    }
    const errorMessage = await toggleLike(id);
    if (errorMessage) showToast(`Error: ${errorMessage}`);
  }

  async function handleToggleGuardado(id: string) {
    if (esVisitante) {
      pedirCuentaRecordandoBusqueda("guardar");
      return;
    }
    const errorMessage = await toggleGuardado(id);
    if (errorMessage) showToast(`Error: ${errorMessage}`);
  }

  function handleMessage(item: ComunidadPublicacionRow) {
    if (esVisitante) {
      pedirCuentaRecordandoBusqueda("mensaje", item.id);
      return;
    }
    abrirConversacion(item);
  }

  function abrirConversacion(item: ComunidadPublicacionRow) {
    setConversationTarget({
      publicacionId: item.id,
      otraId: item.autor_id,
      publicacionTitulo: capitalizarOracion(item.titulo),
      otraNombre: formatNombrePublico(item.nombre, item.apellido),
    });
  }

  function handleSearch() {
    setSearchTerm(searchInput);
  }

  return (
    <div className="app-content-inner">
      <section className="app-section">
        <div className="search-panel search-panel-compact" style={{ marginBottom: 16 }}>
          <div className="field">
            <label htmlFor="searchInput">¿Qué estás buscando?</label>
            <input
              id="searchInput"
              type="text"
              placeholder="Ej: mate de alpaca, anillo de plata, cuchillo criollo..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearchTerm(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearch();
                }
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="categoryFilter">Rubro</label>
            <select id="categoryFilter" value={activeCategory} onChange={(e) => setActiveCategory(e.target.value)}>
              <option value="">Todos los rubros</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-dark" onClick={handleSearch}>
            Buscar
          </button>
          <div className="tipo-filters" role="group" aria-label="Filtrar por tipo de publicación">
            {TIPO_FILTROS.map(({ tipo, label }) => {
              const activo = tiposActivos.has(tipo);
              return (
                <button
                  key={tipo}
                  type="button"
                  className={`tipo-filter tipo-filter-${tipo}`}
                  aria-pressed={activo}
                  onClick={() => toggleTipo(tipo)}
                >
                  <span className="tipo-filter-check" aria-hidden="true">
                    <Icono nombre="tilde" tamano={12} strokeWidth={3} />
                  </span>
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid">
          {isLoading ? (
            <div className="empty-state">Cargando comunidad…</div>
          ) : sinPropias.length === 0 ? (
            esVisitante ? (
              // Sin cuenta se ven todos los trabajos: esto solo aparece si
              // todavía no hay ninguna publicación activa.
              <div className="empty-state">
                Todavía no hay trabajos para mostrar acá. Volvé en unos días o sumate gratis para publicar el tuyo.
              </div>
            ) : (
              <div className="empty-state">
                Todavía no hay publicaciones en la comunidad.
                <br />
                ¡Sé el primero en publicar desde "Mis publicaciones"!
              </div>
            )
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              No encontramos publicaciones para esa búsqueda todavía.
              <br />
              {esVisitante ? "¡Sumate y publicá la tuya!" : '¡Publicá la tuya desde "Mis publicaciones"!'}
            </div>
          ) : (
            visibleItems.map((item) => (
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
        {visibleCount < filtered.length && <div ref={sentinelRef} style={{ height: 1 }} />}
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
