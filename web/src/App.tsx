import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, BrowserRouter, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { urlParaMedicion } from "./utils/urlParaMedicion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import { AppShell } from "./components/layout/AppShell";
import { NewPasswordModal } from "./components/auth/NewPasswordModal";
import { RegistroDeVisitas } from "./hooks/useRegistrarVisitas";
import { PublicLandingPage } from "./pages/PublicLandingPage";
import { SuspendedPage } from "./pages/stubs";
import { borrarVolverA, leerVolverA } from "./utils/volverA";

// Todo lo que vive detrás del login se carga en su propio "pedazo" de
// código, bajo demanda -- ver reglas.md ("Code splitting por ruta"). Antes
// todo esto (incluido HQ Metales entero) se descargaba de una sola vez para
// cualquiera que entrara al sitio, aunque nunca visitara esas pantallas.
const PerfilPage = lazy(() => import("./pages/PerfilPage").then((m) => ({ default: m.PerfilPage })));
const PerfilPublicoPage = lazy(() =>
  import("./pages/PerfilPublicoPage").then((m) => ({ default: m.PerfilPublicoPage }))
);
const MisPublicacionesPage = lazy(() =>
  import("./pages/MisPublicacionesPage").then((m) => ({ default: m.MisPublicacionesPage }))
);
const BuscarPage = lazy(() => import("./pages/BuscarPage").then((m) => ({ default: m.BuscarPage })));
const GuardadosPage = lazy(() => import("./pages/GuardadosPage").then((m) => ({ default: m.GuardadosPage })));
const MensajesPage = lazy(() => import("./pages/MensajesPage").then((m) => ({ default: m.MensajesPage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const SeguridadPage = lazy(() => import("./pages/SeguridadPage").then((m) => ({ default: m.SeguridadPage })));
const EstadisticasPage = lazy(() =>
  import("./pages/EstadisticasPage").then((m) => ({ default: m.EstadisticasPage }))
);
// Página pública del link de baja de la invitación por mail (sin login).
const BajaPage = lazy(() => import("./pages/BajaPage").then((m) => ({ default: m.BajaPage })));

// Sin esta configuración, React Query trata todos los datos como "vencidos"
// al instante (staleTime: 0 es el default): cada vez que se cambia de
// pantalla vuelve a pedirle TODO a Supabase, mostrando "Cargando…" aunque
// se haya estado en esa misma pantalla hace 3 segundos. Entrar a "Buscar en
// la comunidad" son 4 consultas (publicaciones, likes, guardados,
// no-leídos), así que se sentía medio segundo de espera en blanco en cada
// ida y vuelta -- ver reglas.md ("Velocidad al cambiar de pantalla").
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Un minuto de "fresco": moverse entre pantallas dentro de ese rato no
      // pide nada de red, se muestra al instante lo que ya está en memoria.
      // Pasado el minuto se vuelve a pedir, pero mostrando los datos viejos
      // mientras tanto (sin pantalla de carga).
      staleTime: 60_000,
      // Volver a la pestaña del navegador no tiene por qué recargar todo:
      // los mensajes nuevos ya se detectan aparte con su propio chequeo cada
      // 30s (useUnreadCount).
      refetchOnWindowFocus: false,
      // El default son 3 reintentos con espera creciente -- si Supabase no
      // responde, la persona se come varios segundos antes de ver el error.
      retry: 1,
    },
  },
});

export function RootRoute() {
  const { session, loadingSession, profile, loadingProfile } = useAuth();
  const cargando = loadingSession || Boolean(session && loadingProfile);
  // Quien ingresó con Google desde el modo visitante (por ejemplo, desde el
  // perfil de un artesano) vuelve a esa página en vez de ir al buscador (ver
  // utils/volverA.ts). Se lee recién cuando ya hay sesión y perfil, y se borra
  // al usarla, para que no se repita en otro ingreso.
  const volverA = !cargando && session && profile ? leerVolverA() : null;
  useEffect(() => {
    if (volverA) borrarVolverA();
  }, [volverA]);

  if (cargando) return null;
  // A quien recién se registra y todavía no completó su perfil se lo manda
  // directo a "Mi perfil" primero, sin importar el orden visual del menú
  // (ver reglas.md/CLAUDE.md) -- antes esto siempre mandaba a "/buscar",
  // dejando a alguien sin perfil en una pantalla que no lo guiaba a
  // completarlo. La página a la que volver se conserva para después de
  // completar el perfil (PerfilPage).
  if (session) return <Navigate to={profile ? (volverA ?? "/buscar") : "/perfil"} replace />;
  return <PublicLandingPage />;
}

function RequireSuperAdmin({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin, loadingProfile } = useAuth();
  if (loadingProfile) return null;
  if (!isSuperAdmin) return <Navigate to="/buscar" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/suspendido" element={<SuspendedPage />} />
        <Route path="/baja" element={<BajaPage />} />
        <Route element={<AppShell />}>
          <Route path="/buscar" element={<BuscarPage />} />
          <Route path="/guardados" element={<GuardadosPage />} />
          <Route path="/publicaciones" element={<MisPublicacionesPage />} />
          <Route path="/mensajes" element={<MensajesPage />} />
          <Route path="/perfil" element={<PerfilPage />} />
          <Route path="/perfil/:userId" element={<PerfilPublicoPage />} />
          <Route
            path="/admin"
            element={
              <RequireSuperAdmin>
                <AdminPage />
              </RequireSuperAdmin>
            }
          />
          <Route
            path="/admin/estadisticas"
            element={
              <RequireSuperAdmin>
                <EstadisticasPage />
              </RequireSuperAdmin>
            }
          />
          <Route
            path="/admin/seguridad"
            element={
              <RequireSuperAdmin>
                <SeguridadPage />
              </RequireSuperAdmin>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ToastProvider>
            <AuthProvider>
              <AppRoutes />
              <NewPasswordModal />
              <RegistroDeVisitas />
            </AuthProvider>
          </ToastProvider>
        </BrowserRouter>
      </QueryClientProvider>
      <Analytics beforeSend={(evento) => ({ ...evento, url: urlParaMedicion(evento.url) })} />
      <SpeedInsights beforeSend={(evento) => ({ ...evento, url: urlParaMedicion(evento.url) })} />
    </ErrorBoundary>
  );
}
