import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { rpc },
}));

import { BajaPage } from "../../src/pages/BajaPage";

const CODIGO = "3f2b8c1e-9d4a-4f6b-8e2c-1a2b3c4d5e6f";

function abrir(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/baja" element={<BajaPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("BajaPage", () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it("registra la baja con el código del link y lo confirma", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    abrir(`/baja?t=${CODIGO}`);
    expect(await screen.findByText("Listo, te dimos de baja")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("registrar_baja_invitacion", { t: CODIGO });
  });

  it("confirma igual si el código no existe, sin revelar nada", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    abrir(`/baja?t=${CODIGO}`);
    expect(await screen.findByText("Listo, te dimos de baja")).toBeInTheDocument();
  });

  it("avisa si no se pudo registrar", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "falló" } });
    abrir(`/baja?t=${CODIGO}`);
    expect(await screen.findByText("No pudimos registrar la baja")).toBeInTheDocument();
  });

  it("no llama a la base si el link está cortado o no trae código", () => {
    abrir("/baja?t=3f2b8c1e-9d4a");
    expect(screen.getByText("El link de baja no es válido")).toBeInTheDocument();
    abrir("/baja");
    expect(screen.getAllByText("El link de baja no es válido")).toHaveLength(2);
    expect(rpc).not.toHaveBeenCalled();
  });
});
