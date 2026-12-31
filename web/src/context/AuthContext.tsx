import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabaseClient";
import type { ProfileRow } from "../lib/database.types";

interface AuthContextValue {
  /** null mientras se resuelve la sesión inicial */
  session: Session | null;
  loadingSession: boolean;
  /** null = todavía no se cargó / no completó el perfil */
  profile: ProfileRow | null;
  loadingProfile: boolean;
  isSuperAdmin: boolean;
  /** Bandera para el flujo de "recuperar contraseña" (ver PASSWORD_RECOVERY) */
  enRecuperacion: boolean;
  setEnRecuperacion: (v: boolean) => void;
  refetchProfile: () => Promise<void>;
  /** Nombre de la persona que se está viendo, o null si no hay "Ver como" activo */
  impersonatingLabel: string | null;
  /** Genera una sesión temporal a nombre de targetId (solo súper admins) -- devuelve un mensaje de error, o null si salió bien */
  verComo: (targetId: string, label: string) => Promise<string | null>;
  /** Vuelve a la sesión propia del súper admin, cerrando "Ver como" */
  salirDeVerComo: () => Promise<void>;
  /**
   * true si la sesión de ahora es la de un "Ver como" (o está por serlo). A
   * diferencia de impersonatingLabel, ya es true desde ANTES de que llegue la
   * sesión del miembro, así nada se anota a su nombre en ese instante (por
   * ejemplo, su última conexión: ver useHeartbeat). Función estable.
   */
  enVerComo: () => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [enRecuperacion, setEnRecuperacion] = useState(false);
  // Sesión propia del súper admin, guardada en memoria mientras dura un "Ver
  // como" -- se pierde si se recarga la página (mismo criterio que
  // persistSession:false), así que un F5 durante un "Ver como" simplemente
  // desloguea del todo, sin dejar ningún resto pisado.
  const [adminBackupSession, setAdminBackupSession] = useState<Session | null>(null);
  const [impersonatingLabel, setImpersonatingLabel] = useState<string | null>(null);
  // "La sesión de ahora es de un Ver como". Se prende antes de pedir la
  // sesión del miembro (supabase-js avisa la sesión nueva antes de que
  // verifyOtp termine, o sea, antes de setImpersonatingLabel) y se apaga solo
  // cuando de verdad se volvió a la sesión propia o se cerró la sesión.
  const verComoRef = useRef(false);
  const enVerComo = useCallback(() => verComoRef.current, []);

  // Guarda contra respuestas obsoletas: si la sesión cambió mientras una
  // consulta estaba en vuelo (por ej. cambiando de cuenta rápido en la misma
  // pestaña), se descarta el resultado viejo en vez de pisar el estado actual.
  const sessionTokenRef = useRef(0);
  // De qué cuenta es el perfil cargado (o en carga). supabase-js vuelve a
  // avisar SIGNED_IN / TOKEN_REFRESHED con la MISMA cuenta cada vez que se
  // vuelve a la pestaña o se renueva el token: antes eso recargaba el perfil
  // con loadingProfile=true, AppShell dejaba de mostrar la página mientras
  // tanto y se perdía lo que la persona estaba escribiendo (por ejemplo,
  // "Completá tu perfil" o un mensaje a medio escribir). Con la misma cuenta
  // ya no se recarga nada; solo refetchProfile() fuerza la recarga.
  const perfilDeRef = useRef<string | null>(null);
  // Si la última lectura del perfil falló (por ejemplo, un corte de
  // conexión), el próximo aviso de la misma cuenta sí la reintenta: si no, la
  // persona quedaba tratada como "sin perfil" hasta volver a ingresar (al
  // recargar la página se cierra la sesión).
  const perfilFallóRef = useRef(false);

