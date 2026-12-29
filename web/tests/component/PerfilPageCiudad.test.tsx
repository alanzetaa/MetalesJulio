import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PerfilPage } from "../../src/pages/PerfilPage";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({ supabase: { from: vi.fn() } }));

// Una dirección de la que Nominatim no saca ninguna ciudad ni provincia: su
// display_name trae calle y altura, y la ciudad se ve en público.
const DIRECCION_SIN_CIUDAD = {
  display_name: "1234, Calle Falsa, Barrio Oculto, Argentina",
  address: { road: "Calle Falsa", house_number: "1234" },
};
const ROSARIO = { display_name: "Rosario, Santa Fe, Argentina", address: { city: "Rosario", state: "Santa Fe" } };

vi.mock("../../src/hooks/useNominatimSearch", () => ({
  useNominatimSearch: (q: string) => ({
    suggestions: !q ? [] : q.startsWith("Calle") ? [DIRECCION_SIN_CIUDAD] : [DIRECCION_SIN_CIUDAD, ROSARIO],
    loading: false,
    error: false,
  }),
}));

function renderPage() {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: "user-1", email: "ana@test.com", user_metadata: {} } },
    loadingSession: false,
    profile: null,
    loadingProfile: false,
    isSuperAdmin: false,
    refetchProfile: vi.fn(),
  } as unknown as ReturnType<typeof useAuth>);
  return render(
    <MemoryRouter initialEntries={["/perfil"]}>
      <ToastProvider>
        <PerfilPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

function sugerencias(input: HTMLElement): HTMLElement[] {
  const lista = input.closest(".dir-wrap")?.querySelector(".dir-sugg") as HTMLElement | null;
  return lista ? within(lista).queryAllByRole("button") : [];
}

describe("PerfilPage: la ciudad nunca sale de una dirección", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("en la lista de ciudades no aparecen las sugerencias sin ciudad", async () => {
    renderPage();
    const ciudad = screen.getByLabelText("Ciudad *");
    await userEvent.type(ciudad, "Ros");
    const botones = sugerencias(ciudad);
    expect(botones.map((b) => b.textContent)).toEqual(["Rosario, Santa Fe"]);
  });

  it("elegir una dirección sin ciudad no toca la ciudad ya elegida ni la da por validada", async () => {
    renderPage();
    const ciudad = screen.getByLabelText("Ciudad *");
    const direccion = screen.getByLabelText("Dirección exacta");

    // Sin ciudad elegida: queda vacía y sin el tilde de validada.
    await userEvent.type(direccion, "Calle Falsa 12");
    fireEvent.mouseDown(sugerencias(direccion)[0]);
    expect(direccion).toHaveValue("Calle Falsa 1234");
    expect(ciudad).toHaveValue("");
    expect(ciudad.closest(".dir-wrap")).not.toHaveClass("validado");

    // Con una ciudad ya elegida: sigue esa.
    await userEvent.type(ciudad, "Ros");
    fireEvent.mouseDown(sugerencias(ciudad)[0]);
    expect(ciudad).toHaveValue("Rosario, Santa Fe");
    await userEvent.clear(direccion);
    await userEvent.type(direccion, "Calle Falsa 12");
    fireEvent.mouseDown(sugerencias(direccion)[0]);
    expect(ciudad).toHaveValue("Rosario, Santa Fe");
    expect(ciudad.closest(".dir-wrap")).toHaveClass("validado");
  });
});
