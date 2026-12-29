import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { RootRoute } from "../../src/App";
import { useAuth } from "../../src/context/AuthContext";
import { guardarVolverA, leerVolverA } from "../../src/utils/volverA";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn(), AuthProvider: ({ children }: { children: unknown }) => children }));
vi.mock("../../src/pages/PublicLandingPage", () => ({ PublicLandingPage: () => <div>PORTADA</div> }));
vi.mock("../../src/lib/supabaseClient", () => ({ supabase: {}, isConfigured: true }));

const PERFIL = "/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

function auth(estado: { session: boolean; profile: boolean; loadingProfile?: boolean }) {
  vi.mocked(useAuth).mockReturnValue({
    session: estado.session ? { user: { id: "yo" } } : null,
    loadingSession: false,
    profile: estado.profile ? { id: "yo" } : null,
    loadingProfile: estado.loadingProfile ?? false,
  } as unknown as ReturnType<typeof useAuth>);
}

function armar() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/buscar" element={<div>BUSCAR</div>} />
        <Route path="/perfil" element={<div>MI PERFIL</div>} />
        <Route path="/perfil/:userId" element={<div>PERFIL DEL ARTESANO</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("RootRoute (la portada al volver de Google)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("sin sesión muestra la portada", () => {
    auth({ session: false, profile: false });
    armar();
    expect(screen.getByText("PORTADA")).toBeInTheDocument();
  });

  it("con perfil y sin página guardada va al buscador", async () => {
    auth({ session: true, profile: true });
    armar();
    expect(await screen.findByText("BUSCAR")).toBeInTheDocument();
  });

  it("con perfil y una página guardada del modo visitante vuelve ahí, una sola vez", async () => {
    guardarVolverA(PERFIL);
    auth({ session: true, profile: true });
    armar();
    expect(await screen.findByText("PERFIL DEL ARTESANO")).toBeInTheDocument();
    expect(leerVolverA()).toBeNull();
  });

  it("sin perfil va a completarlo y conserva la página para después", async () => {
    guardarVolverA(PERFIL);
    auth({ session: true, profile: false });
    armar();
    expect(await screen.findByText("MI PERFIL")).toBeInTheDocument();
    expect(leerVolverA()).toBe(PERFIL);
  });

  it("mientras carga el perfil no decide nada ni borra la página guardada", () => {
    guardarVolverA(PERFIL);
    auth({ session: true, profile: false, loadingProfile: true });
    const { container } = armar();
    expect(container).toBeEmptyDOMElement();
    expect(leerVolverA()).toBe(PERFIL);
  });
});
