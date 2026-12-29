import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ToastProvider } from "../../src/context/ToastContext";
import { EditarPublicacionModal } from "../../src/components/publicaciones/EditarPublicacionModal";
import type { MisPublicacionItem } from "../../src/components/publicaciones/MisPublicacionCard";
import { CATEGORIES } from "../../src/constants/categories";

// Pedido de Bruno: la comunidad es de artesanos, nada de rejas ni portones.
// "Rejas y portones" ya no está en la lista de rubros, pero una publicación
// que ya lo tenía no lo pierde al editarla.
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { from: vi.fn() },
  fotoUrl: (p: string) => p,
  isConfigured: true,
}));

const ITEM: MisPublicacionItem = {
  id: "pub-1",
  user_id: "yo",
  titulo: "Trabajo viejo",
  categoria: "Rejas y portones",
  descripcion: null,
  tipo: "ofrezco",
  foto_paths: [],
  created_at: new Date().toISOString(),
  deleted_at: null,
  likes_count: 0,
};

function armar(item: MisPublicacionItem) {
  render(
    <ToastProvider>
      <EditarPublicacionModal item={item} onClose={() => undefined} onUpdated={() => undefined} />
    </ToastProvider>
  );
  return screen.getByLabelText("Rubro *") as HTMLSelectElement;
}

describe("Rubros: sin rejas ni portones", () => {
  it("la lista de rubros ya no tiene 'Rejas y portones'", () => {
    expect(CATEGORIES as readonly string[]).not.toContain("Rejas y portones");
  });

  it("una publicación que ya tenía 'Rejas y portones' lo conserva al editarla", () => {
    const rubro = armar(ITEM);
    expect(rubro.value).toBe("Rejas y portones");
  });

  it("en una publicación con un rubro de la lista no aparece 'Rejas y portones'", () => {
    const rubro = armar({ ...ITEM, categoria: "Joyería y bijouterie" });
    expect(rubro.value).toBe("Joyería y bijouterie");
    expect(within(rubro).queryByRole("option", { name: "Rejas y portones" })).not.toBeInTheDocument();
  });
});
