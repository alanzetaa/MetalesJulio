import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { ColumnasPorDia } from "../components/admin/estadisticas/ColumnasPorDia";
import { QuienesEntraron, type FiltroQuienes } from "../components/admin/estadisticas/QuienesEntraron";
import { GrupoDeRecuadros, ListaConNumeros, Recuadros } from "../components/admin/estadisticas/Recuadros";
import {
  cuantos,
  etiquetaDia,
  formatoNumero,
  nombreDispositivo,
  nombreOrigen,
  nombrePagina,
  normalizarEstadisticas,
  porcentaje,
  type Estadisticas,
} from "../utils/estadisticas";
import { capitalizarNombre } from "../utils/format";

// "Hoy" es el de entrada (pedido de Alan, 31/12/2026: con "30 días" de
// entrada, "4 visitantes hoy" al lado de "10 entraron con su cuenta" en el
// período no cerraba). Sin "Últimos": con cuatro botones no entraban en el
// celular.
const PERIODOS = [
  { dias: 1, etiqueta: "Hoy" },
  { dias: 7, etiqueta: "7 días" },
  { dias: 30, etiqueta: "30 días" },
  { dias: 90, etiqueta: "90 días" },
];

/** "25/12" y "17:00": en hora argentina y en formato de 24 horas (sin "p. m."). */
function diaYHora(iso: string | null): { dia: string; hora: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const partes = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((p) => p.type === tipo)?.value ?? "";
  return { dia: `${parte("day")}/${parte("month")}`, hora: `${parte("hour")}:${parte("minute")}` };
}

/** "25/12, 17:00" (ver diaYHora). */
function fechaHora(iso: string | null): string {
  const f = diaYHora(iso);
  return f ? `${f.dia}, ${f.hora}` : "";
}

/** "Actualizado el 25/12 a las 17:00" (ver diaYHora). */
function actualizado(iso: string | null): string {
  const f = diaYHora(iso);
  return f ? `Actualizado el ${f.dia} a las ${f.hora}` : "";
}

/**
 * HQ Metales > Estadísticas (solo súper admins; la base vuelve a chequearlo).
 * Todo sale de una sola llamada, admin_estadisticas(), ver
 * supabase/comunidad-abierta.sql y reglas.md ("HQ: Estadísticas").
 */
export function EstadisticasPage() {
  const [dias, setDias] = useState(1);

  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["adminEstadisticas", dias],
    // Al cambiar de período se siguen viendo los números anteriores (más
    // tenues) hasta que llegan los nuevos, sin pantalla en blanco.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Estadisticas> => {
      const { data: raw, error: rpcError } = await supabase.rpc("admin_estadisticas", { p_dias: dias });
      if (rpcError) throw new Error(rpcError.message);
      return normalizarEstadisticas(raw);
    },
  });

  return (
    <section className="app-section est" id="section-admin">
      <div className="app-section-head">
        <h2>Estadísticas</h2>
        <p>Cuánta gente entra a la comunidad, de dónde llega y qué hace.</p>
      </div>

      <div className="est-filtros">
        <div className="est-periodos" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button
              key={p.dias}
              type="button"
              className={"est-periodo" + (dias === p.dias ? " is-activo" : "")}
              aria-pressed={dias === p.dias}
              onClick={() => setDias(p.dias)}
            >
              {p.etiqueta}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-outline-dark" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? "Actualizando…" : "Actualizar"}
        </button>
        {data?.generadoAt && <span className="est-generado">{actualizado(data.generadoAt)}</span>}
      </div>

      {error ? (
        <div className="empty-state">
          No se pudieron cargar las estadísticas: {error.message}
          <br />
          Si dice que la función no existe, falta correr supabase/comunidad-abierta.sql en Supabase.
        </div>
      ) : isLoading || !data ? (
        <div className="empty-state">Cargando estadísticas…</div>
      ) : (
        <div className={"est-cuerpo" + (isFetching ? " is-actualizando" : "")}>
          <Contenido e={data} />
        </div>
      )}
    </section>
  );
}

