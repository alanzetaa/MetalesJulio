import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AvisosCampana } from "../../src/components/layout/AvisosCampana";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";
import { hoyArgentina } from "../../src/utils/avisos";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({ supabase: { rpc: vi.fn() } }));

const HOY = hoyArgentina();
const AYER = hoyArgentina(new Date(Date.now() - 24 * 60 * 60 * 1000));
const HACE_5 = hoyArgentina(new Date(Date.now() - 5 * 24 * 60 * 60 * 1000));

interface Renglon {
  publicacion_id: string;
  titulo: string;
  dia: string;
  cantidad: number;
  nuevos: number;
  ultimo_at: string;
}

/** Lo que devuelve la base, con fechas en el formato de Postgres (microsegundos). */
let renglones: Renglon[] = [];
let errorAlListar = false;

function preparar({ verComo = false } = {}) {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: "ana" } },
    impersonatingLabel: verComo ? "Ana Gómez" : null,
  } as unknown as ReturnType<typeof useAuth>);
  vi.mocked(supabase.rpc).mockImplementation(((nombre: string, args?: { p_hasta?: string | null }) => {
    if (nombre === "mis_avisos_me_gusta") {
      if (errorAlListar) return Promise.resolve({ data: null, error: { message: "function does not exist" } });
      return Promise.resolve({ data: renglones.map((r) => ({ ...r })), error: null });
    }
    if (nombre === "marcar_avisos_me_gusta_vistos") {
      // Como la base: lo que es hasta esa fecha deja de ser nuevo.
      const hasta = args?.p_hasta ?? "9999";
      renglones = renglones.map((r) => (r.ultimo_at <= hasta ? { ...r, nuevos: 0 } : r));
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: null, error: null });
  }) as never);
}

