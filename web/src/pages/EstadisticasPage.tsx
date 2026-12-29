import { useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { ColumnasPorDia } from "../components/admin/estadisticas/ColumnasPorDia";
import { GrupoDeRecuadros, ListaConNumeros, Recuadros } from "../components/admin/estadisticas/Recuadros";
import {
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

const PERIODOS = [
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
  const [dias, setDias] = useState(30);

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
              Últimos {p.etiqueta}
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
  const periodo = e.desde && e.hasta ? `del ${etiquetaDia(e.desde)} al ${etiquetaDia(e.hasta)}` : "";

  return (
    <>
      {/* Si la invitación por mail se frenó, se avisa arriba de todo (si está
          andando, su estado queda en el detalle). */}
      {inv && !inv.activo && <EstadoInvitacion inv={inv} />}

      <h3 className="est-h3">Visitas</h3>
      <Recuadros
        recuadros={[
          { valor: formatoNumero(v.hoy.personas), etiqueta: "Visitantes hoy", nota: `${formatoNumero(v.hoy.vistas)} páginas vistas` },
          { valor: formatoNumero(v.personas), etiqueta: "Visitantes en el período", nota: periodo },
          {
            valor: formatoNumero(v.conSesion),
            etiqueta: "Entraron con su cuenta",
            nota: `${porcentaje(v.conSesion, v.personas)} de los visitantes`,
          },
          { valor: formatoNumero(v.vistas), etiqueta: "Páginas vistas", nota: `${formatoNumero(v.sesiones)} visitas` },
        ]}
      />
      <p className="est-nota est-nota-seccion">
        Se cuentan navegadores: la misma persona en el celular, en la compu o dentro de Instagram cuenta más de una vez.
      </p>
      {v.diasTope.length > 0 && (
        <p className="est-estado is-frenado" role="note">
          Estos días se llegó al tope de {formatoNumero(v.topeDiario)} registros y no se contó todo:{" "}
          <strong>{v.diasTope.map(etiquetaDia).join(", ")}</strong>.
        </p>
      )}
      <ColumnasPorDia
        titulo="Visitantes por día"
        unidad="visitantes"
        unidadSingular="visitante"
        resumen={`${formatoNumero(v.personas)} en el período`}
        puntos={v.serie.map((d) => ({
          dia: d.dia,
          valor: d.personas,
          detalle: [`${formatoNumero(d.conSesion)} con su cuenta`, `${formatoNumero(d.vistas)} páginas vistas`],
        }))}
      />
      <GrupoDeRecuadros
        titulo="De dónde llegan"
        nota="Visitas según el sitio o la app de donde vinieron."
        porcentajeDe="de las visitas"
        filas={v.origenes.map((f) => ({ clave: f.clave, nombre: nombreOrigen(f.clave), valor: f.valor }))}
      />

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
              nota: `${formatoNumero(reg.perfilesPeriodo)} completaron el perfil`,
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
                  nota: `${formatoNumero(inv.rebotes)} rebotes · ${formatoNumero(inv.quejas)} quejas`,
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
                nota: `${formatoNumero(e.recordatorios.enviados)} mails en total`,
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
            WhatsApp.
          </li>
          <li>Cuentas, perfiles, publicaciones y mensajes son exactos: salen directo de la base.</li>
        </ul>
      </details>
      <p className="est-nota">Las fechas van en hora argentina.</p>
    </>
  );
}

/** "Invitación a clientes de la tienda: mandándose / frenada (motivo)". */
function EstadoInvitacion({ inv }: { inv: NonNullable<Estadisticas["invitaciones"]> }) {
  return (
    <p className={"est-estado" + (inv.activo ? " is-ok" : " is-frenado")}>
      Invitación a clientes de la tienda: <strong>{inv.activo ? "mandándose" : "frenada"}</strong>
      {inv.activo
        ? ` (hasta ${formatoNumero(inv.topeDiario)} por día)`
        : inv.frenadoMotivo
          ? ` — ${inv.frenadoMotivo}${inv.frenadoAt ? ` (${fechaHora(inv.frenadoAt)})` : ""}`
          : ""}
    </p>
  );
}
