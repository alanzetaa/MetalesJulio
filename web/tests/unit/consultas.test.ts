import { describe, expect, it } from "vitest";
import type { AdminConsultaRow, AdminMensajeRow, ConsultaAdminRow } from "../../src/lib/database.types";
import {
  ETIQUETA_CONSULTA,
  ETIQUETA_RESPUESTA,
  MAX_FOTOS_CONSULTA,
  NOMBRE_ADMINISTRADOR,
  consultasComoFilas,
  consultasSinResponder,
  juntarMensajesYConsultas,
  mensajeErrorConsulta,
  ordenarCharla,
  resumirConsulta,
} from "../../src/utils/consultas";

// "Contactá a un administrador" (ver reglas.md).

const PEPITO = "11111111-1111-4111-8111-111111111111";
const ANA = "22222222-2222-4222-8222-222222222222";

function fila(p: Partial<ConsultaAdminRow> & { id: string; created_at: string }): ConsultaAdminRow {
  return { usuario_id: PEPITO, de_admin: false, cuerpo: "hola", foto_paths: [], leido_at: null, ...p };
}

function consultaHQ(p: Partial<AdminConsultaRow> & { id: string; created_at: string }): AdminConsultaRow {
  return {
    usuario_id: PEPITO,
    usuario_nombre: "pepito",
    usuario_apellido: "pérez",
    de_admin: false,
    cuerpo: "No puedo subir fotos",
    foto_paths: [],
    ...p,
  };
}

function mensaje(id: string, created_at: string): AdminMensajeRow {
  return {
    id,
    created_at,
    publicacion_id: "pub-1",
    publicacion_titulo: "Anillo de plata",
    remitente_id: ANA,
    remitente_nombre: "Ana",
    remitente_apellido: "Gómez",
    destinatario_id: PEPITO,
    destinatario_nombre: "Pepito",
    destinatario_apellido: "Pérez",
    cuerpo: "¿Lo hacés en oro?",
    publicacion_eliminada_at: null,
  };
}

describe("los topes coinciden con la base", () => {
  it("hasta 2 fotos por mensaje", () => {
    expect(MAX_FOTOS_CONSULTA).toBe(2);
  });
});

describe("resumirConsulta (el renglón fijo de Mensajes)", () => {
  it("sin mensajes: no hay último ni respuestas sin leer", () => {
    expect(resumirConsulta([])).toEqual({ ultimo: null, noLeidos: 0 });
  });

  it("el último es el más nuevo, aunque la lista venga desordenada", () => {
    const r = resumirConsulta([
      fila({ id: "b", created_at: "2026-12-20T10:00:00Z" }),
      fila({ id: "c", created_at: "2026-12-21T09:00:00Z", de_admin: true }),
      fila({ id: "a", created_at: "2026-12-19T10:00:00Z" }),
    ]);
    expect(r.ultimo?.id).toBe("c");
  });

  it("solo cuentan como sin leer las respuestas de HQ que no vio", () => {
    const r = resumirConsulta([
      fila({ id: "a", created_at: "2026-12-19T10:00:00Z" }), // lo que escribió la persona no cuenta
      fila({ id: "b", created_at: "2026-12-20T10:00:00Z", de_admin: true, leido_at: "2026-12-20T11:00:00Z" }),
      fila({ id: "c", created_at: "2026-12-21T10:00:00Z", de_admin: true }),
      fila({ id: "d", created_at: "2026-12-21T10:05:00Z", de_admin: true }),
    ]);
    expect(r.noLeidos).toBe(2);
  });
});

describe("ordenarCharla", () => {
  it("la más vieja arriba, sin tocar la lista original", () => {
    const original = [
      fila({ id: "b", created_at: "2026-12-20T10:00:00Z" }),
      fila({ id: "a", created_at: "2026-12-19T10:00:00Z" }),
    ];
    expect(ordenarCharla(original).map((f) => f.id)).toEqual(["a", "b"]);
    expect(original.map((f) => f.id)).toEqual(["b", "a"]);
  });
});

