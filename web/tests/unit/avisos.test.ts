import { describe, expect, it } from "vitest";
import {
  claveAviso,
  etiquetaDiaAviso,
  hoyArgentina,
  numeroCampana,
  textoAviso,
  tituloParaAviso,
  totalNuevos,
  ultimoMostrado,
  type AvisoMeGusta,
} from "../../src/utils/avisos";

function aviso(parcial: Partial<AvisoMeGusta>): AvisoMeGusta {
  return {
    publicacion_id: "p1",
    titulo: "anillo de plata",
    dia: "2026-12-29",
    cantidad: 1,
    nuevos: 0,
    ultimo_at: "2026-12-29T15:00:00Z",
    ...parcial,
  };
}

describe("textoAviso", () => {
  it("todos nuevos: singular y plural", () => {
    expect(textoAviso(1, 1)).toBe("1 me gusta nuevo");
    expect(textoAviso(2, 2)).toBe("2 me gusta nuevos");
  });
  it("ninguno nuevo: solo la cantidad", () => {
    expect(textoAviso(3, 0)).toBe("3 me gusta");
    expect(textoAviso(1, 0)).toBe("1 me gusta");
  });
  it("algunos nuevos: la cantidad y cuántos son nuevos", () => {
    expect(textoAviso(3, 2)).toBe("3 me gusta, 2 nuevos");
    expect(textoAviso(3, 1)).toBe("3 me gusta, 1 nuevo");
  });
});

describe("etiquetaDiaAviso", () => {
  it("hoy, ayer y si no la fecha DD/MM", () => {
    expect(etiquetaDiaAviso("2026-12-29", "2026-12-29")).toBe("hoy");
    expect(etiquetaDiaAviso("2026-12-28", "2026-12-29")).toBe("ayer");
    expect(etiquetaDiaAviso("2026-12-26", "2026-12-29")).toBe("26/12");
  });
  it("ayer también cruzando de mes y de año", () => {
    expect(etiquetaDiaAviso("2026-12-31", "2027-01-01")).toBe("ayer");
    expect(etiquetaDiaAviso("2026-11-30", "2026-12-01")).toBe("ayer");
  });
});

describe("hoyArgentina", () => {
  it("usa la hora de Argentina, no la del aparato ni UTC", () => {
    // 02:30 UTC del 30/12 = 23:30 del 29/12 en Argentina.
    expect(hoyArgentina(new Date("2026-12-30T02:30:00Z"))).toBe("2026-12-29");
    expect(hoyArgentina(new Date("2026-12-30T03:30:00Z"))).toBe("2026-12-30");
  });
});

describe("totalNuevos y numeroCampana", () => {
  it("suma los nuevos de todos los renglones", () => {
    expect(totalNuevos([aviso({ nuevos: 2 }), aviso({ nuevos: 0 }), aviso({ nuevos: 3 })])).toBe(5);
    expect(totalNuevos([])).toBe(0);
  });
  it("hasta 99 el número, después 99+", () => {
    expect(numeroCampana(7)).toBe("7");
    expect(numeroCampana(99)).toBe("99");
    expect(numeroCampana(100)).toBe("99+");
  });
});

describe("ultimoMostrado", () => {
  it("la fecha del último me gusta de la lista", () => {
    expect(
      ultimoMostrado([
        aviso({ ultimo_at: "2026-12-28T10:00:00Z" }),
        aviso({ ultimo_at: "2026-12-29T18:30:00.123Z" }),
        aviso({ ultimo_at: "2026-12-27T09:00:00Z" }),
      ])
    ).toBe("2026-12-29T18:30:00.123Z");
  });
  it("devuelve la fecha tal cual vino de la base, con microsegundos", () => {
    // Si se recortara a milésimas, el último me gusta (…123456) quedaba
    // después de "visto hasta" (…123) y seguía contando como nuevo.
    expect(
      ultimoMostrado([
        aviso({ ultimo_at: "2026-12-29T18:30:00.123456+00:00" }),
        aviso({ ultimo_at: "2026-12-29T18:30:00.123001+00:00" }),
        aviso({ ultimo_at: "2026-12-28T10:00:00.5+00:00" }),
      ])
    ).toBe("2026-12-29T18:30:00.123456+00:00");
  });
  it("lista vacía: nada que marcar", () => {
    expect(ultimoMostrado([])).toBeNull();
  });
});

describe("tituloParaAviso", () => {
  it("saca el punto final (se leía 'de rata. recibió') y pone la primera en mayúscula", () => {
    expect(tituloParaAviso("bombilla de alpaca con calado de rata.")).toBe("Bombilla de alpaca con calado de rata");
    expect(tituloParaAviso("Dije de rata con piedra. ")).toBe("Dije de rata con piedra");
    expect(tituloParaAviso("Anillos en cobre...")).toBe("Anillos en cobre");
    expect(tituloParaAviso("Aros de cobre;")).toBe("Aros de cobre");
    expect(tituloParaAviso("Mate imperial:")).toBe("Mate imperial");
    expect(tituloParaAviso("Pulsera trenzada…")).toBe("Pulsera trenzada");
  });
  it("deja los puntos de adentro y los signos ! y ?", () => {
    expect(tituloParaAviso("Anillo 925. Hecho a mano")).toBe("Anillo 925. Hecho a mano");
    expect(tituloParaAviso("¡Oferta de mates!")).toBe("¡Oferta de mates!");
    expect(tituloParaAviso("¿Alguien hace bombillas?")).toBe("¿Alguien hace bombillas?");
  });
  it("sin título no se rompe", () => {
    expect(tituloParaAviso(null)).toBe("");
    expect(tituloParaAviso("...")).toBe("");
  });
});

describe("claveAviso", () => {
  it("una publicación en un día", () => {
    expect(claveAviso(aviso({ publicacion_id: "p9", dia: "2026-12-20" }))).toBe("p9|2026-12-20");
  });
});
