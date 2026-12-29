import type { AdminConsultaRow, AdminMensajeRow, ConsultaAdminRow } from "../lib/database.types";
import { fotosValidas } from "./fotosValidas";

/**
 * "Contactá a un administrador" (ver reglas.md): la charla de cada miembro
 * con HQ Metales, con fotos. Los topes coinciden con los de la base
 * (controlar_consulta_admin en supabase-schema.sql): si se cambian acá, hay
 * que cambiarlos allá también.
 */
// Las mismas que deja subir una publicación (MAX_FOTOS), con la misma
// compresión y el mismo tope de 5MB.
export const MAX_FOTOS_CONSULTA = 2;
export const MAX_LARGO_CONSULTA = 5000;

/** Cómo se ve HQ Metales del otro lado de la charla. */
export const NOMBRE_ADMINISTRADOR = "Administrador";
/** Lo que va en la columna "Publicación" de la tabla de HQ. */
export const ETIQUETA_CONSULTA = "Consulta al administrador";
/** Lo mismo, en las respuestas de HQ (pedido de Alan, 28/12/2026: que se distingan). */
export const ETIQUETA_RESPUESTA = "Respuesta del administrador";

export interface ResumenConsulta {
  /** El último mensaje de la charla (null si todavía no escribió nunca). */
  ultimo: ConsultaAdminRow | null;
  /** Respuestas de HQ que la persona todavía no vio. */
  noLeidos: number;
}

export function resumirConsulta(filas: ConsultaAdminRow[]): ResumenConsulta {
  let ultimo: ConsultaAdminRow | null = null;
  let noLeidos = 0;
  for (const f of filas) {
    if (!ultimo || new Date(f.created_at) > new Date(ultimo.created_at)) ultimo = f;
    if (f.de_admin && !f.leido_at) noLeidos++;
  }
  return { ultimo, noLeidos };
}

/** La charla en orden (la más vieja arriba), como un hilo de mensajes. */
export function ordenarCharla<T extends { created_at: string }>(filas: T[]): T[] {
  return filas.slice().sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

/**
 * Una fila de la tabla "Mensajes de la comunidad" de HQ: un mensaje entre
 * miembros, o un mensaje de la charla con el administrador (con "consulta").
 */
export type FilaMensajeHQ = AdminMensajeRow & {
  consulta?: { usuarioId: string; deAdmin: boolean; fotoPaths: string[] };
};

/**
 * Las consultas, con la forma de la tabla de HQ: De "Pepito" para
 * "Administrador" (y al revés en las respuestas). Sin perfil (se lo
 * borraron), el nombre va vacío y la tabla muestra "(sin perfil)".
 */
export function consultasComoFilas(consultas: AdminConsultaRow[]): FilaMensajeHQ[] {
  return consultas.map((c) => {
    const persona = { id: c.usuario_id, nombre: c.usuario_nombre ?? "", apellido: c.usuario_apellido ?? "" };
    const admin = { id: "", nombre: NOMBRE_ADMINISTRADOR, apellido: "" };
    const de = c.de_admin ? admin : persona;
    const para = c.de_admin ? persona : admin;
    return {
      id: c.id,
      created_at: c.created_at,
      publicacion_id: "",
      publicacion_titulo: c.de_admin ? ETIQUETA_RESPUESTA : ETIQUETA_CONSULTA,
      remitente_id: de.id,
      remitente_nombre: de.nombre,
      remitente_apellido: de.apellido,
      destinatario_id: para.id,
      destinatario_nombre: para.nombre,
      destinatario_apellido: para.apellido,
      cuerpo: c.cuerpo,
      publicacion_eliminada_at: null,
      consulta: { usuarioId: c.usuario_id, deAdmin: c.de_admin, fotoPaths: fotosValidas(c.foto_paths) },
    };
  });
}

/** Mensajes entre miembros y consultas juntos, del más nuevo al más viejo. */
export function juntarMensajesYConsultas(mensajes: AdminMensajeRow[], consultas: AdminConsultaRow[]): FilaMensajeHQ[] {
  return [...mensajes, ...consultasComoFilas(consultas)].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/**
 * Las charlas que esperan respuesta de HQ: el último mensaje es de la persona.
 * Devuelve, por persona, el id de ese último mensaje (para marcarlo en la
 * tabla).
 */
export function consultasSinResponder(consultas: AdminConsultaRow[]): Map<string, string> {
  const ultimo = new Map<string, AdminConsultaRow>();
  for (const c of consultas) {
    const previo = ultimo.get(c.usuario_id);
    if (!previo || new Date(c.created_at) > new Date(previo.created_at)) ultimo.set(c.usuario_id, c);
  }
  const pendientes = new Map<string, string>();
  for (const [usuarioId, c] of ultimo) if (!c.de_admin) pendientes.set(usuarioId, c.id);
  return pendientes;
}

/** El texto de error de la base, en palabras de la persona. */
export function mensajeErrorConsulta(error: { message: string }): string {
  const m = error.message;
  if (m.indexOf("consultas en 24 horas") !== -1 || m.indexOf("hasta 2 fotos") !== -1 || m.indexOf("demasiado largo") !== -1) {
    return m;
  }
  if (m.indexOf("row-level security") !== -1) {
    return "No se pudo enviar la consulta. Revisá que tu perfil esté completo y que el texto no tenga palabras no permitidas.";
  }
  return `Error al enviar: ${m}`;
}