/**
 * Una sola pantalla con lo más importante (pedido de Alan: "que las
 * estadísticas estén solo en una página, si no es demasiado y nadie las lee").
 * Todo lo demás queda en "Ver todo el detalle", cerrado de entrada; ningún
 * número se repite entre las dos partes. Lo que ya muestra HQ Metales
 * (miembros totales, nuevos, mensajes) no se repite acá (pedido de Alan,
 * 28/12/2026): Estadísticas es sobre todo de visitas.
 */
function Contenido({ e }: { e: Estadisticas }) {
  const v = e.visitas;
  const emb = v.embudo;
  const reg = e.registros;
  const com = e.comunidad;
  const inv = e.invitaciones;
  const unDia = e.dias === 1;
  const periodo = e.desde && e.hasta ? `del ${etiquetaDia(e.desde)} al ${etiquetaDia(e.hasta)}` : "";
  const titulo = unDia ? `Visitas de hoy${e.hasta ? ` (${etiquetaDia(e.hasta)})` : ""}` : `Visitas ${periodo}`.trim();
  // Los que no vieron los trabajos ni se quedaron en la portada: entraron con
  // su cuenta directo a otra sección (ver admin_estadisticas, "por_visitante").
  const otros = Math.max(0, v.personas - v.vieronTrabajos - v.soloPortada);
  const sinCuenta = Math.max(0, v.personas - v.conSesion);
  // "Quiénes entraron": se abre al tocar un recuadro, ya filtrado por ese recuadro.
  const [quienes, setQuienes] = useState<FiltroQuienes | null>(null);
  const idQuienes = useId();
  const tocar = (f: FiltroQuienes) => setQuienes((actual) => (actual === f ? null : f));
  const boton = (f: FiltroQuienes) => ({
    alTocar: () => tocar(f),
    abierto: quienes === f,
    controla: quienes ? idQuienes : undefined,
    accion: quienes === f ? "Ocultar la lista" : "Ver quiénes",
  });

  return (
    <>
      {/* Si la invitación por mail se frenó, se avisa arriba de todo (si está
          andando, su estado queda en el detalle). */}
      {inv && !inv.activo && <EstadoInvitacion inv={inv} />}

      <h3 className="est-h3">{titulo}</h3>
      {!v.conDesglose && (
        <p className="est-estado is-frenado" role="note">
          Falta correr <strong>supabase/estadisticas-hoy.sql</strong> en Supabase: hasta entonces “Vieron los trabajos” y
          “Se fueron sin mirar” aparecen en cero.
        </p>
      )}
      <Recuadros
        recuadros={[
          {
            valor: formatoNumero(v.vieronTrabajos),
            etiqueta: "Vieron los trabajos",
            nota: `de ${formatoNumero(v.personas)} que ${v.personas === 1 ? "entró" : "entraron"}`,
            ...boton("vieron"),
          },
          {
            valor: formatoNumero(v.soloPortada),
            etiqueta: "Se fueron sin mirar",
            nota: "solo vieron la portada",
            ...boton("portada"),
          },
          {
            valor: formatoNumero(v.conSesion),
            etiqueta: "Con su cuenta",
            nota: `${formatoNumero(sinCuenta)} sin registro`,
            ...boton("cuenta"),
          },
          { valor: formatoNumero(v.vistas), etiqueta: "Páginas vistas", nota: "entre todos" },
        ]}
      />
      {/* Las aclaraciones van pegadas a los recuadros, antes de la lista. */}
      {v.conDesglose && otros > 0 && (
        <p className="est-nota est-nota-seccion">
          {otros === 1 ? "Otro entró" : `Otros ${formatoNumero(otros)} entraron`} con su cuenta directo a otra sección, sin
          pasar por los trabajos (por ejemplo, a completar su perfil o a ver sus mensajes).
        </p>
      )}
      <p className="est-nota est-nota-seccion">
        Se cuentan navegadores: la misma persona en el celular, en la compu o dentro de Instagram cuenta más de una vez.
      </p>
      {quienes && (
        <QuienesEntraron
          id={idQuienes}
          dias={e.dias}
          filtro={quienes}
          onFiltro={setQuienes}
          onCerrar={() => setQuienes(null)}
        />
      )}
      {v.medicionDesde && e.desde && e.desde < v.medicionDesde && (
        <p className="est-nota est-nota-seccion">
          Las visitas se miden desde el {etiquetaDia(v.medicionDesde)}: antes de ese día no hay datos.
        </p>
      )}
      {v.diasTope.length > 0 && (
        <p className="est-estado is-frenado" role="note">
          {v.diasTope.length === 1 ? "Este día" : "Estos días"} se llegó al tope de {formatoNumero(v.topeDiario)} registros
          y no se contó todo:{" "}
          <strong>{v.diasTope.map(etiquetaDia).join(", ")}</strong>.
        </p>
      )}
      {/* Con un solo día, el gráfico sería una sola columna: no se muestra. */}
      {!unDia && (
        <ColumnasPorDia
          titulo="Visitantes por día"
          unidad="visitantes"
          unidadSingular="visitante"
          resumen={`${formatoNumero(v.personas)} en el período`}
          puntos={v.serie.map((d) => ({
            dia: d.dia,
            valor: d.personas,
            detalle: [
              ...(v.conDesglose ? [`${formatoNumero(d.vieronTrabajos)} vieron los trabajos`] : []),
              `${formatoNumero(d.conSesion)} con su cuenta`,
              cuantos(d.vistas, "página vista", "páginas vistas"),
            ],
          }))}
        />
      )}
      {v.conDesglose ? (
        <GrupoDeRecuadros
          titulo="De dónde llegan"
          nota="Visitantes según el sitio o la app de donde vinieron (si entraron más de una vez, la primera)."
          porcentajeDe="de los visitantes"
          filas={v.origenesPersonas.map((f) => ({ clave: f.clave, nombre: nombreOrigen(f.clave), valor: f.valor }))}
        />
      ) : (
        <GrupoDeRecuadros
          titulo="De dónde llegan"
          nota="Visitas según el sitio o la app de donde vinieron."
          porcentajeDe="de las visitas"
          filas={v.origenes.map((f) => ({ clave: f.clave, nombre: nombreOrigen(f.clave), valor: f.valor }))}
        />
      )}

      <details className="est-detalle">
        <summary>Ver todo el detalle</summary>

        <h3 className="est-h3">Más sobre las visitas</h3>
        <GrupoDeRecuadros
          titulo="Desde qué aparato"
          nota="Visitantes según el aparato que usaron."
          porcentajeDe="de los visitantes"
          filas={v.dispositivos.map((f) => ({ clave: f.clave, nombre: nombreDispositivo(f.clave), valor: f.valor }))}
        />
        <div className="est-grid">
          <ListaConNumeros
            titulo="Páginas más vistas"
            unidad="vistas"
            filas={v.paginas.map((f) => ({ clave: f.clave, nombre: nombrePagina(f.clave), valor: f.valor }))}
          />
          <ListaConNumeros
            titulo="Perfiles más visitados"
            unidad="visitantes"
            nota="Visitantes distintos que entraron a cada perfil (sin contar a su dueño cuando entra con su cuenta)."
            filas={v.perfiles.map((p) => ({
              clave: p.id,
              nombre: <Link to={`/perfil/${p.id}`}>{capitalizarNombre(`${p.nombre} ${p.apellido}`.trim())}</Link>,
              valor: p.personas,
            }))}
          />
          <ListaConNumeros
            titulo="Sitios que mandaron gente"
            unidad="visitas"
            nota="Solo el nombre del sitio, sin la página exacta."
            filas={v.referentes.map((f) => ({ clave: f.clave, nombre: f.clave, valor: f.valor }))}
          />
        </div>

        <h3 className="est-h3">De visitante a miembro</h3>
        <p className="est-nota est-nota-seccion">
          Solo visitantes que entraron por primera vez en el período (sin contar a quien ya tenía cuenta).
        </p>
        <GrupoDeRecuadros
          titulo="Paso a paso"
          porcentajeDe="de los visitantes nuevos"
          total={emb.nuevos}
          filas={[
            { clave: "nuevos", nombre: "Visitantes nuevos", valor: emb.nuevos, nota: "entraron por primera vez" },
            { clave: "intentaron", nombre: "Quisieron dar me gusta, guardar o escribir", valor: emb.intentaron },
            { clave: "abrieron", nombre: "Abrieron el formulario de registro", valor: emb.abrieronRegistro },
            { clave: "registrados", nombre: "Crearon su cuenta", valor: emb.seRegistraron },
          ]}
        />
        <GrupoDeRecuadros
          titulo="De dónde llegaron los que se sumaron"
          nota="Según su primera visita."
          porcentajeDe="de los que se sumaron"
          filas={emb.origenes.map((f) => ({ clave: f.clave, nombre: nombreOrigen(f.clave), valor: f.valor }))}
          vacio="Todavía nadie se sumó desde que se miden las visitas."
        />

        <h3 className="est-h3">Más sobre la comunidad</h3>
        <Recuadros
          chicos
          recuadros={[
            {
              valor: formatoNumero(reg.cuentasPeriodo),
              etiqueta: "Cuentas nuevas en el período",
              nota: cuantos(reg.perfilesPeriodo, "completó el perfil", "completaron el perfil"),
            },
            { valor: formatoNumero(reg.aMedias), etiqueta: "Cuentas sin perfil", nota: "se registraron y no lo completaron" },
            { valor: formatoNumero(com.ofrezco), etiqueta: "Publicaciones que ofrecen", nota: "activas hoy" },
            { valor: formatoNumero(com.busco), etiqueta: "Publicaciones que buscan", nota: "activas hoy" },
            { valor: formatoNumero(com.likesPeriodo), etiqueta: "Me gusta", nota: "en el período" },
          ]}
        />
        <GrupoDeRecuadros
          titulo="Publicaciones por rubro"
          nota="Publicaciones activas hoy."
          porcentajeDe="de las publicaciones"
          filas={com.rubros.map((f) => ({ clave: f.clave, nombre: f.clave, valor: f.valor }))}
        />
        <div className="est-grid">
          <ListaConNumeros
            titulo="Miembros por provincia"
            unidad="miembros"
            nota="Según lo que cargó cada uno en su perfil."
            filas={com.provincias.map((f) => ({ clave: f.clave, nombre: f.clave, valor: f.valor }))}
          />
        </div>

        {(inv || e.recordatorios) && <h3 className="est-h3">Mails</h3>}
        {inv && (
          <>
            {inv.activo && <EstadoInvitacion inv={inv} />}
            <Recuadros
              chicos
              recuadros={[
                {
                  valor: formatoNumero(inv.enviadas),
                  etiqueta: "Invitaciones enviadas",
                  nota: `${formatoNumero(inv.enviadas24h)} en las últimas 24 horas`,
                },
                {
                  valor: formatoNumero(inv.seSumaron),
                  etiqueta: "Se sumaron después del mail",
                  nota: `${porcentaje(inv.seSumaron, inv.enviadas)} de las enviadas`,
                },
                { valor: formatoNumero(inv.pendientes), etiqueta: "Por mandar" },
                {
                  valor: formatoNumero(inv.bajas),
                  etiqueta: "Pidieron la baja",
                  nota: `${cuantos(inv.rebotes, "rebote", "rebotes")} · ${cuantos(inv.quejas, "queja", "quejas")}`,
                },
              ]}
            />
          </>
        )}
        {e.recordatorios && (
          <Recuadros
            chicos
            recuadros={[
              {
                valor: formatoNumero(e.recordatorios.personas),
                etiqueta: "Recibieron el recordatorio de perfil",
                nota: `${cuantos(e.recordatorios.enviados, "mail", "mails")} en total`,
              },
              {
                valor: formatoNumero(e.recordatorios.completaron),
                etiqueta: "Completaron el perfil después",
                nota: `${porcentaje(e.recordatorios.completaron, e.recordatorios.personas)} de los que lo recibieron`,
              },
            ]}
          />
        )}
      </details>

      <details className="est-como">
        <summary>Cómo se cuentan las visitas</summary>
        <ul>
          <li>
            Un “visitante” es un navegador: alguien que entra desde el celular y desde la compu cuenta como dos. Si
            borra los datos del navegador, cuenta como nuevo.
          </li>
          <li>
            “Vieron los trabajos”: entraron a Buscar o a algún perfil. “Se fueron sin mirar”: no pasaron de la portada.
          </li>
          <li>
            “Con su cuenta”: iniciaron sesión, o ya la tenían iniciada y entraron a una parte que solo se ve con cuenta
            (por ejemplo, Mensajes). Los demás están “sin registro”.
          </li>
          <li>
            La lista de quiénes entraron no tiene nombres: el registro de visitas no guarda la cuenta de nadie. Los
            nombres de “Miembros que se conectaron” salen de la última conexión de cada miembro, que el sitio anota
            mientras tiene la sesión iniciada.
          </li>
          <li>Una “visita” termina después de 30 minutos sin actividad.</li>
          <li>
            No se cuentan los navegadores donde entró alguien de HQ Metales en los últimos 120 días, ni los robots de buscadores o
            de vistas previas de links.
          </li>
          <li>
            No se guarda IP, nombre ni email. Las visitas no se asocian a la cuenta de nadie: de cada ingreso solo se
            anota si fue alguien del equipo o una cuenta recién creada. Los registros se borran a los 120 días. Se
            empezó a medir el día que se activó esta sección, así que antes de esa fecha no hay datos de visitas.
          </li>
          {v.topeDiario > 0 && (
            <li>
              Para que nadie pueda llenar la base a propósito, se anotan como mucho {formatoNumero(v.topeDiario)}{" "}
              registros por día. Si un día se llega a ese tope, arriba aparece un aviso.
            </li>
          )}
          <li>
            “De dónde llegan” sale del sitio anterior o de la app (Instagram y Facebook se reconocen aunque no avisen
            de dónde vienen). Lo que no trae dato queda como “Directo o sin dato”, por ejemplo algunos links abiertos desde
            WhatsApp. Cada visitante cuenta una sola vez: si entró varias veces, según la primera del período.
          </li>
          <li>Cuentas, perfiles, publicaciones y mensajes son exactos: salen directo de la base.</li>
        </ul>
      </details>
      <p className="est-nota">Las fechas van en hora argentina.</p>
    </>
  );
}

