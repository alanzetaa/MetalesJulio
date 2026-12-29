import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import logoIcon from "../../assets/logo-icon.png";
import { useAuth } from "../../context/AuthContext";
import { useUnreadCount } from "../../hooks/useUnreadCount";
import { useHeartbeat } from "../../hooks/useHeartbeat";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";
import { useToast } from "../../context/ToastContext";
import { capitalizarNombre } from "../../utils/format";
import { isSuspended } from "../../utils/suspension";
import { supabase } from "../../lib/supabaseClient";
import { esRutaPublica } from "../../utils/rutasPublicas";
import { borrarBusqueda, borrarVolverA, guardarVolverA } from "../../utils/volverA";
import { Sidebar } from "./Sidebar";
import { VisitanteShell } from "./VisitanteShell";
import { AvisosCampana } from "./AvisosCampana";
import { Icono } from "../ui/Icono";

/**
 * Layout de todas las páginas de adentro de la comunidad. Sin sesión, solo
 * "Buscar en la comunidad" y los perfiles públicos se pueden ver (modo
 * visitante, ver VisitanteShell y reglas.md, "Comunidad abierta"); el resto
 * manda a la portada como siempre.
 */
export function AppShell() {
  const { session, loadingSession, profile, loadingProfile, impersonatingLabel } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Quien se suma o ingresa desde el modo visitante se queda en la página
  // donde estaba (la portada, en cambio, lo mandaba a /buscar o /perfil). La
  // excepción es quien todavía no tiene perfil: va a completarlo, igual que
  // desde la portada, y al terminar vuelve a esta página (utils/volverA.ts).
  const eraVisitanteRef = useRef(false);
  const visitante = !loadingSession && !session && esRutaPublica(pathname);
  // Mientras se cierra la sesión no se muestra nada: sin esto, en /buscar o en
  // un perfil se veía por un instante el encabezado de visitante antes de
  // llegar a la portada (la sesión se borra antes de que termine el navigate,
  // que React Router hace "en transición").
  const [saliendo, setSaliendo] = useState(false);

  useEffect(() => {
    if (visitante) eraVisitanteRef.current = true;
  }, [visitante]);

  useEffect(() => {
    if (!session || loadingProfile || !eraVisitanteRef.current) return;
    eraVisitanteRef.current = false;
    if (!profile) {
      guardarVolverA(pathname);
      navigate("/perfil", { replace: true });
    }
  }, [session, loadingProfile, profile, navigate, pathname]);

  // Con sesión y perfil, la página a la que volver ya no sirve: quien ingresó
  // por email desde el modo visitante se queda donde estaba (LoginModal la
  // había anotado igual), y si no, quedaba guardada y podía aparecer de
  // sorpresa en un ingreso posterior. La vuelta de Google no pasa por acá: cae
  // en la portada, y RootRoute la lee antes de que se monte AppShell.
  // PerfilPage, por su parte, la lee antes de recargar el perfil.
  useEffect(() => {
    if (session && profile && !loadingProfile) borrarVolverA();
  }, [session, profile, loadingProfile]);

  // "Salir" lleva a la portada. Antes alcanzaba con cerrar la sesión (sin
  // sesión toda la app mandaba a "/"), pero ahora "Buscar en la comunidad" y
  // los perfiles se ven también sin cuenta: sin este navigate, la persona se
  // quedaba en la misma página, en modo visitante, y parecía que no había
  // salido. signOut avisa el cierre de sesión antes de terminar, así que
  // cuando se navega la portada ya ve la sesión cerrada.
  // Durante el "Ver como" de HQ Metales se cierra solo esta pestaña (scope
  // "local"): el cierre normal ("global") cerraría también las sesiones de la
  // persona que se está mirando en todos sus dispositivos.
  // Al terminar se vacía la caché de React Query: si no, lo que se había
  // cargado con la cuenta (por ejemplo, DNI y emails de HQ Metales) seguía en
  // memoria cuando la pestaña pasa a modo visitante.
  async function salir() {
    setSaliendo(true);
    borrarVolverA();
    // Y lo que quedó guardado de una búsqueda sin cuenta: que no le aparezca
    // a la próxima persona que ingrese en esta pestaña.
    borrarBusqueda();
    try {
      await supabase.auth.signOut(impersonatingLabel ? { scope: "local" } : undefined);
    } finally {
      queryClient.clear();
      navigate("/", { replace: true });
    }
  }

  if (loadingSession) return null;
  if (!session) {
    if (saliendo) return null;
    return esRutaPublica(pathname) ? <VisitanteShell /> : <Navigate to="/" replace />;
  }
  return <MiembroShell onSalir={salir} />;
}

