import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAvisosMeGusta } from "../../hooks/useAvisosMeGusta";
import { capitalizarOracion } from "../../utils/format";
import {
  claveAviso,
  etiquetaDiaAviso,
  hoyArgentina,
  numeroCampana,
  textoAviso,
  totalNuevos,
  ultimoMostrado,
  type AvisoMeGusta,
} from "../../utils/avisos";
import { Icono } from "../ui/Icono";

/**
 * Campanita del encabezado: avisa cuando las publicaciones propias reciben
 * me gusta, sin mail y sin decir quién los dio (ver reglas.md, "Avisos de me
 * gusta (campanita)"). Al abrirla, lo que se ve deja de contar como nuevo,
 * salvo durante un "Ver como" de HQ Metales: mirar no le borra los avisos a
 * la persona.
 */
export function AvisosCampana() {
  const { impersonatingLabel } = useAuth();
  const { avisos, nuevos, cargando, disponible, marcarVistos } = useAvisosMeGusta();
  const [abierto, setAbierto] = useState(false);
  // Lo que se mostró al abrir: así lo nuevo sigue resaltado mientras el
  // panel está abierto, aunque la base ya lo haya marcado como visto.
  const [vistaAbierta, setVistaAbierta] = useState<AvisoMeGusta[] | null>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const { pathname } = useLocation();
  const panelId = useId();
  const tituloId = useId();

  function cerrar({ volverAlBoton = false } = {}) {
    setAbierto(false);
    setVistaAbierta(null);
    if (volverAlBoton) botonRef.current?.focus();
  }

  // Al abrir (o cuando termina de cargar con el panel ya abierto): se
  // congela lo que se ve y se marca como visto.
  useEffect(() => {
    if (!abierto || vistaAbierta || cargando) return;
    setVistaAbierta(avisos);
    if (totalNuevos(avisos) > 0 && !impersonatingLabel) void marcarVistos(ultimoMostrado(avisos));
  }, [abierto, vistaAbierta, cargando, avisos, impersonatingLabel, marcarVistos]);

  useEffect(() => {
    if (abierto) tituloRef.current?.focus();
  }, [abierto]);

  // Se cierra al cambiar de página, con Escape o tocando afuera.
  useEffect(() => {
    cerrar();
  }, [pathname]);

  useEffect(() => {
    if (!abierto) return;
    function alTocar(e: PointerEvent) {
      if (!contenedorRef.current?.contains(e.target as Node)) cerrar();
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") cerrar({ volverAlBoton: true });
    }
    document.addEventListener("pointerdown", alTocar);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("pointerdown", alTocar);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  // Si la base todavía no tiene las funciones de los avisos, la campanita no
  // aparece (en vez de mostrar algo roto).
  if (!disponible) return null;

  const mostrados = vistaAbierta ?? avisos;
  const hoy = hoyArgentina();
  const etiqueta = nuevos > 0 ? `Avisos: ${nuevos} me gusta ${nuevos === 1 ? "nuevo" : "nuevos"}` : "Avisos";

  return (
    <div className="avisos-campana" ref={contenedorRef}>
      <button
        type="button"
        ref={botonRef}
        className={`avisos-campana-btn${abierto ? " is-abierto" : ""}`}
        aria-label={etiqueta}
        aria-expanded={abierto}
        aria-controls={abierto ? panelId : undefined}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
      >
        <Icono nombre="campana" tamano={22} />
        {nuevos > 0 && (
          <span className="nav-badge avisos-campana-numero" aria-hidden="true">
            {numeroCampana(nuevos)}
          </span>
        )}
      </button>
      {abierto && (
        <div className="avisos-panel" id={panelId} role="dialog" aria-labelledby={tituloId}>
          <div className="avisos-panel-head">
            <h2 id={tituloId} ref={tituloRef} tabIndex={-1}>
              Avisos
            </h2>
            <span className="avisos-panel-sub">Me gusta del último mes</span>
          </div>
          {vistaAbierta === null ? (
            <p className="avisos-panel-vacio">Cargando…</p>
          ) : mostrados.length === 0 ? (
            <p className="avisos-panel-vacio">
              Todavía no tenés avisos. Cuando alguien le ponga me gusta a una de tus publicaciones, te vas a enterar acá.
            </p>
          ) : (
            <ul className="avisos-lista">
              {mostrados.map((a) => (
                <li key={claveAviso(a)} className={`avisos-item${a.nuevos > 0 ? " is-nuevo" : ""}`}>
                  <Link to="/publicaciones" onClick={() => cerrar()}>
                    <span className="avisos-item-icono">
                      <Icono nombre="corazon" tamano={16} fill="currentColor" />
                    </span>
                    <span className="avisos-item-texto">
                      <span className="avisos-item-titulo">
                        Tu publicación <strong>{capitalizarOracion(a.titulo)}</strong> recibió{" "}
                        {textoAviso(a.cantidad, a.nuevos)}
                      </span>
                      <span className="avisos-item-dia">{etiquetaDiaAviso(a.dia, hoy)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="avisos-panel-pie">
            <Link to="/publicaciones" onClick={() => cerrar()}>
              Ver mis publicaciones
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
