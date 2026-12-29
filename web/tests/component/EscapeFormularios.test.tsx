import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "../../src/context/ToastContext";
import { NuevaPublicacionModal } from "../../src/components/publicaciones/NuevaPublicacionModal";

// Escape no cierra los formularios largos: una tecla fácil de tocar sin
// querer no tiene que borrar lo escrito (la "x" y el clic afuera sí cierran).
vi.mock("../../src/context/AuthContext", () => ({
  useAuth: () => ({ session: { user: { id: "yo" } } }),
}));
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
  FOTOS_BUCKET: "publicaciones-fotos",
  fotoUrl: (p: string) => p,
  isConfigured: true,
}));

function Pagina() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        + Nueva publicación
      </button>
      <NuevaPublicacionModal open={open} onClose={() => setOpen(false)} onCreated={() => undefined} />
    </>
  );
}

describe("Escape en Nueva publicación", () => {
  it("con la descripción a medio escribir, Escape no cierra ni borra nada", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Pagina />
      </ToastProvider>
    );
    await user.click(screen.getByRole("button", { name: "+ Nueva publicación" }));
    await user.type(screen.getByLabelText(/Título/), "Anillo de plata");
    await user.type(screen.getByLabelText(/Descripción/), "Hecho a mano, tres semanas de trabajo");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Nueva publicación" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Título/)).toHaveValue("Anillo de plata");
    expect(screen.getByLabelText(/Descripción/)).toHaveValue("Hecho a mano, tres semanas de trabajo");
  });
});
