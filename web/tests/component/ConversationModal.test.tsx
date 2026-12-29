import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConversationModal } from "../../src/components/mensajes/ConversationModal";
import type { ConversationTarget } from "../../src/hooks/useConversationThread";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";

// "A otra persona solo se llega por una publicación" (ver reglas.md): en la
// ventana de un mensaje, el nombre de la otra persona solo lleva a su perfil
// si ese perfil existe para el resto (tiene alguna publicación a la vista).

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
  isConfigured: true,
}));

const OTRA = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

function respuesta(resultado: { data?: unknown; error?: unknown }) {
  const final = { data: null, error: null, ...resultado };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "or", "order", "is", "update", "insert", "in"]) b[m] = vi.fn(() => b);
  b.maybeSingle = vi.fn(() => Promise.resolve(final));
  b.then = (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(final).then(ok, mal);
  return b;
}

function prepararSupabase(opciones: { perfilVisible: boolean; errorAlEnviar?: string }) {
  vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
    if (tabla === "perfil_publico") return respuesta({ data: opciones.perfilVisible ? { id: OTRA } : null });
    if (tabla === "mensajes" && opciones.errorAlEnviar) return respuesta({ error: { message: opciones.errorAlEnviar } });
    return respuesta({ data: [] });
  }) as never);
}

function armar(target: ConversationTarget) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/mensajes"]}>
          <Routes>
            <Route path="/mensajes" element={<ConversationModal target={target} onClose={() => undefined} />} />
            <Route path="/publicaciones" element={<div>MIS PUBLICACIONES</div>} />
            <Route path="/perfil/:id" element={<div>PERFIL DE OTRA</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

const SOBRE_MI_PUBLICACION: ConversationTarget = {
  publicacionId: "pub-mia",
  otraId: OTRA,
  publicacionTitulo: "Mate de alpaca",
  otraNombre: "Carla M.",
  publicacionEsMia: true,
};

describe("Ventana de mensaje: a otra persona solo se llega por una publicación", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      session: { user: { id: "yo" } },
      profile: { id: "yo", terminos_version_aceptada: 2 },
    } as unknown as ReturnType<typeof useAuth>);
  });

  it("si quien escribió no tiene publicaciones, su nombre va sin enlace", async () => {
    prepararSupabase({ perfilVisible: false });
    armar(SOBRE_MI_PUBLICACION);
    await waitFor(() => expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).toContain("perfil_publico"));
    expect(screen.getByText("Carla M.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Carla M." })).not.toBeInTheDocument();
  });

  it("si tiene publicaciones, su nombre lleva a su perfil", async () => {
    prepararSupabase({ perfilVisible: true });
    armar({ ...SOBRE_MI_PUBLICACION, publicacionEsMia: false });
    await userEvent.click(await screen.findByRole("button", { name: "Carla M." }));
    expect(await screen.findByText("PERFIL DE OTRA")).toBeInTheDocument();
  });

  it("'Sobre:' de una publicación propia lleva a Mis publicaciones", async () => {
    prepararSupabase({ perfilVisible: false });
    armar(SOBRE_MI_PUBLICACION);
    await userEvent.click(screen.getByRole("button", { name: "Mate de alpaca" }));
    expect(await screen.findByText("MIS PUBLICACIONES")).toBeInTheDocument();
  });

  it("'Sobre:' de una publicación de la otra persona lleva a su perfil", async () => {
    prepararSupabase({ perfilVisible: true });
    armar({ ...SOBRE_MI_PUBLICACION, publicacionEsMia: false });
    await userEvent.click(screen.getByRole("button", { name: "Mate de alpaca" }));
    expect(await screen.findByText("PERFIL DE OTRA")).toBeInTheDocument();
  });

  it("si la base no deja escribir (la publicación ya no está), se explica sin el error técnico", async () => {
    prepararSupabase({ perfilVisible: true, errorAlEnviar: 'new row violates row-level security policy for table "mensajes"' });
    armar({ ...SOBRE_MI_PUBLICACION, publicacionEsMia: false });
    await userEvent.type(screen.getByRole("textbox"), "hola, ¿sigue disponible?");
    await userEvent.click(screen.getByRole("button", { name: /Enviar/ }));
    expect(await screen.findByText("No se pudo enviar el mensaje: la publicación ya no está disponible.")).toBeInTheDocument();
    expect(screen.queryByText(/row-level security/)).not.toBeInTheDocument();
  });
});
