import { describe, expect, it } from "vitest";
import {
  ejeDe,
  etiquetaDia,
  nombreOrigen,
  nombrePagina,
  normalizarEstadisticas,
  porcentaje,
} from "../../src/utils/estadisticas";

// Forma real de admin_estadisticas() (los números de jsonb llegan como número).
const RESPUESTA = {
  generado_at: "2026-12-25T22:00:00+00:00",
  dias: 30,
  desde: "2026-11-26",
  hasta: "2026-12-25",
  visitas: {
    personas: 120,
    con_sesion: 30,
    sesiones: 150,
    vistas: 900,
    hoy: { personas: 12, con_sesion: 3, vistas: 70 },
    serie: [
      { dia: "2026-12-24", personas: 10, con_sesion: 2, vistas: 50 },
      { dia: "2026-12-25", personas: 12, con_sesion: 3, vistas: 70 },
    ],
    origenes: [
      { origen: "instagram", sesiones: 80 },
      { origen: "directo", sesiones: 70 },
    ],
    referentes: [{ referente: "l.instagram.com", sesiones: 40 }],
    dispositivos: [{ dispositivo: "celular", personas: 100 }],
    paginas: [{ ruta: "/buscar", vistas: 500 }],
    perfiles: [{ id: "p1", nombre: "ana", apellido: "gómez", personas: 9 }],
    embudo: {
      nuevos: 100,
      intentaron: 20,
      abrieron_registro: 15,
      se_registraron: 6,
      cuentas: 6,
      origenes: [{ origen: "instagram", personas: 5 }],
    },
  },
  registros: {
    cuentas_total: 372,
    perfiles_total: 306,
    a_medias: 66,
    cuentas_periodo: 20,
    perfiles_periodo: 15,
    serie: [{ dia: "2026-12-25", cuentas: 2, perfiles: 1 }],
  },
  comunidad: {
    publicaciones_activas: 155,
    ofrezco: 140,
    busco: 15,
    publicaciones_periodo: 10,
    mensajes_periodo: 4,
    conversaciones_periodo: 2,
    likes_periodo: 30,
    serie_mensajes: [{ dia: "2026-12-25", mensajes: 1 }],
    rubros: [{ rubro: "Joyería", cantidad: 50 }],
    provincias: [{ provincia: "CABA", cantidad: 80 }],
  },
  invitaciones: {
    activo: true,
    frenado_motivo: null,
    frenado_at: null,
    tope_diario: 50,
    enviadas: 500,
    enviadas_24h: 50,
    pendientes: 7000,
    bajas: 3,
    rebotes: 2,
    quejas: 0,
    se_sumaron: 4,
  },
  recordatorios: null,
};

describe("normalizarEstadisticas", () => {
  it("pasa la respuesta real a la forma de la pantalla", () => {
    const e = normalizarEstadisticas(RESPUESTA);
    expect(e.dias).toBe(30);
    expect(e.visitas.personas).toBe(120);
    expect(e.visitas.hoy).toEqual({ personas: 12, conSesion: 3, vistas: 70 });
    expect(e.visitas.serie[1]).toEqual({ dia: "2026-12-25", personas: 12, conSesion: 3, vistas: 70 });
    expect(e.visitas.origenes).toEqual([
      { clave: "instagram", valor: 80 },
      { clave: "directo", valor: 70 },
    ]);
    expect(e.visitas.embudo).toMatchObject({ nuevos: 100, intentaron: 20, abrieronRegistro: 15, seRegistraron: 6 });
    expect(e.visitas.perfiles[0]).toEqual({ id: "p1", nombre: "ana", apellido: "gómez", personas: 9 });
    expect(e.registros).toMatchObject({ cuentasTotal: 372, perfilesTotal: 306, aMedias: 66 });
    expect(e.comunidad.rubros).toEqual([{ clave: "Joyería", valor: 50 }]);
    expect(e.invitaciones).toMatchObject({ activo: true, topeDiario: 50, seSumaron: 4 });
    expect(e.recordatorios).toBeNull();
  });

  it("nunca se rompe con una respuesta vacía, rara o de una versión vieja", () => {
    for (const raw of [null, undefined, "texto", 42, [], {}, { visitas: "x", registros: [], comunidad: null }]) {
      const e = normalizarEstadisticas(raw);
      expect(e.visitas.personas).toBe(0);
      expect(e.visitas.serie).toEqual([]);
      expect(e.visitas.embudo.origenes).toEqual([]);
      expect(e.registros.serie).toEqual([]);
      expect(e.comunidad.rubros).toEqual([]);
      expect(e.invitaciones).toBeNull();
    }
  });

  it("números como texto se leen; negativos, NaN o basura quedan en 0", () => {
    const e = normalizarEstadisticas({ visitas: { personas: "15", vistas: -3, sesiones: "abc", con_sesion: Infinity } });
    expect(e.visitas.personas).toBe(15);
    expect(e.visitas.vistas).toBe(0);
    expect(e.visitas.sesiones).toBe(0);
    expect(e.visitas.conSesion).toBe(0);
  });

  it("descarta filas sin nombre o días sin fecha", () => {
    const e = normalizarEstadisticas({
      visitas: { origenes: [{ origen: "", sesiones: 3 }, { sesiones: 2 }, { origen: "mail", sesiones: 1 }], serie: [{ personas: 3 }] },
    });
    expect(e.visitas.origenes).toEqual([{ clave: "mail", valor: 1 }]);
    expect(e.visitas.serie).toEqual([]);
  });
});

