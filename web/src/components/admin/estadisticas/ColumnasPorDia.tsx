import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ejeDe, etiquetaDia, formatoNumero } from "../../../utils/estadisticas";

export interface PuntoDia {
  dia: string;
  valor: number;
  /** Renglones extra para el cartelito al pasar el mouse (ej. "8 con sesión"). */
  detalle?: string[];
}

interface Props {
  titulo: string;
  /** Lo que se cuenta, en plural y en minúscula ("personas", "mensajes"). */
  unidad: string;
  /** La misma unidad en singular, para cuando el valor es 1. */
  unidadSingular: string;
  puntos: PuntoDia[];
  /** Resumen del período al lado del título (ej. "312 en total"). */
  resumen?: string;
}

/**
 * Columnas de una sola serie, un día por columna (ver la guía de gráficos en
 * reglas.md, "HQ: Estadísticas"): sin leyenda (el título dice qué se cuenta),
 * eje con valores redondos, el valor más alto escrito arriba de su columna, y
 * el detalle de cada día al pasar el mouse, al tocarlo o al moverse con el
 * teclado. Debajo, "Ver los números" abre la misma información como tabla.
 *
 * Teclado: una sola parada de Tab por gráfico (el día más reciente, o el último
 * que se eligió) y de ahí se pasa de un día a otro con las flechas izquierda y
 * derecha, Inicio y Fin.
 *
 * Táctil: el cartelito queda abierto al levantar el dedo y se cierra al tocar
 * afuera del gráfico o al tocar otro día (que muestra el suyo).
 */