function armar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/buscar"]}>
        <AvisosCampana />
        <Routes>
          <Route path="/buscar" element={<p>Página buscar</p>} />
          <Route path="/publicaciones" element={<p>Página mis publicaciones</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const llamadasMarcar = () => vi.mocked(supabase.rpc).mock.calls.filter(([n]) => n === "marcar_avisos_me_gusta_vistos");

describe("Campanita de avisos de me gusta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    errorAlListar = false;
    renglones = [
      { publicacion_id: "p1", titulo: "anillo de plata", dia: HOY, cantidad: 2, nuevos: 2, ultimo_at: `${HOY}T18:30:00.123456+00:00` },
      { publicacion_id: "p2", titulo: "mate de alpaca.", dia: AYER, cantidad: 3, nuevos: 1, ultimo_at: `${AYER}T12:00:00.5+00:00` },
      { publicacion_id: "p1", titulo: "anillo de plata", dia: HACE_5, cantidad: 4, nuevos: 0, ultimo_at: `${HACE_5}T09:00:00+00:00` },
    ];
  });

  it("muestra cuántos me gusta nuevos hay, también para quien no ve el número", async () => {
    preparar();
    armar();
    const boton = await screen.findByRole("button", { name: "Avisos: 3 me gusta nuevos" });
    expect(boton).toHaveTextContent("3");
    expect(boton).toHaveAttribute("aria-expanded", "false");
  });

  it("al abrir lista cada publicación sin decir quién dio me gusta, y los marca como vistos", async () => {
    preparar();
    const user = userEvent.setup();
    armar();
    await user.click(await screen.findByRole("button", { name: /^Avisos/ }));

    const panel = await screen.findByRole("dialog", { name: "Avisos" });
    const items = within(panel).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Tu publicación Anillo de plata recibió 2 me gusta nuevos");
    expect(items[0]).toHaveTextContent("hoy");
    expect(items[1]).toHaveTextContent("Tu publicación Mate de alpaca recibió 3 me gusta, 1 nuevo");
    expect(items[1]).toHaveTextContent("ayer");
    expect(items[2]).toHaveTextContent("Tu publicación Anillo de plata recibió 4 me gusta");
    expect(items[2]).not.toHaveTextContent("nuevo");

    // "Visto hasta" el último me gusta mostrado, tal cual vino de la base.
    await waitFor(() => expect(llamadasMarcar()).toHaveLength(1));
    expect(llamadasMarcar()[0][1]).toEqual({ p_hasta: `${HOY}T18:30:00.123456+00:00` });

    // El número rojo se va, pero lo nuevo sigue resaltado mientras el panel está abierto.
    await waitFor(() => expect(screen.getByRole("button", { name: "Avisos" })).not.toHaveTextContent(/\d/));
    expect(items[0]).toHaveClass("is-nuevo");
    expect(items[1]).toHaveClass("is-nuevo");
    expect(items[2]).not.toHaveClass("is-nuevo");
  });

  it("al volver a abrir, lo ya visto se muestra sin 'nuevo' y no se marca otra vez", async () => {
    preparar();
    const user = userEvent.setup();
    armar();
    const boton = await screen.findByRole("button", { name: /^Avisos/ });
    await user.click(boton);
    await waitFor(() => expect(llamadasMarcar()).toHaveLength(1));
    await user.click(boton);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole("button", { name: "Avisos" })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Avisos" }));
    const panel = await screen.findByRole("dialog", { name: "Avisos" });
    const items = within(panel).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("recibió 2 me gusta");
    expect(items[0]).not.toHaveTextContent("nuevo");
    expect(items[0]).not.toHaveClass("is-nuevo");
    expect(llamadasMarcar()).toHaveLength(1);
  });

  it("durante un 'Ver como' de HQ Metales, mirar no le borra los avisos a la persona", async () => {
    preparar({ verComo: true });
    const user = userEvent.setup();
    armar();
    await user.click(await screen.findByRole("button", { name: "Avisos: 3 me gusta nuevos" }));
    await screen.findByRole("dialog", { name: "Avisos" });
    await new Promise((r) => setTimeout(r, 20));
    expect(llamadasMarcar()).toHaveLength(0);
  });

  it("sin me gusta en el último mes: lo explica, y no marca nada", async () => {
    renglones = [];
    preparar();
    const user = userEvent.setup();
    armar();
    await user.click(await screen.findByRole("button", { name: "Avisos" }));
    const panel = await screen.findByRole("dialog", { name: "Avisos" });
    expect(panel).toHaveTextContent(
      "Todavía no tenés avisos. Cuando alguien le ponga me gusta a una de tus publicaciones, te vas a enterar acá."
    );
    expect(within(panel).queryByRole("listitem")).not.toBeInTheDocument();
    expect(llamadasMarcar()).toHaveLength(0);
  });

  it("si la base todavía no tiene los avisos, la campanita no aparece", async () => {
    errorAlListar = true;
    preparar();
    armar();
    await waitFor(() => expect(vi.mocked(supabase.rpc)).toHaveBeenCalledWith("mis_avisos_me_gusta"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Avisos/ })).not.toBeInTheDocument());
  });

  it("Escape la cierra y vuelve al botón; tocar afuera también la cierra", async () => {
    preparar();
    const user = userEvent.setup();
    armar();
    const boton = await screen.findByRole("button", { name: /^Avisos/ });
    await user.click(boton);
    await screen.findByRole("dialog", { name: "Avisos" });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Avisos/ })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /^Avisos/ }));
    await screen.findByRole("dialog", { name: "Avisos" });
    await user.click(screen.getByText("Página buscar"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tocar un aviso lleva a Mis publicaciones y cierra el panel", async () => {
    preparar();
    const user = userEvent.setup();
    armar();
    await user.click(await screen.findByRole("button", { name: /^Avisos/ }));
    const panel = await screen.findByRole("dialog", { name: "Avisos" });
    await user.click(within(panel).getAllByRole("link")[0]);
    expect(await screen.findByText("Página mis publicaciones")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
