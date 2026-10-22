import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FotoPublicacion } from "../../src/components/ui/FotoPublicacion";

vi.mock("../../src/lib/supabaseClient", () => ({
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
}));

describe("FotoPublicacion", () => {
  it("carga la foto en diferido por defecto", () => {
    const { container } = render(<FotoPublicacion path="u/a.jpg" />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("https://cdn.test/u/a.jpg");
    expect(img?.getAttribute("loading")).toBe("lazy");
  });

  it("muestra 'Foto no disponible' si el navegador no la puede mostrar", () => {
    const { container } = render(<FotoPublicacion path="u/vieja.heic" />);
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByText("Foto no disponible")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("vuelve a intentar mostrar la foto cuando cambia el path (lightbox)", () => {
    const { container, rerender } = render(<FotoPublicacion path="u/vieja.heic" lazy={false} />);
    fireEvent.error(container.querySelector("img")!);
    rerender(<FotoPublicacion path="u/nueva.jpg" lazy={false} />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.test/u/nueva.jpg");
  });
});