/**
 * Layout de la app logueada: topbar + sidebar + <Outlet/>. Cada página
 * decide su propio ancho (la mayoría usa .app-content-inner, acotado a
 * 960px; HQ Metales y Seguridad usan su propio wrapper más ancho) — por eso
 * acá no se envuelve el Outlet en .app-content-inner globalmente.
 */
function MiembroShell({ onSalir }: { onSalir: () => Promise<void> }) {
  const { session, loadingSession, profile, loadingProfile, impersonatingLabel, salirDeVerComo } = useAuth();
  const { unreadCount } = useUnreadCount();
  useHeartbeat();
  const queryClient = useQueryClient();
  const { refreshing, pullDistance, threshold } = usePullToRefresh(() => queryClient.invalidateQueries());
  const { showToast } = useToast();
  const navigate = useNavigate();
  // Solo importa en celular (ver @media en global.css) -- el botón que lo
  // togglea vive adentro del header (que ya es sticky), para que quede
  // siempre a mano sin importar cuánto se scrollee. En desktop el sidebar
  // ya está siempre visible y este botón ni se muestra.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  async function handleSalirDeVerComo() {
    await salirDeVerComo();
    navigate("/admin");
  }

  // "Salir" está en AppShell (ver el comentario de salir() ahí).
  const salir = onSalir;
  // Avisa una sola vez por sesión (no en cada poll de 30s) si hay mensajes
  // sin leer al entrar -- ver reglas.md ("Notificaciones de mensajes nuevos").
  const yaAvisadoRef = useRef(false);

  useEffect(() => {
    if (yaAvisadoRef.current || unreadCount <= 0) return;
    yaAvisadoRef.current = true;
    showToast(`Tenés ${unreadCount} mensaje${unreadCount === 1 ? "" : "s"} nuevo${unreadCount === 1 ? "" : "s"}.`);
  }, [unreadCount, showToast]);

  // Solo mientras no hay ningún perfil cargado: si ya hay uno (por ejemplo,
  // al recargarlo después de guardar "Mi perfil"), la página sigue montada y
  // no se pierde lo que se estaba escribiendo.
  if (loadingSession || (loadingProfile && !profile)) return null;
  if (!session) return <Navigate to="/" replace />;
  if (isSuspended(profile)) return <Navigate to="/suspendido" replace />;

  return (
    <div>
      {impersonatingLabel && (
        <div className="impersonating-banner">
          Estás viendo como <strong>{impersonatingLabel}</strong>
          <button type="button" className="btn btn-dark" onClick={() => void handleSalirDeVerComo()}>
            Volver a mi cuenta
          </button>
        </div>
      )}
      {(refreshing || pullDistance > 0) && (
        <div
          className={`pull-refresh-indicator${refreshing ? " pull-refresh-indicator-active" : ""}`}
          style={{ opacity: refreshing ? 1 : Math.min(pullDistance / threshold, 1) }}
        >
          {refreshing ? "Actualizando…" : pullDistance > threshold ? "Soltá para actualizar" : "Tirá para actualizar"}
        </div>
      )}
      <header className="app-topbar">
        <div className="app-topbar-row">
          {/* El logo vuelve al inicio de la app (el buscador), no desloguea —
              pedido explícito de Bruno. "Salir" sigue siendo el único lugar
              que cierra la sesión. */}
          <Link to="/buscar" className="logo" title="Ir al inicio de la comunidad">
            <img src={logoIcon} alt="Metales Julio" className="logo-badge" />
            <span className="logo-text">
              <strong>METALES JULIO</strong>
              <span>Comunidad de oficios</span>
            </span>
          </Link>
          <span className="app-slogan">Un lugar para crecer entre todos</span>
          <div className="app-topbar-actions">
            {/* En celular se ve solo el nombre (sin "Hola,"): con la campanita
                al lado, un nombre mediano ("Juan Pablo") ya no entraba en un
                renglón y el encabezado pasaba a dos (ver global.css). */}
            <span className="auth-greeting">
              {profile ? (
                <>
                  <span className="auth-greeting-hola">Hola, </span>
                  {capitalizarNombre(profile.nombre)}
                </>
              ) : (
                "Hola"
              )}
            </span>
            <AvisosCampana />
            <button type="button" className="btn btn-dark" id="logoutBtn" onClick={() => void salir()}>
              Salir
            </button>
            <button
              type="button"
              className="app-sidebar-toggle"
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              <Icono nombre={mobileMenuOpen ? "cerrar" : "menu"} tamano={24} />
            </button>
          </div>
        </div>
      </header>
      <div className="app-shell">
        <Sidebar
          unreadCount={unreadCount}
          onSalir={() => void salir()}
          mobileOpen={mobileMenuOpen}
          onNavigate={() => setMobileMenuOpen(false)}
        />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
