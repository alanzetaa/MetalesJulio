import { describe, expect, it } from "vitest";
import {
  cuantos,
  desdeOrigen,
  diaYHoraArgentina,
  ejeDe,
  etiquetaDia,
  nombreOrigen,
  nombrePagina,
  normalizarEstadisticas,
  normalizarQuienesEntraron,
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
    // Esta respuesta es de la función de antes del 31/12: sin "vieron los trabajos" por día.
    expect(e.visitas.serie[1]).toEqual({ dia: "2026-12-25", personas: 12, conSesion: 3, vieronTrabajos: 0, vistas: 70 });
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

describe("normalizarEstadisticas: vieron los trabajos y se fueron sin mirar (31/12/2026)", () => {
  it("lee lo nuevo de admin_estadisticas()", () => {
    const e = normalizarEstadisticas({
      dias: 1,
      visitas: {
        personas: 38,
        con_sesion: 10,
        vieron_trabajos: 20,
        solo_portada: 15,
        medicion_desde: "2026-12-28",
        serie: [{ dia: "2026-12-31", personas: 38, con_sesion: 10, vieron_trabajos: 20, vistas: 137 }],
        origenes_personas: [
          { origen: "instagram", personas: 25 },
          { origen: "desconocido", personas: 1 },
        ],
      },
    });
    expect(e.visitas.vieronTrabajos).toBe(20);
    expect(e.visitas.soloPortada).toBe(15);
    expect(e.visitas.conDesglose).toBe(true);
    expect(e.visitas.medicionDesde).toBe("2026-12-28");
    expect(e.visitas.serie[0].vieronTrabajos).toBe(20);
    expect(e.visitas.origenesPersonas).toEqual([
      { clave: "instagram", valor: 25 },
      { clave: "desconocido", valor: 1 },
    ]);
  });

  it("con la función de antes (sin lo nuevo) no se rompe y avisa que falta el desglose", () => {
    const e = normalizarEstadisticas({ visitas: { personas: 4, con_sesion: 1, serie: [{ dia: "2026-12-31", personas: 4 }] } });
    expect(e.visitas.conDesglose).toBe(false);
    expect([e.visitas.vieronTrabajos, e.visitas.soloPortada, e.visitas.serie[0].vieronTrabajos]).toEqual([0, 0, 0]);
    expect(e.visitas.medicionDesde).toBeNull();
    expect(e.visitas.origenesPersonas).toEqual([]);
    // Un vieron_trabajos en 0 sigue siendo la función nueva.
    expect(normalizarEstadisticas({ visitas: { vieron_trabajos: 0 } }).visitas.conDesglose).toBe(true);
    expect(normalizarEstadisticas({ visitas: { medicion_desde: "ayer" } }).visitas.medicionDesde).toBeNull();
  });
});

describe("normalizarQuienesEntraron (admin_visitantes)", () => {
  it("pasa la respuesta a la forma de la pantalla", () => {
    const q = normalizarQuienesEntraron({
      dias: 1,
      desde: "2026-12-31",
      hasta: "2026-12-31",
      tope: 300,
      visitantes: {
        total: 1,
        filas: [
          {
            primera: "2026-12-31T13:32:00+00:00",
            ultima: "2026-12-31T13:40:00+00:00",
            veces: 1,
            paginas: 5,
            perfiles: 2,
            vio_trabajos: true,
            solo_portada: false,
            con_cuenta: false,
            cuenta_nueva: false,
            intento: true,
            abrio_registro: false,
            dispositivo: "celular",
            origen: "instagram",
          },
        ],
      },
      miembros: { total: 1, filas: [{ id: "m1", nombre: "ana", apellido: "gómez", ultima_actividad: "2026-12-31T14:00:00+00:00" }] },
    });
    expect(q.tope).toBe(300);
    expect(q.visitantes.filas[0]).toEqual({
      primera: "2026-12-31T13:32:00+00:00",
      ultima: "2026-12-31T13:40:00+00:00",
      veces: 1,
      paginas: 5,
      perfiles: 2,
      vioTrabajos: true,
      soloPortada: false,
      conCuenta: false,
      cuentaNueva: false,
      intento: true,
      abrioRegistro: false,
      dispositivo: "celular",
      origen: "instagram",
    });
    expect(q.miembros.filas).toEqual([{ id: "m1", nombre: "ana", apellido: "gómez", ultimaActividad: "2026-12-31T14:00:00+00:00" }]);
  });

  it("nunca se rompe: vacío, raro o con filas sin fecha", () => {
    for (const raro of [null, undefined, "x", 5, [], {}]) {
      const q = normalizarQuienesEntraron(raro);
      expect(q.visitantes).toEqual({ total: 0, filas: [] });
      expect(q.miembros).toEqual({ total: 0, filas: [] });
    }
    const q = normalizarQuienesEntraron({
      visitantes: { total: "3", filas: [{ primera: null }, { primera: "2026-12-31T10:00:00Z", vio_trabajos: "si" }, 7] },
      miembros: { filas: [{ id: "m1" }, { ultima_actividad: "2026-12-31T10:00:00Z" }] },
    });
    expect(q.visitantes.total).toBe(3);
    expect(q.visitantes.filas).toHaveLength(1);
    // Solo un true de verdad cuenta como true.
    expect(q.visitantes.filas[0].vioTrabajos).toBe(false);
    expect(q.visitantes.filas[0].ultima).toBe("2026-12-31T10:00:00Z");
    expect(q.miembros.filas).toEqual([]);
  });
});

describe("ayudas de la lista de quiénes entraron", () => {
  it("desdeOrigen lo dice en un renglón", () => {
    expect(desdeOrigen("instagram")).toBe("desde Instagram");
    expect(desdeOrigen("mail")).toBe("desde un mail");
    expect(desdeOrigen("directo")).toBe("directo o sin dato");
    expect(desdeOrigen("otro")).toBe("desde otro sitio");
    expect(desdeOrigen(null)).toBeNull();
  });

  it("diaYHoraArgentina: día y hora en la Argentina, 24 h, también pasada la medianoche", () => {
    expect(diaYHoraArgentina("2026-12-31T13:32:00Z")).toEqual({ dia: "2026-12-31", hora: "10:32" });
    // 02:30 UTC del 1/1 todavía es 31/12 a las 23:30 en la Argentina.
    expect(diaYHoraArgentina("2027-01-01T02:30:00Z")).toEqual({ dia: "2026-12-31", hora: "23:30" });
    expect(diaYHoraArgentina("2027-01-01T03:00:00Z")).toEqual({ dia: "2027-01-01", hora: "00:00" });
    expect(diaYHoraArgentina("cualquier cosa")).toBeNull();
    expect(diaYHoraArgentina(null)).toBeNull();
  });

  it("cuantos usa singular con 1", () => {
    expect(cuantos(1, "página", "páginas")).toBe("1 página");
    expect(cuantos(1200, "página", "páginas")).toBe("1.200 páginas");
  });
});