describe("consultasComoFilas (la tabla de HQ)", () => {
  it('lo que manda la persona va De "Pepito" Para "Administrador"', () => {
    const [f] = consultasComoFilas([consultaHQ({ id: "c1", created_at: "2026-12-20T10:00:00Z" })]);
    expect(f.remitente_nombre).toBe("pepito");
    expect(f.remitente_apellido).toBe("pérez");
    expect(f.destinatario_nombre).toBe(NOMBRE_ADMINISTRADOR);
    expect(f.destinatario_apellido).toBe("");
    expect(f.publicacion_titulo).toBe(ETIQUETA_CONSULTA);
    expect(f.consulta).toEqual({ usuarioId: PEPITO, deAdmin: false, fotoPaths: [] });
  });

  it("la respuesta de HQ va al revés: De Administrador Para la persona", () => {
    const [f] = consultasComoFilas([
      consultaHQ({ id: "c2", created_at: "2026-12-20T10:00:00Z", de_admin: true, cuerpo: "Ya lo arreglamos" }),
    ]);
    expect(f.remitente_nombre).toBe(NOMBRE_ADMINISTRADOR);
    expect(f.destinatario_nombre).toBe("pepito");
    expect(f.consulta?.deAdmin).toBe(true);
    expect(f.publicacion_titulo).toBe(ETIQUETA_RESPUESTA);
    expect(ETIQUETA_RESPUESTA).toBe("Respuesta del administrador");
  });

  it("sin perfil (se lo borraron), el nombre queda vacío y no se rompe", () => {
    const [f] = consultasComoFilas([
      consultaHQ({ id: "c3", created_at: "2026-12-20T10:00:00Z", usuario_nombre: null, usuario_apellido: null }),
    ]);
    expect(f.remitente_nombre).toBe("");
    expect(f.remitente_apellido).toBe("");
  });

  it("guarda las fotos válidas para mostrar cuántas son", () => {
    const [f] = consultasComoFilas([
      consultaHQ({
        id: "c4",
        created_at: "2026-12-20T10:00:00Z",
        foto_paths: [`${PEPITO}/a.jpg`, `${PEPITO}/b.jpg`],
      }),
    ]);
    expect(f.consulta?.fotoPaths).toEqual([`${PEPITO}/a.jpg`, `${PEPITO}/b.jpg`]);
  });
});

describe("juntarMensajesYConsultas", () => {
  it("mezcla mensajes y consultas, del más nuevo al más viejo", () => {
    const filas = juntarMensajesYConsultas(
      [mensaje("m1", "2026-12-19T10:00:00Z"), mensaje("m2", "2026-12-22T10:00:00Z")],
      [consultaHQ({ id: "c1", created_at: "2026-12-20T10:00:00Z" })]
    );
    expect(filas.map((f) => f.id)).toEqual(["m2", "c1", "m1"]);
    expect(filas[0].consulta).toBeUndefined();
    expect(filas[1].consulta).toBeDefined();
  });
});

describe("consultasSinResponder", () => {
  it("marca la charla cuyo último mensaje es de la persona, en ese último mensaje", () => {
    const pendientes = consultasSinResponder([
      consultaHQ({ id: "p1", created_at: "2026-12-19T10:00:00Z" }),
      consultaHQ({ id: "p2", created_at: "2026-12-20T10:00:00Z" }),
    ]);
    expect([...pendientes]).toEqual([[PEPITO, "p2"]]);
  });

  it("si HQ ya contestó después, no queda pendiente", () => {
    const pendientes = consultasSinResponder([
      consultaHQ({ id: "p1", created_at: "2026-12-19T10:00:00Z" }),
      consultaHQ({ id: "p2", created_at: "2026-12-20T10:00:00Z", de_admin: true }),
    ]);
    expect(pendientes.size).toBe(0);
  });

  it("cada persona por separado", () => {
    const pendientes = consultasSinResponder([
      consultaHQ({ id: "p1", created_at: "2026-12-19T10:00:00Z" }),
      consultaHQ({ id: "p2", created_at: "2026-12-20T10:00:00Z", de_admin: true }),
      consultaHQ({ id: "a1", created_at: "2026-12-21T10:00:00Z", usuario_id: ANA }),
    ]);
    expect([...pendientes]).toEqual([[ANA, "a1"]]);
  });

  it("si la persona volvió a escribir después de la respuesta, vuelve a quedar pendiente", () => {
    const pendientes = consultasSinResponder([
      consultaHQ({ id: "p1", created_at: "2026-12-19T10:00:00Z" }),
      consultaHQ({ id: "p2", created_at: "2026-12-20T10:00:00Z", de_admin: true }),
      consultaHQ({ id: "p3", created_at: "2026-12-21T10:00:00Z" }),
    ]);
    expect(pendientes.get(PEPITO)).toBe("p3");
  });
});

describe("mensajeErrorConsulta", () => {
  it("los avisos de la base que ya están en palabras de la persona pasan tal cual", () => {
    for (const m of [
      "Llegaste al límite de 4 consultas en 24 horas. Esperá la respuesta del equipo o probá más tarde.",
      "Se pueden mandar hasta 2 fotos por mensaje.",
      "El texto es demasiado largo.",
    ]) {
      expect(mensajeErrorConsulta({ message: m })).toBe(m);
    }
  });

  it("un rechazo de permisos se explica sin jerga", () => {
    expect(mensajeErrorConsulta({ message: 'new row violates row-level security policy for table "consultas_admin"' })).toBe(
      "No se pudo enviar la consulta. Revisá que tu perfil esté completo y que el texto no tenga palabras no permitidas."
    );
  });

  it("cualquier otro error se muestra con su texto", () => {
    expect(mensajeErrorConsulta({ message: "Failed to fetch" })).toBe("Error al enviar: Failed to fetch");
  });
});
