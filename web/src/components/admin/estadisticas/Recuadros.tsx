import { useId, type ReactNode } from "react";
import { formatoNumero, porcentaje } from "../../../utils/estadisticas";

export interface Recuadro {
  valor: string;
  etiqueta: string;
  nota?: string;
  /**
   * Si se pasa, el recuadro es un botón (por ejemplo, abre la lista de
   * quiénes entraron). "abierto" dice si lo que abre está a la vista y
   * "controla" es el id de eso, para los lectores de pantalla.
   */
  alTocar?: () => void;
  abierto?: boolean;
  controla?: string;
  /** Texto de la acción, debajo de la nota ("Ver quiénes"). */
  accion?: string;
}

/**
 * Fila de recuadros con un número grande cada uno (ver reglas.md, "HQ:
 * Estadísticas"). "chicos" es la variante de los grupos (de dónde llegan,
 * aparatos, paso a paso, rubros): más angostos, entran de a dos en el celular.
 */
export function Recuadros({ recuadros, chicos = false }: { recuadros: Recuadro[]; chicos?: boolean }) {
  return (
    <div className={"est-tiles" + (chicos ? " est-tiles-chicos" : "")}>
      {recuadros.map((t) =>
        t.alTocar ? (
          <button
            type="button"
            className={"est-tile est-tile-boton" + (t.abierto ? " is-abierto" : "")}
            key={t.etiqueta}
            onClick={t.alTocar}
            aria-expanded={t.abierto ?? false}
            aria-controls={t.controla}
          >
            <b>{t.valor}</b>
            <span>{t.etiqueta}</span>
            {t.nota && <small>{t.nota}</small>}
            {t.accion && <em className="est-tile-accion">{t.accion}</em>}
          </button>
        ) : (
          <div className="est-tile" key={t.etiqueta}>
            <b>{t.valor}</b>
            <span>{t.etiqueta}</span>
            {t.nota && <small>{t.nota}</small>}
          </div>
        )
      )}
    </div>
  );
}

export interface FilaNumero {
  clave: string;
  nombre: string;
  valor: number;
  /** Si se pasa, reemplaza al porcentaje (ej. la base del embudo). */
  nota?: string;
}

interface GrupoProps {
  titulo: string;
  /** Aclaración corta debajo del título (qué se cuenta). */
  nota?: string;
  filas: FilaNumero[];
  /**
   * Cómo se lee el porcentaje de cada recuadro ("de las visitas"). La base es
   * la suma de las filas, salvo que se pase `total`.
   */
  porcentajeDe: string;
  total?: number;
  vacio?: string;
}

/** Un grupo con título y un recuadro por fila: número, nombre y su porcentaje. */
export function GrupoDeRecuadros({ titulo, nota, filas, porcentajeDe, total, vacio = "Todavía no hay datos." }: GrupoProps) {
  const idTitulo = useId();
  const base = total ?? filas.reduce((s, f) => s + f.valor, 0);
  return (
    <section className="est-grupo" aria-labelledby={idTitulo}>
      <h4 id={idTitulo} className="est-grupo-titulo">
        {titulo}
      </h4>
      {nota && <p className="est-nota">{nota}</p>}
      {filas.length === 0 ? (
        <p className="est-vacio">{vacio}</p>
      ) : (
        <Recuadros
          chicos
          recuadros={filas.map((f) => ({
            valor: formatoNumero(f.valor),
            etiqueta: f.nombre,
            nota: f.nota ?? `${porcentaje(f.valor, base)} ${porcentajeDe}`,
          }))}
        />
      )}
    </section>
  );
}

export interface FilaLista {
  clave: string;
  nombre: ReactNode;
  valor: number;
}

interface ListaProps {
  titulo: string;
  /** Qué es el número de cada fila ("visitantes", "páginas vistas"), al lado del título. */
  unidad: string;
  nota?: string;
  filas: FilaLista[];
  vacio?: string;
}

/**
 * Las listas largas (páginas, perfiles, sitios, provincias): un renglón por
 * fila con su puesto, el nombre y el número, sin barras. Vienen ordenadas de
 * mayor a menor desde la base.
 */
export function ListaConNumeros({ titulo, unidad, nota, filas, vacio = "Todavía no hay datos." }: ListaProps) {
  const idTitulo = useId();
  return (
    <section className="est-card" aria-labelledby={idTitulo}>
      <div className="est-card-head">
        <h4 id={idTitulo}>{titulo}</h4>
        <span className="est-card-sub">{unidad}</span>
      </div>
      {nota && <p className="est-nota">{nota}</p>}
      {filas.length === 0 ? (
        <p className="est-vacio">{vacio}</p>
      ) : (
        <ol className="est-lista">
          {filas.map((f) => (
            <li key={f.clave}>
              <span className="est-lista-nombre">{f.nombre}</span>
              <span className="est-lista-valor">{formatoNumero(f.valor)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
