import { useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";

const HEARTBEAT_MS = 60_000;

/**
 * "Latido" para que HQ Metales pueda ver quién está usando la plataforma
 * ahora mismo (ver reglas.md, "En línea ahora") y quiénes se conectaron en el
 * día (Estadísticas > "Miembros que se conectaron") -- pisa
 * profiles.ultima_actividad cada 60s mientras haya sesión, sin Realtime (a
 * propósito, mismo criterio que useUnreadCount). Si la persona todavía no
 * completó su perfil, el update no afecta ninguna fila (no hay error) y
 * simplemente no cuenta como "en línea" hasta que lo complete.
 *
 * Durante un "Ver como" de HQ Metales no late: si no, el miembro figuraba
 * conectado cuando en realidad era alguien del equipo mirando su cuenta.
 * Se chequea en dos lugares: impersonatingLabel (apaga el latido) y
 * enVerComo() en cada latido, porque la sesión del miembro llega un instante
 * antes que impersonatingLabel.
 */
export function useHeartbeat() {
  const { session, impersonatingLabel, enVerComo } = useAuth();
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId || impersonatingLabel) return;

    function latir() {
      if (enVerComo()) return;
      void supabase
        .from("profiles")
        .update({ ultima_actividad: new Date().toISOString() })
        .eq("id", userId as string)
        .then(({ error }) => {
          if (error) console.error("Error al actualizar ultima_actividad (heartbeat):", error);
        });
    }

    latir();
    const id = setInterval(latir, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [userId, impersonatingLabel, enVerComo]);
}
