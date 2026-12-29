import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ColumnasPorDia, type PuntoDia } from "../../src/components/admin/estadisticas/ColumnasPorDia";

const PUNTOS: PuntoDia[] = [
  { dia: "2026-12-21", valor: 4 },
  { dia: "2026-12-22", valor: 9, detalle: ["2 con su cuenta"] },
  { dia: "2026-12-23", valor: 1 },
  { dia: "2026-12-24", valor: 15000 },
  { dia: "2026-12-25", valor: 7 },
];

function armar() {
  render(
    <>
      <button type="button">antes</button>
      <ColumnasPorDia titulo="Visitantes por día" unidad="visitantes" unidadSingular="visitante" puntos={PUNTOS} />
      <button type="button">después</button>
    </>
  );
  return screen.getAllByRole("listitem");
}

function cartelito(): HTMLElement | null {
  return document.querySelector(".est-tooltip");
}

describe("ColumnasPorDia: teclado (una sola parada de Tab, flechas entre días)", () => {
  it("el gráfico es una sola parada de Tab: entra al día más reciente y el Tab siguiente sale del gráfico", async () => {
    const dias = armar();
    expect(dias.filter((d) => d.tabIndex === 0)).toEqual([dias[4]]);
    expect(dias.slice(0, 4).every((d) => d.tabIndex === -1)).toBe(true);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "antes" }));
    await user.tab();
    expect(dias[4]).toHaveFocus();
    await user.tab();
    // El Tab siguiente ya sale del gráfico (no va al día anterior). jsdom no
    // cuenta el <summary> de "Ver los números" como enfocable; un navegador sí.
    expect(dias).not.toContain(document.activeElement);
    expect(screen.getByRole("button", { name: "después" })).toHaveFocus();
  });

  it("flechas izquierda y derecha, Inicio y Fin pasan de un día a otro, con su cartelito y su etiqueta", async () => {
    const dias = armar();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "antes" }));
    await user.tab();

    await user.keyboard("{ArrowLeft}");
    expect(dias[3]).toHaveFocus();
    expect(dias[3]).toHaveAccessibleName("jue 24/12: 15.000 visitantes");
    expect(within(dias[3]).getByText("15.000 visitantes", { selector: "b" })).toBeInTheDocument();
    expect(document.querySelectorAll(".est-tooltip")).toHaveLength(1);

    await user.keyboard("{Home}");
    expect(dias[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(dias[0]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(dias[1]).toHaveFocus();
    expect(dias[1]).toHaveAccessibleName("mar 22/12: 9 visitantes, 2 con su cuenta");
    expect(within(dias[1]).getByText("2 con su cuenta")).toBeInTheDocument();
    await user.keyboard("{End}");
    expect(dias[4]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(dias[4]).toHaveFocus();

    // El último día elegido es el que recibe el Tab la próxima vez.
    await user.keyboard("{Home}");
    expect(dias.filter((d) => d.tabIndex === 0)).toEqual([dias[0]]);
    await user.tab({ shift: true });
    expect(cartelito()).toBeNull();
    await user.tab();
    expect(dias[0]).toHaveFocus();
  });
});

describe("ColumnasPorDia: con el dedo", () => {
  it("el cartelito no desaparece al levantar el dedo; se cierra al tocar afuera", () => {
    const dias = armar();
    fireEvent.pointerEnter(dias[2], { pointerType: "touch" });
    expect(within(dias[2]).getByText("1 visitante", { selector: "b" })).toBeInTheDocument();
    // Al levantar el dedo el navegador avisa "pointerleave".
    fireEvent.pointerLeave(dias[2], { pointerType: "touch" });
    expect(within(dias[2]).getByText("1 visitante", { selector: "b" })).toBeInTheDocument();
    // Tocar otro día muestra el suyo y cierra el anterior.
    fireEvent.pointerDown(dias[1], { pointerType: "touch" });
    fireEvent.pointerEnter(dias[1], { pointerType: "touch" });
    fireEvent.pointerLeave(dias[1], { pointerType: "touch" });
    expect(document.querySelectorAll(".est-tooltip")).toHaveLength(1);
    expect(within(dias[1]).getByText("9 visitantes", { selector: "b" })).toBeInTheDocument();
    // Tocar afuera lo cierra.
    fireEvent.pointerDown(screen.getByRole("button", { name: "después" }), { pointerType: "touch" });
    expect(cartelito()).toBeNull();
  });

  it("con el mouse se sigue cerrando al salir del gráfico", () => {
    const dias = armar();
    fireEvent.pointerEnter(dias[2], { pointerType: "mouse" });
    expect(cartelito()).not.toBeNull();
    fireEvent.pointerLeave(dias[2], { pointerType: "mouse" });
    expect(cartelito()).toBeNull();
  });
});
