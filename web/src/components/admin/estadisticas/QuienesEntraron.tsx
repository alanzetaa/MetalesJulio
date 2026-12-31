import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabaseClient";
import {
  cuantos,
  desdeOrigen,
  diaYHoraArgentina,
  etiquetaDia,
  formatoNumero,
  nombreDispositivo,
  normalizarQuienesEntraron,
  type Visitante,
} from "../../../utils/estadisticas";
import { capitalizarNombre } from "../../../utils/format";

export type FiltroQuienes = "todos" | "vieron" | "portada" | "cuenta";

const FILTROS: { clave: FiltroQuienes; etiqueta: string; cumple: (v: Visitante) => boolean; vacio: string }[] = [
  { clave: "todos", etiqueta: "Todos", cumple: () => true, vacio: "No entró nadie" },
  { clave: "vieron", etiqueta: "Vieron los trabajos", cumple: (v) => v.vioTrabajos, vacio: "Nadie vio los trabajos" },
  { clave: "portada", etiqueta: "Se fueron sin mirar", cumple: (v) => v.soloPortada, vacio: "Nadie se fue sin mirar" },
  { clave: "cuenta", etiqueta: "Con su cuenta", cumple: (v) => v.conCuenta, vacio: "Nadie entró con su cuenta" },
];

/** "17:05" si el período es hoy; "jue 31/12, 17:05" si son varios días. */
function cuando(iso: string, unDia: boolean): string {
  const f = diaYHoraArgentina(iso);
  if (!f) return "";
  return unDia ? f.hora : `${etiquetaDia(f.dia)}, ${f.hora}`;
}

function quien(v: Visitante): { texto: string; clase: string } {
  if (v.cuentaNueva) return { texto: "Cuenta nueva", clase: "is-nueva" };
  if (v.conCuenta) return { texto: "Con su cuenta", clase: "is-cuenta" };
  return { texto: "Sin registro", clase: "is-sin" };
}

/** Aparato, de dónde llegó y cuántas páginas vio. */
function datos(v: Visitante): string {
  return [v.dispositivo ? nombreDispositivo(v.dispositivo) : null, desdeOrigen(v.origen), cuantos(v.paginas, "página", "páginas")]
    .filter(Boolean)
    .join(" · ");
}

