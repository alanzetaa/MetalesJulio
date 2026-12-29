import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { useAuth } from "../../src/context/AuthContext";
import { registrarEvento } from "../../src/lib/visitas";
import { cuentaComoVista, RegistroDeVisitas } from "../../src/hooks/useRegistrarVisitas";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/visitas", () => ({ registrarEvento: vi.fn() }));

function auth(estado: { loadingSession?: boolean; userId?: string | null }) {
  vi.mocked(useAuth).mockReturnValue({
    session: estado.userId ? { user: { id: estado.userId } } : null,
    loadingSession: estado.loadingSession ?? false,
  } as unknown as ReturnType<typeof useAuth>);
}

let irA: (ruta: string) => void = () => undefined;
function Navegador() {
  const navigate = useNavigate();
  irA = (ruta) => navigate(ruta);
  return null;
}

function armar(ruta: string) {
  const arbol = () => (
    <MemoryRouter initialEntries={[ruta]}>
      <Navegador />
      <RegistroDeVisitas />
    </MemoryRouter>
  );
  const r = render(arbol());
  return { rerender: () => r.rerender(arbol()) };
}

function vistas(): string[] {
  return vi
    .mocked(registrarEvento)
    .mock.calls.filter((c) => c[0] === "vista")
    .map((c) => (c[1] as { pathname: string }).pathname);
}

function ingresos(): number {
  return vi.mocked(registrarEvento).mock.calls.filter((c) => c[0] === "ingreso").length;
}

describe("cuentaComoVista", () => {
  it("sin sesión solo cuentan la portada y las páginas públicas", () => {
    expect(cuentaComoVista("/", false)).toBe(true);
    expect(cuentaComoVista("/buscar", false)).toBe(true);
    expect(cuentaComoVista("/perfil/abc", false)).toBe(true);
    // Estas mandan a la portada sin sesión: nadie las vio.
    for (const r of ["/mensajes", "/perfil", "/guardados", "/publicaciones", "/admin", "/admin/estadisticas"]) {
      expect(cuentaComoVista(r, false)).toBe(false);
    }
  });

  it("con sesión cuenta todo menos la portada (que manda directo a /buscar o /perfil)", () => {
    expect(cuentaComoVista("/", true)).toBe(false);
    for (const r of ["/buscar", "/perfil/abc", "/mensajes", "/perfil", "/admin"]) {
      expect(cuentaComoVista(r, true)).toBe(true);
    }
  });
});

describe("useRegistrarVisitas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("no anota nada mientras todavía no se sabe si hay sesión, y después anota una sola vez", () => {
    auth({ loadingSession: true });
    const { rerender } = armar("/buscar");
    expect(registrarEvento).not.toHaveBeenCalled();
    auth({ loadingSession: false });
    rerender();
    rerender();
    expect(vistas()).toEqual(["/buscar"]);
  });

  it("un F5 en una página privada (sin sesión) no cuenta como vista", () => {
    auth({});
    armar("/mensajes");
    expect(vistas()).toEqual([]);
  });

  it("con sesión no cuenta la portada", () => {
    auth({ userId: "yo" });
    armar("/");
    expect(vistas()).toEqual([]);
  });

  it("cada cambio de página es una vista nueva; iniciar sesión en la misma página no la repite", () => {
    auth({});
    const { rerender } = armar("/buscar");
    act(() => irA("/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"));
    expect(vistas()).toEqual(["/buscar", "/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"]);
    auth({ userId: "yo" });
    rerender();
    expect(vistas()).toHaveLength(2);
    expect(ingresos()).toBe(1);
    act(() => irA("/buscar"));
    expect(vistas()).toEqual(["/buscar", "/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b", "/buscar"]);
  });

  it("el ingreso se anota solo al pasar de sin sesión a con sesión (no al cambiar de cuenta con 'Ver como')", () => {
    auth({});
    const { rerender } = armar("/buscar");
    expect(ingresos()).toBe(0);
    auth({ userId: "admin" });
    rerender();
    expect(ingresos()).toBe(1);
    auth({ userId: "otra-persona" });
    rerender();
    expect(ingresos()).toBe(1);
  });
});