/**
 * El motivo del freno, en palabras para el cartel. La base guarda
 * "Rebotó más del 3%: 2 de 50." o "Alguien marcó la invitación como spam."
 * (supabase/invitacion-clientes.sql); cualquier otro texto se muestra tal cual.
 */
function motivoPausa(motivo: string | null): { motivo: string; explica: string } | null {
  if (!motivo) return null;
  const rebote = /^Rebotó más del 3%: (\d+) de (\d+)\.?$/.exec(motivo.trim());
  if (rebote) {
    return {
      motivo: `rebotó más del 3% (${rebote[1]} de ${rebote[2]})`,
      explica:
        "Es una protección automática: si vuelven muchos mails porque la casilla ya no existe, se pausa sola para que los mails de la comunidad no caigan en spam.",
    };
  }
  const texto = motivo.trim().replace(/\.$/, "");
  return {
    motivo: texto.charAt(0).toLowerCase() + texto.slice(1),
    explica: "Es una protección automática para que los mails de la comunidad no caigan en spam.",
  };
}

/**
 * "Invitación a clientes de la tienda: mandándose" o, si el freno la apagó,
 * "en pausa" con el motivo explicado en simple (en dorado, no en rojo: es una
 * protección que funcionó, no una falla del sitio).
 */
function EstadoInvitacion({ inv }: { inv: NonNullable<Estadisticas["invitaciones"]> }) {
  if (inv.activo) {
    return (
      <p className="est-estado is-ok">
        Invitación a clientes de la tienda: <strong>mandándose</strong> (hasta {formatoNumero(inv.topeDiario)} por día)
      </p>
    );
  }
  const pausa = motivoPausa(inv.frenadoMotivo);
  const desde = inv.frenadoAt ? fechaHora(inv.frenadoAt) : "";
  return (
    <p className="est-estado is-pausa" role="note">
      Invitación a clientes de la tienda: <strong>en pausa</strong>
      {desde ? ` desde el ${desde}.` : "."}
      {pausa && ` Motivo: ${pausa.motivo}.`}{" "}
      <span className="est-estado-explica">
        {pausa ? `${pausa.explica} ` : ""}El sitio funciona normal.
      </span>
    </p>
  );
}
