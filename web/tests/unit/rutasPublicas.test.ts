import { describe, expect, it } from "vitest";
import { esRutaPublica } from "../../src/utils/rutasPublicas";

describe("esRutaPublica", () => {
  it("el buscador y los perfiles públicos se ven sin cuenta", () => {
    expect(esRutaPublica("/buscar")).toBe(true);
    expect(esRutaPublica("/buscar/")).toBe(true);
    expect(esRutaPublica("/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b")).toBe(true);
  });

  it("todo lo demás de la app sigue pidiendo cuenta", () => {
    for (const ruta of [
      "/perfil",
      "/perfil/",
      "/guardados",
      "/publicaciones",
      "/mensajes",
      "/admin",
      "/admin/estadisticas",
      "/admin/seguridad",
      "/perfil/x/editar",
      "/buscarlo",
    ]) {
      expect(esRutaPublica(ruta), ruta).toBe(false);
    }
  });
});
