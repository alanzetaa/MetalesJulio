import { useState, type InputHTMLAttributes } from "react";
import { Icono } from "./Icono";

export function PassField(props: InputHTMLAttributes<HTMLInputElement>) {
  const [showing, setShowing] = useState(false);
  const etiqueta = showing ? "Ocultar contraseña" : "Mostrar contraseña";
  return (
    <div className="pass-field">
      <input {...props} type={showing ? "text" : "password"} />
      <button
        type="button"
        className="pass-toggle"
        title={etiqueta}
        aria-label={etiqueta}
        onClick={() => setShowing((s) => !s)}
      >
        <Icono nombre={showing ? "ojoTachado" : "ojo"} />
      </button>
    </div>
  );
}
