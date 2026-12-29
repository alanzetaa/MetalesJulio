import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MensajesPage } from "../../src/pages/MensajesPage";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";
import { TERMINOS_VERSION_ACTUAL } from "../../src/constants/terminos";
import type { MensajeDetalleRow } from "../../src/lib/database.types";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({ supabase: { from: vi.fn() } }));

const MENSAJE: MensajeDetalleRow = {
  id: "m1",
  publicacion_id: "pub-1",
  remitente_id: "otra",
  destinatario_id: "yo",
  cuerpo: "hola, ¿lo tenés?",
  created_at: "2026-12-20T12:00:00Z",
  leido_at: "2026-12-20T12:05:00Z",
  publicacion_titulo: "anillo de plata",
  remitente_nombre: "ana",
  remitente_apellido: "gómez",
  destinatario_nombre: "beto",
  destinatario_apellido: "pérez",
  publicacion_autor_id: "yo",
};

function respuesta(data: unknown) {
  const final = { data, error: null };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "or", "is", "insert", "update"]) b[m] = vi.fn(() => b);
  b.then = (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(final).then(ok, mal);
  return b;
}

function armar(versionAceptada: number) {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: "yo" } },
    profile: { id: "yo", terminos_version_aceptada: versionAceptada },
  } as unknown as ReturnType<typeof useAuth>);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/mensajes"]}>
          <Routes>
            <Route path="/mensajes" element={<MensajesPage />} />
            <Route path="/perfil" element={<div>MI PERFIL</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe("Denunciar exige los Términos vigentes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(supabase.from).mockImplementation((() => respuesta([MENSAJE])) as never);
  });

  it("con Términos de una versión anterior muestra el aviso con link a Mi perfil, sin formulario", async () => {
    armar(TERMINOS_VERSION_ACTUAL - 1);
    await userEvent.click(await screen.findByTitle("Denunciar a Ana G."));
    expect(screen.getByRole("heading", { name: "Denunciar" })).toBeInTheDocument();
    expect(
      screen.getByText(/Para denunciar, primero tenés que aceptar los Términos y Condiciones \(actualizados\) en/)
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Denunciar a Ana G\./ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar denuncia" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mi perfil" }));
    expect(screen.getByText("MI PERFIL")).toBeInTheDocument();
    expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).not.toContain("denuncias");
  });

  it("con los Términos vigentes se puede denunciar como siempre", async () => {
    armar(TERMINOS_VERSION_ACTUAL);
    await userEvent.click(await screen.findByTitle("Denunciar a Ana G."));
    expect(screen.queryByText(/Para denunciar, primero tenés que aceptar/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Denunciar a Ana G\./ }));
    expect(screen.getByRole("button", { name: "Enviar denuncia" })).toBeInTheDocument();
  });
});