/** Qué hizo: si vio los trabajos o no pasó de la portada, y lo demás que se sabe. */
function queHizo(v: Visitante): string {
  return [
    v.vioTrabajos ? "Vio los trabajos" : v.soloPortada ? "Solo vio la portada" : "Fue a otra sección",
    v.perfiles > 0 ? `miró ${cuantos(v.perfiles, "perfil", "perfiles")}` : null,
    v.intento ? "quiso dar me gusta, guardar o escribir" : null,
    v.abrioRegistro && !v.conCuenta ? "abrió el registro" : null,
    v.veces > 1 ? `entró ${formatoNumero(v.veces)} veces` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

interface Props {
  /** id de la sección, para el aria-controls de los recuadros que la abren. */
  id: string;
  dias: number;
  filtro: FiltroQuienes;
  onFiltro: (f: FiltroQuienes) => void;
  onCerrar: () => void;
}

/**
 * "Quiénes entraron" (HQ Metales > Estadísticas): se abre al tocar un
 * recuadro de visitas. Los visitantes van SIN nombre (el registro de visitas
 * no guarda la cuenta de nadie, como dicen los Términos); los miembros que se
 * conectaron, con nombre, van aparte (salen de su última conexión). Ver
 * admin_visitantes() en supabase/estadisticas-hoy.sql y reglas.md.
 */
export function QuienesEntraron({ id, dias, filtro, onFiltro, onCerrar }: Props) {
  const idTitulo = useId();
  const idMiembros = useId();
  const { data, error, isLoading } = useQuery({
    queryKey: ["adminVisitantes", dias],
    queryFn: async () => {
      const { data: raw, error: rpcError } = await supabase.rpc("admin_visitantes", { p_dias: dias });
      if (rpcError) throw new Error(rpcError.message);
      return normalizarQuienesEntraron(raw);
    },
  });
  const unDia = dias === 1;
  const enElPeriodo = unDia ? "hoy" : "en el período";
  const actual = FILTROS.find((f) => f.clave === filtro) ?? FILTROS[0];

  return (
    <section className="est-quienes" id={id} aria-labelledby={idTitulo}>
      <div className="est-quienes-head">
        <h4 id={idTitulo}>Quiénes entraron {enElPeriodo}</h4>
        <button type="button" className="btn btn-outline-dark est-quienes-cerrar" onClick={onCerrar}>
          Cerrar
        </button>
      </div>
      {error ? (
        <p className="est-vacio">
          No se pudo cargar la lista: {error.message}
          <br />
          Si dice que la función no existe, falta correr supabase/estadisticas-hoy.sql en Supabase.
        </p>
      ) : isLoading || !data ? (
        <p className="est-vacio">Cargando…</p>
      ) : (
        <>
          <div className="est-quienes-filtros" role="group" aria-label="Mostrar">
            {FILTROS.map((f) => (
              <button
                key={f.clave}
                type="button"
                className={"est-quienes-filtro" + (f.clave === actual.clave ? " is-activo" : "")}
                aria-pressed={f.clave === actual.clave}
                onClick={() => onFiltro(f.clave)}
              >
                {f.etiqueta} <span>{formatoNumero(data.visitantes.filas.filter(f.cumple).length)}</span>
              </button>
            ))}
          </div>
          <p className="est-nota est-quienes-nota">
            Sin nombres: el registro de visitas no guarda la cuenta de nadie. Los miembros, con nombre, están más
            abajo.
          </p>
          {/* Al cambiar de filtro o de período, vuelve a mostrar los primeros. */}
          <Visitantes
            key={`${dias}-${actual.clave}`}
            filas={data.visitantes.filas.filter(actual.cumple)}
            unDia={unDia}
            vacio={`${actual.vacio} ${enElPeriodo}.`}
          />
          {data.visitantes.total > data.visitantes.filas.length && (
            <p className="est-nota est-quienes-tope">
              Se muestran los {formatoNumero(data.visitantes.filas.length)} que entraron más recientemente, de{" "}
              {formatoNumero(data.visitantes.total)}.
            </p>
          )}

          <section className="est-quienes-miembros" aria-labelledby={idMiembros}>
            <h4 id={idMiembros} className="est-grupo-titulo">
              Miembros que se conectaron {enElPeriodo} ({formatoNumero(data.miembros.total)})
            </h4>
            <p className="est-nota">
              Con nombre y la hora de su última conexión. No incluye al equipo de HQ Metales. Un miembro puede entrar
              desde más de un aparato, por eso este número puede no ser igual al de “Con su cuenta”.
            </p>
            {data.miembros.filas.length === 0 ? (
              <p className="est-vacio">Ningún miembro se conectó {enElPeriodo}.</p>
            ) : (
              <ol className="est-lista est-miembros">
                {data.miembros.filas.map((m) => (
                  <li key={m.id}>
                    <span className="est-lista-nombre">{capitalizarNombre(`${m.nombre} ${m.apellido}`.trim())}</span>
                    <span className="est-lista-hora">{cuando(m.ultimaActividad, unDia)}</span>
                  </li>
                ))}
              </ol>
            )}
            {data.miembros.total > data.miembros.filas.length && (
              <p className="est-nota est-quienes-tope">
                Se muestran los {formatoNumero(data.miembros.filas.length)} que se conectaron más recientemente, de{" "}
                {formatoNumero(data.miembros.total)}.
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

/** De a cuántos renglones se muestran (con 7 o más días pueden ser cientos). */
const DE_A = 50;

function Visitantes({ filas, unDia, vacio }: { filas: Visitante[]; unDia: boolean; vacio: string }) {
  const [mostrar, setMostrar] = useState(DE_A);
  if (filas.length === 0) return <p className="est-vacio">{vacio}</p>;
  const quedan = filas.length - mostrar;
  return (
    <>
      <ol className="est-visitantes">
        {filas.slice(0, mostrar).map((v, i) => {
          const q = quien(v);
          return (
            <li className="est-visitante" key={`${v.primera}-${i}`}>
              <span className="est-visitante-hora">{cuando(v.primera, unDia)}</span>
              <span className="est-visitante-cuerpo">
                <span className={"est-quien " + q.clase}>{q.texto}</span>
                <span className="est-visitante-datos">{datos(v)}</span>
                <span className="est-visitante-que">{queHizo(v)}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {quedan > 0 && (
        <button type="button" className="btn btn-outline-dark est-quienes-mas" onClick={() => setMostrar((n) => n + DE_A)}>
          Ver {formatoNumero(Math.min(DE_A, quedan))} más (quedan {formatoNumero(quedan)})
        </button>
      )}
    </>
  );
}