describe("ayudas de formato", () => {
  it("porcentaje redondea y no divide por cero", () => {
    expect(porcentaje(1, 3)).toBe("33%");
    expect(porcentaje(2, 3)).toBe("67%");
    expect(porcentaje(5, 0)).toBe("—");
  });

  it("etiquetaDia usa el día de la semana de esa fecha", () => {
    expect(etiquetaDia("2026-12-25")).toBe("vie 25/12");
    expect(etiquetaDia("2026-12-21")).toBe("lun 21/12");
    expect(etiquetaDia("cualquier cosa")).toBe("cualquier cosa");
  });

  it("nombres legibles para orígenes y páginas", () => {
    expect(nombreOrigen("directo")).toBe("Directo o sin dato");
    expect(nombreOrigen("raro")).toBe("raro");
    expect(nombrePagina("/perfil/:id")).toBe("Perfiles públicos");
    expect(nombrePagina("/")).toBe("Portada");
  });

  it("el eje siempre arranca en 0 y llega a un tope redondo que cubre el máximo", () => {
    expect(ejeDe(0)).toEqual([0, 1]);
    expect(ejeDe(3)).toEqual([0, 1, 2, 3]);
    expect(ejeDe(13)).toEqual([0, 5, 10, 15]);
    expect(ejeDe(100)).toEqual([0, 25, 50, 75, 100]);
    expect(ejeDe(101)).toEqual([0, 50, 100, 150]);
    for (const max of [1, 7, 19, 47, 333, 1234, 20000]) {
      const m = ejeDe(max);
      expect(m[0]).toBe(0);
      expect(m[m.length - 1]).toBeGreaterThanOrEqual(max);
      expect(m.length).toBeLessThanOrEqual(7);
    }
  });
});

describe("ejeDe: sin marcas con decimales", () => {
  it("con máximos de 8 a 10 no aparece 2,5 (se cuentan personas y mensajes)", () => {
    expect(ejeDe(8)).toEqual([0, 2, 4, 6, 8]);
    expect(ejeDe(9)).toEqual([0, 5, 10]);
    expect(ejeDe(10)).toEqual([0, 5, 10]);
  });

  it("ningún máximo de 0 a 5000 produce una marca no entera", () => {
    for (let max = 0; max <= 5000; max++) {
      const m = ejeDe(max);
      for (const v of m) expect(Number.isInteger(v)).toBe(true);
      expect(m[m.length - 1]).toBeGreaterThanOrEqual(max);
      expect(m.length).toBeLessThanOrEqual(7);
    }
  });
});

describe("normalizarEstadisticas: tope diario", () => {
  it("lee el tope y los días que llegaron al tope", () => {
    const e = normalizarEstadisticas({
      visitas: { tope_diario: 5000, dias_tope: ["2026-12-24", "2026-12-25"] },
    });
    expect(e.visitas.topeDiario).toBe(5000);
    expect(e.visitas.diasTope).toEqual(["2026-12-24", "2026-12-25"]);
  });

  it("si faltan o vienen raros quedan en 0 / lista vacía, y descarta fechas mal formadas", () => {
    const vacio = normalizarEstadisticas({});
    expect(vacio.visitas.topeDiario).toBe(0);
    expect(vacio.visitas.diasTope).toEqual([]);
    const raro = normalizarEstadisticas({ visitas: { dias_tope: ["2026-12-24", 5, null, "ayer", "2026-12-25T00:00"] } });
    expect(raro.visitas.diasTope).toEqual(["2026-12-24"]);
    expect(normalizarEstadisticas({ visitas: { dias_tope: "2026-12-24" } }).visitas.diasTope).toEqual([]);
  });
});
