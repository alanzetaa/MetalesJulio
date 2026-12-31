import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../../src/constants/categories";

// Rubros nuevos del 31/12/2026 (pedido de Bruno, ver reglas.md, "Rubros
// nuevos"). Si cambian los nombres, también hay que pasar las publicaciones
// que ya existen (ver supabase/rubros-nuevos.sql): si no, quedan con el nombre
// viejo y no aparecen al filtrar por el nuevo.
describe("Rubros", () => {
  it("son exactamente estos, en este orden", () => {
    expect([...CATEGORIES]).toEqual([
      "Arte y escultura en metal",
      "Cursos y clases",
      "Herramientas y filos",
      "Joyería y bijouterie",
      "Mates, bombillas y accesorios",
      "Moto mensajería y envíos",
      "Platería criolla",
      "Soldadura",
      "Torno y mecanizado",
      "Otros oficios",
    ]);
  });

  it("ya no están los que no usaba nadie ni los nombres viejos", () => {
    for (const viejo of [
      "Carpintería metálica",
      "Herrería artística",
      "Herramientas y afilado",
      "Escultura en metal",
      "Restauración de piezas",
      "Rejas y portones",
    ]) {
      expect(CATEGORIES as readonly string[]).not.toContain(viejo);
    }
  });

  it("van en orden alfabético, con 'Otros oficios' al final", () => {
    const sinOtros = CATEGORIES.slice(0, -1);
    expect(CATEGORIES[CATEGORIES.length - 1]).toBe("Otros oficios");
    expect([...sinOtros]).toEqual([...sinOtros].sort((a, b) => a.localeCompare(b, "es")));
  });

  it("no hay repetidos", () => {
    expect(new Set(CATEGORIES).size).toBe(CATEGORIES.length);
  });
});
