import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "../../src/context/ToastContext";
import { VisitanteShell } from "../../src/components/layout/VisitanteShell";
import { useVisitante } from "../../src/context/VisitanteContext";

// Al cerrar "Ingresar" abierto desde el cartel "Sumate", el foco vuelve al
// botón que abrió el cartel (el de "Ya tengo cuenta" ya no existe).
vi.mock("../../src/lib/visitas", () => ({ registrarEvento: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { auth: { signInWithPassword: vi.fn(), signUp: vi.fn(), signInWithOAuth: vi.fn() } },
  fotoUrl: (p: string) => p,
  isConfigured: true,
}));

function Tarjeta() {
  const { pedirCuenta } = useVisitante();
  return (
    <button type="button" onClick={() => pedirCuenta("me_gusta")}>
      Me gusta
    </button>
  );
}

describe("Foco tras Sumate → Ingresar → cerrar", () => {
  it("vuelve al botón que abrió Sumate", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={["/buscar"]}>
          <Routes>
            <Route element={<VisitanteShell />}>
              <Route path="/buscar" element={<Tarjeta />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );
    const meGusta = screen.getByRole("button", { name: "Me gusta" });
    await user.click(meGusta);
    await user.click(screen.getByRole("button", { name: "Ya tengo cuenta" }));
    expect(screen.getByRole("dialog", { name: "Ingresar" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement === document.body ? "body" : document.activeElement?.textContent).toBe("Me gusta");
  });
});
