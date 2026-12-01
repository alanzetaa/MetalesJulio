import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";

// Página a la que lleva el link "date de baja acá" de la invitación por mail
// a clientes de la tienda (ver reglas.md, "Invitación por mail a clientes de
// la tienda"). La baja se registra apenas se abre la página, sin login y sin
// otro click: darse de baja tiene que ser simple. El código del link es un
// uuid al azar distinto para cada persona; la función de la base solo marca
// la baja y no devuelve datos de nadie.
const CODIGO_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Estado = "procesando" | "listo" | "error" | "invalido";

const TEXTOS: Record<Exclude<Estado, "procesando">, { titulo: string; detalle: string }> = {
  listo: {
    titulo: "Listo, te dimos de baja",
    detalle: "No te vamos a mandar más invitaciones de la Comunidad Metales Julio.",
  },
  error: {
    titulo: "No pudimos registrar la baja",
    detalle: "Probá abrir el link del mail de nuevo en un rato.",
  },
  invalido: {
    titulo: "El link de baja no es válido",
    detalle: "Abrilo directo desde el mail, sin cortarlo.",
  },
};

export function BajaPage() {
  const [params] = useSearchParams();
  const codigo = params.get("t") ?? "";
  const valido = CODIGO_VALIDO.test(codigo);
  const [estado, setEstado] = useState<Estado>(valido ? "procesando" : "invalido");

  useEffect(() => {
    if (!valido) return;
    let vigente = true;
    supabase.rpc("registrar_baja_invitacion", { t: codigo }).then(({ error }) => {
      if (vigente) setEstado(error ? "error" : "listo");
    });
    return () => {
      vigente = false;
    };
  }, [codigo, valido]);

  return (
    <div
      style={{ maxWidth: 520, margin: "80px auto", textAlign: "center", padding: "0 20px" }}
      role="status"
      aria-live="polite"
    >
      {estado === "procesando" ? (
        <p className="hint">Procesando tu baja…</p>
      ) : (
        <>
          <h2 style={{ fontSize: 26 }}>{TEXTOS[estado].titulo}</h2>
          <p className="hint">{TEXTOS[estado].detalle}</p>
        </>
      )}
      <p style={{ marginTop: 28 }}>
        <Link to="/">Ir a la Comunidad Metales Julio</Link>
      </p>
    </div>
  );
}
