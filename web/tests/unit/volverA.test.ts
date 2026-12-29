import { beforeEach, describe, expect, it } from "vitest";
import {
  borrarBusqueda,
  borrarVolverA,
  guardarBusqueda,
  guardarVolverA,
  leerVolverA,
  tomarBusqueda,
} from "../../src/utils/volverA";

const PERFIL = "/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

describe("volverA (volver a la página del modo visitante)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("guarda y devuelve una página pública", () => {
    guardarVolverA(PERFIL, 1000);
    expect(leerVolverA(2000)).toBe(PERFIL);
    guardarVolverA("/buscar", 1000);
    expect(leerVolverA(2000)).toBe("/buscar");
  });

  it("leer no la borra; borrar sí", () => {
    guardarVolverA(PERFIL, 1000);
    expect(leerVolverA(1500)).toBe(PERFIL);
    expect(leerVolverA(1500)).toBe(PERFIL);
    borrarVolverA();
    expect(leerVolverA(1500)).toBeNull();
  });

  it("una página que no es pública (o la portada) borra lo que hubiera", () => {
    guardarVolverA(PERFIL, 1000);
    guardarVolverA("/", 1000);
    expect(leerVolverA(1500)).toBeNull();
    guardarVolverA(PERFIL, 1000);
    guardarVolverA("/mensajes", 1000);
    expect(leerVolverA(1500)).toBeNull();
  });

  it("vence a los 30 minutos (y no acepta fechas del futuro)", () => {
    guardarVolverA(PERFIL, 0);
    expect(leerVolverA(30 * 60 * 1000)).toBe(PERFIL);
    expect(leerVolverA(30 * 60 * 1000 + 1)).toBeNull();
    guardarVolverA(PERFIL, 5000);
    expect(leerVolverA(1000)).toBeNull();
  });

  it("ignora datos rotos o páginas que no son públicas aunque alguien las haya escrito a mano", () => {
    window.sessionStorage.setItem("mj_volver_a", "no es json");
    expect(leerVolverA()).toBeNull();
    window.sessionStorage.setItem("mj_volver_a", JSON.stringify({ ruta: "/admin", t: Date.now() }));
    expect(leerVolverA()).toBeNull();
    window.sessionStorage.setItem("mj_volver_a", JSON.stringify({ ruta: "https://otro-sitio.com", t: Date.now() }));
    expect(leerVolverA()).toBeNull();
    window.sessionStorage.setItem("mj_volver_a", JSON.stringify({ ruta: "/buscar" }));
    expect(leerVolverA()).toBeNull();
  });
});

describe("búsqueda guardada al ingresar (y el mensaje que quería mandar)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });
  const PUB = "11111111-2222-4333-8444-000000000007";

  it("devuelve la búsqueda con el mensaje pendiente una sola vez", () => {
    guardarBusqueda({ texto: "mate", rubro: "Platería", tipos: ["ofrezco"], mensajeA: PUB });
    expect(tomarBusqueda()).toEqual({ texto: "mate", rubro: "Platería", tipos: ["ofrezco"], mensajeA: PUB });
    expect(tomarBusqueda()).toBeNull();
  });

  it("sin mensaje pendiente, no aparece la clave", () => {
    guardarBusqueda({ texto: "mate", rubro: "", tipos: [] });
    expect(tomarBusqueda()).toEqual({ texto: "mate", rubro: "", tipos: [] });
  });

  it("descarta un mensaje pendiente raro (no texto, vacío o demasiado largo) pero conserva la búsqueda", () => {
    for (const mensajeA of [5, "", "x".repeat(65), null, { id: PUB }]) {
      window.sessionStorage.setItem(
        "mj_busqueda_al_ingresar",
        JSON.stringify({ texto: "a", rubro: "", tipos: [], mensajeA, t: Date.now() })
      );
      expect(tomarBusqueda()).toEqual({ texto: "a", rubro: "", tipos: [] });
    }
  });

  it("vence a los 30 minutos, mensaje incluido", () => {
    guardarBusqueda({ texto: "", rubro: "", tipos: [], mensajeA: PUB }, 1_000_000);
    expect(tomarBusqueda(1_000_000 + 30 * 60 * 1000 + 1)).toBeNull();
  });

  it("borrarBusqueda saca lo que hubiera", () => {
    guardarBusqueda({ texto: "", rubro: "", tipos: [], mensajeA: PUB });
    borrarBusqueda();
    expect(tomarBusqueda()).toBeNull();
  });
});
