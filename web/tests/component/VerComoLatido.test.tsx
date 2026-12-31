import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { AuthProvider, useAuth } from "../../src/context/AuthContext";
import { useHeartbeat } from "../../src/hooks/useHeartbeat";
import { supabase } from "../../src/lib/supabaseClient";

// "Ver como" de HQ Metales y el latido de "última conexión" (useHeartbeat):
// mientras alguien del equipo mira la cuenta de un miembro, no se anota nada a
// nombre del miembro (si no, figuraba conectado en Estadísticas > "Miembros
// que se conectaron" y en "En línea ahora"). AuthContext de verdad, con un
// supabase-js simulado que avisa la sesión nueva ANTES de que verifyOtp
// termine, como el de verdad.
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    functions: { invoke: vi.fn() },
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      verifyOtp: vi.fn(),
      setSession: vi.fn(),
      signOut: vi.fn(),
    },
  },
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
  isConfigured: true,
}));

const ADMIN = "admin-1";
const MIEMBRO = "miembro-1";

function sesion(userId: string): Session {
  return {
    access_token: `token-${userId}-${Math.random()}`,
    refresh_token: `r-${userId}`,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: userId, email: `${userId}@test.com`, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" },
  } as Session;
}

let avisar: (evento: AuthChangeEvent, s: Session | null) => void = () => undefined;
/** De quién se anotó la última conexión, en orden. */
let latidos: string[] = [];
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function preparar() {
  latidos = [];
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: sesion(ADMIN) }, error: null } as never);
  vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((cb: typeof avisar) => {
    avisar = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }) as never);
  vi.mocked(supabase.rpc).mockResolvedValue({ data: true, error: null } as never);
  vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: { email: "m@test.com", hashedToken: "h" }, error: null } as never);
  vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order", "is", "insert", "upsert", "delete", "in"]) b[m] = vi.fn(() => b);
    b.maybeSingle = vi.fn(() => Promise.resolve({ data: { id: "x" }, error: null }));
    b.update = vi.fn((valores: Record<string, unknown>) => {
      if (tabla === "profiles" && "ultima_actividad" in valores) {
        return {
          eq: (_col: string, id: string) => {
            latidos.push(id);
            return Promise.resolve({ error: null });
          },
        };
      }
      return b;
    });
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok);
    return b;
  }) as never);
}

/** Como supabase-js: avisa la sesión nueva, y recién un rato después termina verifyOtp. */
function verifyOtpQueTarda(error: { message: string } | null = null) {
  vi.mocked(supabase.auth.verifyOtp).mockImplementation((async () => {
    if (!error) avisar("SIGNED_IN", sesion(MIEMBRO));
    // En este rato React ya dibujó la sesión del miembro, sin el cartel todavía.
    await esperar(40);
    return { data: {}, error };
  }) as never);
}

function setSessionQue(vuelve: boolean) {
  vi.mocked(supabase.auth.setSession).mockImplementation((async () => {
    if (vuelve) avisar("SIGNED_IN", sesion(ADMIN));
    await esperar(20);
    return { data: {}, error: vuelve ? null : { message: "token vencido" } };
  }) as never);
}

function Prueba() {
  useHeartbeat();
  const { session, impersonatingLabel, verComo, salirDeVerComo } = useAuth();
  const [resultado, setResultado] = useState("");
  return (
    <div>
      <span data-testid="quien">{session?.user.id ?? "nadie"}</span>
      <span data-testid="cartel">{impersonatingLabel ?? "-"}</span>
      <span data-testid="resultado">{resultado}</span>
      <button type="button" onClick={async () => setResultado(String(await verComo(MIEMBRO, "Ana Gómez")))}>
        ver como
      </button>
      <button type="button" onClick={() => void salirDeVerComo()}>
        volver
      </button>
    </div>
  );
}

async function montar() {
  render(
    <AuthProvider>
      <Prueba />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByTestId("quien")).toHaveTextContent(ADMIN));
  await waitFor(() => expect(latidos).toEqual([ADMIN]));
}

describe("\"Ver como\" no anota la última conexión del miembro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    preparar();
  });

  it("ni en el instante en que llega la sesión del miembro, ni mientras dura; al volver, late de nuevo la propia", async () => {
    verifyOtpQueTarda();
    setSessionQue(true);
    await montar();

    await userEvent.click(screen.getByRole("button", { name: "ver como" }));
    // La sesión del miembro llegó antes que el cartel: hubo un momento en que
    // se veía su cuenta sin "Estás viendo como".
    await waitFor(() => expect(screen.getByTestId("quien")).toHaveTextContent(MIEMBRO));
    await waitFor(() => expect(screen.getByTestId("cartel")).toHaveTextContent("Ana Gómez"));
    await esperar(80);
    expect(latidos).not.toContain(MIEMBRO);

    await userEvent.click(screen.getByRole("button", { name: "volver" }));
    await waitFor(() => expect(screen.getByTestId("cartel")).toHaveTextContent("-"));
    await waitFor(() => expect(latidos).toEqual([ADMIN, ADMIN]));
    expect(screen.getByTestId("quien")).toHaveTextContent(ADMIN);
  });

  it("si el \"Ver como\" falla, sigue la sesión propia y su latido no se apaga", async () => {
    verifyOtpQueTarda({ message: "link vencido" });
    await montar();
    await userEvent.click(screen.getByRole("button", { name: "ver como" }));
    await waitFor(() => expect(screen.getByTestId("resultado")).toHaveTextContent("link vencido"));
    expect(screen.getByTestId("quien")).toHaveTextContent(ADMIN);
    expect(screen.getByTestId("cartel")).toHaveTextContent("-");
    // El latido propio sigue: al cambiar de sesión... no cambió, así que se
    // prueba con un aviso de la misma cuenta (como al volver a la pestaña).
    avisar("TOKEN_REFRESHED", sesion(ADMIN));
    await esperar(30);
    expect(latidos).not.toContain(MIEMBRO);
  });

  it("si no se pudo volver a la cuenta propia (sigue la del miembro), tampoco se anota nada a su nombre", async () => {
    verifyOtpQueTarda();
    setSessionQue(false);
    await montar();
    await userEvent.click(screen.getByRole("button", { name: "ver como" }));
    await waitFor(() => expect(screen.getByTestId("cartel")).toHaveTextContent("Ana Gómez"));
    await userEvent.click(screen.getByRole("button", { name: "volver" }));
    await waitFor(() => expect(screen.getByTestId("cartel")).toHaveTextContent("-"));
    await esperar(80);
    expect(screen.getByTestId("quien")).toHaveTextContent(MIEMBRO);
    expect(latidos).not.toContain(MIEMBRO);
  });

  it("al cerrar la sesión durante un \"Ver como\" y volver a entrar con otra cuenta, esa cuenta sí late", async () => {
    verifyOtpQueTarda();
    await montar();
    await userEvent.click(screen.getByRole("button", { name: "ver como" }));
    await waitFor(() => expect(screen.getByTestId("cartel")).toHaveTextContent("Ana Gómez"));
    avisar("SIGNED_OUT", null);
    await waitFor(() => expect(screen.getByTestId("quien")).toHaveTextContent("nadie"));
    avisar("SIGNED_IN", sesion("otra-cuenta"));
    await waitFor(() => expect(latidos).toContain("otra-cuenta"));
    expect(latidos).not.toContain(MIEMBRO);
  });
});
