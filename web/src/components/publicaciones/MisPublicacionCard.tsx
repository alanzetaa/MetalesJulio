import { fotosValidas } from "../../utils/fotosValidas";
import { Link } from "react-router-dom";
import type { PublicacionRow } from "../../lib/database.types";
import { FotoPublicacion } from "../ui/FotoPublicacion";
import { Icono } from "../ui/Icono";
import { capitalizarOracion } from "../../utils/format";
import { EDIT_WINDOW_MINUTES, MAX_FOTOS, puedeEditarPublicacion, tipoBadgeClass, tipoCardClass, tipoLabel } from "../../utils/publicaciones";

export type MisPublicacionItem = PublicacionRow & { likes_count: number };

interface MisPublicacionCardProps {
  item: MisPublicacionItem;
  onDelete: (id: string) => void;
  onEditar: (item: MisPublicacionItem) => void;
  onAgregarFoto: (id: string) => void;
  onQuitarFoto: (id: string, index: number) => void;
  onOpenFoto: (fotoPaths: string[], index: number) => void;
}

export function MisPublicacionCard({
  item,
  onDelete,
  onEditar,
  onAgregarFoto,
  onQuitarFoto,
  onOpenFoto,
}: MisPublicacionCardProps) {
  const fotos = fotosValidas(item.foto_paths);
  const editable = puedeEditarPublicacion(item.created_at);

  return (
    <div className={"card " + tipoCardClass(item.tipo)}>
      <div className="card-top-row">
        <div className="badge-row">
          <span className={"badge-tipo " + tipoBadgeClass(item.tipo)}>{tipoLabel(item.tipo)}</span>
          {/* Mismo comportamiento que en el feed: lleva al buscador filtrado
              por ese rubro (que además excluye las propias, así se ve lo que
              publican los demás en el mismo rubro). */}
          <Link to={`/buscar?rubro=${encodeURIComponent(item.categoria)}`} className="badge badge-link">
            {item.categoria}
          </Link>
        </div>
        <span className="like-btn">
          <span className="heart">
            <Icono nombre="corazon" tamano={22} fill="currentColor" />
          </span>
          <span className="visually-hidden">Me gusta:</span>
          {item.likes_count}
        </span>
      </div>
      <p className="card-name">{capitalizarOracion(item.titulo)}</p>
      <p className="card-desc">{capitalizarOracion(item.descripcion)}</p>
      <div className="mis-pub-fotos-row">
        {fotos.map((path, i) => (
          <div className="mis-pub-foto-thumb" key={path}>
            <FotoPublicacion path={path} onClick={() => onOpenFoto(fotos, i)} />
            <button
              type="button"
              className="mis-pub-foto-quitar"
              title="Quitar esta foto"
              aria-label="Quitar esta foto"
              onClick={() => onQuitarFoto(item.id, i)}
            >
              <Icono nombre="cerrar" tamano={12} strokeWidth={2.6} />
            </button>
          </div>
        ))}
        {fotos.length < MAX_FOTOS && (
          <button
            type="button"
            className="mis-pub-foto-add"
            title="Agregar foto"
            onClick={() => onAgregarFoto(item.id)}
          >
            +
          </button>
        )}
      </div>
      <div className="card-actions">
        <button
          className="btn btn-outline-dark"
          disabled={!editable}
          title={editable ? undefined : `Ya pasaron los ${EDIT_WINDOW_MINUTES} minutos, no se puede editar`}
          onClick={() => onEditar(item)}
        >
          Editar
        </button>
        <button className="btn btn-danger" onClick={() => onDelete(item.id)}>
          Eliminar
        </button>
      </div>
    </div>
  );
}
