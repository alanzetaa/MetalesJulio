import { navegadorInterno } from "../../utils/navegadorInterno";

/** Aviso debajo de "Continuar con Google" cuando se entró desde Instagram o Facebook (ver utils/navegadorInterno.ts). */
export function AvisoNavegadorInterno() {
  const app = typeof navigator === "undefined" ? null : navegadorInterno(navigator.userAgent);
  if (!app) return null;
  return (
    <p className="hint" style={{ marginTop: -8, marginBottom: 16 }}>
      Estás en el navegador de {app}: ahí Google a veces no deja ingresar. Si te pasa, usá tu email o abrí la
      página en Chrome o Safari (menú ⋯ › Abrir en el navegador).
    </p>
  );
}