export function ColumnasPorDia({ titulo, unidad, unidadSingular, puntos, resumen }: Props) {
  const [activo, setActivo] = useState<number | null>(null);
  const [elegido, setElegido] = useState<number | null>(null);
  const idTitulo = useId();
  const plotRef = useRef<HTMLDivElement | null>(null);
  const columnasRef = useRef<HTMLDivElement | null>(null);
  const maximo = puntos.reduce((m, p) => Math.max(m, p.valor), 0);
  const marcas = ejeDe(maximo);
  const tope = marcas[marcas.length - 1] || 1;
  const indiceMaximo = maximo > 0 ? puntos.findIndex((p) => p.valor === maximo) : -1;
  // Fechas abajo: todas si son pocas, si no una cada tantas (siempre la primera).
  const cadaCuantas = puntos.length <= 10 ? 1 : puntos.length <= 35 ? 5 : 15;
  const nombre = (n: number) => `${formatoNumero(n)} ${n === 1 ? unidadSingular : unidad}`;
  // El día que recibe el Tab (roving tabindex).
  const enfocable = elegido !== null && elegido < puntos.length ? elegido : puntos.length - 1;

  // Tocar afuera del gráfico cierra el cartelito (con el dedo no hay
  // "pointerleave" que lo cierre, ver más abajo).
  useEffect(() => {
    if (activo === null) return;
    function alTocar(e: globalThis.PointerEvent) {
      if (e.target instanceof Node && plotRef.current?.contains(e.target)) return;
      setActivo(null);
    }
    document.addEventListener("pointerdown", alTocar);
    return () => document.removeEventListener("pointerdown", alTocar);
  }, [activo]);

  function alSalir(e: PointerEvent<HTMLDivElement>) {
    // Con el dedo, el navegador avisa "pointerleave" apenas se levanta: el
    // cartelito desaparecía antes de poder leerlo.
    if (e.pointerType === "touch") return;
    setActivo(null);
  }

  function alTeclear(e: KeyboardEvent<HTMLDivElement>, i: number) {
    const ultimo = puntos.length - 1;
    const destino =
      e.key === "ArrowRight"
        ? Math.min(i + 1, ultimo)
        : e.key === "ArrowLeft"
          ? Math.max(i - 1, 0)
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? ultimo
              : null;
    if (destino === null) return;
    e.preventDefault();
    setElegido(destino);
    (columnasRef.current?.children[destino] as HTMLElement | undefined)?.focus();
  }

  return (
    <figure className="est-card est-chart" aria-labelledby={idTitulo}>
      <figcaption className="est-card-head">
        <h3 id={idTitulo}>{titulo}</h3>
        {resumen && <span className="est-card-sub">{resumen}</span>}
      </figcaption>
      {puntos.length === 0 ? (
        <p className="est-vacio">Todavía no hay datos.</p>
      ) : (
        <>
          {/* Grilla: el eje en la primera columna (tan ancho como su número
              más largo) y el gráfico y las fechas en la segunda, así cada
              fecha queda debajo de su día aunque el eje diga "15.000". */}
          <div className="est-cols-wrap">
            <div className="est-cols-eje" aria-hidden="true">
              {[...marcas].reverse().map((m) => (
                <span key={m}>{formatoNumero(m)}</span>
              ))}
            </div>
            <div className="est-cols-plot" ref={plotRef} onPointerLeave={alSalir}>
              {marcas.map((m) => (
                <span key={m} className="est-cols-linea" style={{ bottom: `${(m / tope) * 100}%` }} aria-hidden="true" />
              ))}
              <div className="est-cols" role="list" ref={columnasRef}>
                {puntos.map((p, i) => {
                  const alto = (p.valor / tope) * 100;
                  const etiqueta = `${etiquetaDia(p.dia)}: ${nombre(p.valor)}${p.detalle?.length ? `, ${p.detalle.join(", ")}` : ""}`;
                  return (
                    <div
                      key={p.dia}
                      role="listitem"
                      tabIndex={i === enfocable ? 0 : -1}
                      aria-label={etiqueta}
                      className={"est-col" + (activo === i ? " is-activa" : "")}
                      onPointerEnter={() => setActivo(i)}
                      onFocus={() => {
                        setActivo(i);
                        setElegido(i);
                      }}
                      onBlur={() => setActivo(null)}
                      onKeyDown={(e) => alTeclear(e, i)}
                    >
                      <span className="est-col-barra" style={{ height: `${alto}%` }}>
                        {i === indiceMaximo && <span className="est-col-valor">{formatoNumero(p.valor)}</span>}
                      </span>
                      {activo === i && (
                        <span
                          className={
                            "est-tooltip" +
                            (i < puntos.length / 4 ? " est-tooltip-izq" : i > (puntos.length * 3) / 4 ? " est-tooltip-der" : "")
                          }
                          role="presentation"
                        >
                          <b>{nombre(p.valor)}</b>
                          {p.detalle?.map((d) => (
                            <span key={d}>{d}</span>
                          ))}
                          <span className="est-tooltip-dia">{etiquetaDia(p.dia)}</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="est-cols-fechas" aria-hidden="true">
              {puntos.map((p, i) => (
                // En pantallas angostas se ocultan las "secundarias" (ver
                // global.css): quedan la mitad, para que no se pisen.
                <span key={p.dia} className={i % (cadaCuantas * 2) === 0 ? undefined : "est-fecha-secundaria"}>
                  {i % cadaCuantas === 0 ? etiquetaDia(p.dia) : ""}
                </span>
              ))}
            </div>
          </div>
          <details className="est-tabla">
            <summary>Ver los números</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Día</th>
                  <th scope="col">{unidad.charAt(0).toUpperCase() + unidad.slice(1)}</th>
                  {puntos.some((p) => p.detalle?.length) && <th scope="col">Detalle</th>}
                </tr>
              </thead>
              <tbody>
                {[...puntos].reverse().map((p) => (
                  <tr key={p.dia}>
                    <td>{etiquetaDia(p.dia)}</td>
                    <td>{formatoNumero(p.valor)}</td>
                    {puntos.some((q) => q.detalle?.length) && <td>{p.detalle?.join(" · ") ?? ""}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}