  async function cargarPerfilYRol(currentSession: Session | null, { forzar = false } = {}) {
    if (!currentSession) {
      ++sessionTokenRef.current;
      perfilDeRef.current = null;
      perfilFallóRef.current = false;
      setProfile(null);
      setIsSuperAdmin(false);
      setLoadingProfile(false);
      return;
    }
    const userId = currentSession.user.id;
    if (!forzar && perfilDeRef.current === userId && !perfilFallóRef.current) return;
    const miToken = ++sessionTokenRef.current;
    if (perfilDeRef.current !== userId) {
      // Otra cuenta (por ejemplo, "Ver como" de HQ Metales): nunca mostrar el
      // perfil de la anterior con la sesión nueva mientras carga.
      perfilDeRef.current = userId;
      setProfile(null);
      setIsSuperAdmin(false);
    }
    setLoadingProfile(true);
    const [profileRes, adminRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", currentSession.user.id).maybeSingle(),
      supabase.rpc("es_super_admin"),
    ]);
    if (miToken !== sessionTokenRef.current) return; // una llamada más nueva ya arrancó
    perfilFallóRef.current = !!profileRes.error;
    // Si falló, no se pisa el perfil que ya estaba cargado (un error no
    // significa "no tiene perfil").
    if (!profileRes.error) setProfile(profileRes.data ?? null);
    setIsSuperAdmin(!adminRes.error && adminRes.data === true);
    setLoadingProfile(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoadingSession(false);
      void cargarPerfilYRol(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setEnRecuperacion(true);
        setSession(newSession);
        return;
      }
      // Si alguien cierra sesión con el botón "Salir" normal en vez de
      // "Volver a mi cuenta" mientras estaba en un "Ver como", sin esto el
      // estado de impersonación quedaba pegado en memoria -- podía
      // reaparecer el cartel de "Estás viendo como..." (con una sesión de
      // respaldo ya inválida) si alguien volvía a loguearse en la misma
      // pestaña después.
      if (!newSession) {
        verComoRef.current = false;
        setAdminBackupSession(null);
        setImpersonatingLabel(null);
      }
      setSession(newSession);
      setLoadingSession(false);
      void cargarPerfilYRol(newSession);
    });

    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verComo(targetId: string, label: string): Promise<string | null> {
    if (!session) return "No hay sesión activa.";
    const { data, error } = await supabase.functions.invoke("ver-como", { body: { targetId } });
    if (error) return error.message;
    const resultado = data as { email?: string; hashedToken?: string } | null;
    if (!resultado?.email || !resultado.hashedToken) return "No se pudo generar la sesión.";

    const backup = session;
    verComoRef.current = true;
    let otpError: { message: string } | null = null;
    try {
      ({ error: otpError } = await supabase.auth.verifyOtp({
        token_hash: resultado.hashedToken,
        type: "magiclink",
      }));
    } catch (e) {
      otpError = { message: e instanceof Error ? e.message : "No se pudo generar la sesión." };
    }
    if (otpError) {
      // Sigue la sesión propia: no quedó ningún "Ver como" abierto.
      verComoRef.current = false;
      return otpError.message;
    }

    setAdminBackupSession(backup);
    setImpersonatingLabel(label);
    return null;
  }

  async function salirDeVerComo() {
    if (!adminBackupSession) return;
    const { error } = await supabase.auth.setSession({
      access_token: adminBackupSession.access_token,
      refresh_token: adminBackupSession.refresh_token,
    });
    // Si no se pudo volver, la sesión sigue siendo la del miembro: la marca
    // queda prendida para no anotar nada a su nombre.
    if (!error) verComoRef.current = false;
    setAdminBackupSession(null);
    setImpersonatingLabel(null);
  }

  const value: AuthContextValue = {
    session,
    loadingSession,
    profile,
    loadingProfile,
    isSuperAdmin,
    enRecuperacion,
    setEnRecuperacion,
    refetchProfile: () => cargarPerfilYRol(session, { forzar: true }),
    impersonatingLabel,
    verComo,
    salirDeVerComo,
    enVerComo,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
