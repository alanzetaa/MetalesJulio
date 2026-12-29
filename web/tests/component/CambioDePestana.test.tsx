import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { AuthProvider } from "../../src/context/AuthContext";
import { ToastProvider } from "../../src/context/ToastContext";
import { AppShell } from "../../src/components/layout/AppShell";
import { PerfilPage } from "../../src/pages/PerfilPage";
import { supabase } from "../../src/lib/supabaseClient";

// AuthContext DE VERDAD, con un supabase-js simulado que avisa SIGNED_IN /
// TOKEN_REFRESHED como lo hace al volver a la pestaña. Los otros tests usan
// useAuth simulado y por eso no veían que la página se desmontaba.
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signOut: vi.fn(),
    },
  },
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
  isConfigured: true,
}));
vi.mock("../../src/hooks/useNominatimSearch", () => ({
  useNominatimSearch: () => ({ suggestions: [], loading: false, error: false }),
}));

/** Imita el "query builder" de supabase-js: cada método devuelve el mismo objeto y se puede esperar con await. */
function respuesta(resultado: { data?: unknown; count?: number }) {
  const final = { data: null, error: null, ...resultado };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "is", "update", "insert", "upsert", "delete", "in"]) b[m] = vi.fn(() => b);
  b.maybeSingle = vi.fn(() => Promise.resolve(final));
  b.then = (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(final).then(ok, mal);
  return b;
}

function sesion(userId = "user-1"): Session {
  // Un objeto nuevo cada vez, como supabase-js al renovar el token.
  return {
    access_token: `token-${Math.random()}`,
    refresh_token: "r",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email: "ana@test.com",
      aud: "authenticated",
      app_metadata: { provider: "google" },
      user_metadata: { full_name: "Ana Gómez" },
      created_at: "2026-12-01T00:00:00Z",
    },
  } as Session;
}

let avisar: (evento: AuthChangeEvent, s: Session | null) => void = () => undefined;
/** Cuántas veces AuthContext leyó el perfil (el "latido" también usa profiles, pero con update). */
let lecturasDePerfil = 0;

function preparar() {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: sesion() }, error: null } as never);
  vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((cb: typeof avisar) => {
    avisar = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }) as never);
  // Sin perfil todavía: la persona está en "Completá tu perfil".
  lecturasDePerfil = 0;
  vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
    const b = respuesta({ data: null, count: 0 });
    if (tabla === "profiles") {
      // Tarda un poco, como la red: así se ve qué se muestra mientras carga.
      b.maybeSingle = vi.fn(() => {
        lecturasDePerfil += 1;
        return new Promise((r) => setTimeout(() => r({ data: null, error: null }), 10));
      });
    }
    return b;
  }) as never);
  vi.mocked(supabase.rpc).mockResolvedValue({ data: false, error: null } as never);
}

function armar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/perfil"]}>
          <AuthProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/perfil" element={<PerfilPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

async function volverALaPestana(evento: AuthChangeEvent, userId = "user-1") {
  // Primero lo que React dibuja apenas llega el aviso, después lo que queda
  // cuando termina de cargar (en dos pasos: dentro de un solo act React
  // dibujaría solo el final y no se vería la página desmontada).
  await act(async () => {
    avisar(evento, sesion(userId));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
}

describe("Cambiar de pestaña no borra lo que se está escribiendo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    preparar();
  });

  it("SIGNED_IN y TOKEN_REFRESHED de la misma cuenta no desmontan 'Completá tu perfil'", async () => {
    armar();
    expect(await screen.findByRole("heading", { name: "Completá tu perfil" })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("DNI *"), "30123456");
    await user.type(screen.getByLabelText(/Contanos sobre vos/), "Orfebre hace 20 años");
    const dni = screen.getByLabelText("DNI *");

    await volverALaPestana("SIGNED_IN");
    await volverALaPestana("SIGNED_IN");
    await volverALaPestana("TOKEN_REFRESHED");

    // El mismo campo (no se desmontó y se volvió a armar) y con lo escrito.
    expect(screen.getByLabelText("DNI *")).toBe(dni);
    expect(screen.getByLabelText("DNI *")).toHaveValue("30123456");
    expect(screen.getByLabelText(/Contanos sobre vos/)).toHaveValue("Orfebre hace 20 años");
  });

  it("el nombre que trajo Google se precarga una sola vez y no pisa lo que la persona corrigió", async () => {
    armar();
    const nombre = await screen.findByLabelText("Nombre *");
    expect(nombre).toHaveValue("Ana");
    expect(screen.getByLabelText("Apellido *")).toHaveValue("Gómez");
    const user = userEvent.setup();
    await user.clear(nombre);
    await user.type(nombre, "Anita");
    await user.clear(screen.getByLabelText("Apellido *"));

    await volverALaPestana("SIGNED_IN");
    await volverALaPestana("TOKEN_REFRESHED");

    expect(screen.getByLabelText("Nombre *")).toHaveValue("Anita");
    expect(screen.getByLabelText("Apellido *")).toHaveValue("");
  });

  it("con la misma cuenta no vuelve a pedir el perfil; con otra cuenta sí", async () => {
    armar();
    await screen.findByRole("heading", { name: "Completá tu perfil" });
    const antes = lecturasDePerfil;
    expect(antes).toBeGreaterThan(0);
    await volverALaPestana("SIGNED_IN");
    await volverALaPestana("TOKEN_REFRESHED");
    expect(lecturasDePerfil).toBe(antes);

    await volverALaPestana("SIGNED_IN", "user-2");
    expect(lecturasDePerfil).toBe(antes + 1);
  });

  it("si leer el perfil falló (sin conexión), volver a la pestaña lo reintenta", async () => {
    // Las lecturas del perfil fallan hasta que vuelve la conexión.
    let conConexion = false;
    vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
      const b = respuesta({ data: null, count: 0 });
      if (tabla === "profiles") {
        b.maybeSingle = vi.fn(() => {
          lecturasDePerfil += 1;
          const r = conConexion
            ? { data: { id: "user-1", nombre: "Ana", apellido: "Gómez", dni: "30123456" }, error: null }
            : { data: null, error: { message: "Failed to fetch" } };
          return new Promise((ok) => setTimeout(() => ok(r), 10));
        });
      }
      return b;
    }) as never);
    armar();
    await screen.findByRole("heading", { name: "Completá tu perfil" });
    const antes = lecturasDePerfil;

    conConexion = true;
    await volverALaPestana("SIGNED_IN");
    expect(lecturasDePerfil).toBe(antes + 1);
    expect(await screen.findByRole("heading", { name: "Mi perfil" })).toBeInTheDocument();

    // Ya cargado bien: el próximo aviso de la misma cuenta no vuelve a leer.
    await volverALaPestana("TOKEN_REFRESHED");
    expect(lecturasDePerfil).toBe(antes + 1);
  });
});
