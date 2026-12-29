import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AvisoNavegadorInterno } from "../../src/components/auth/AvisoNavegadorInterno";

describe("Aviso de Google en el navegador de Instagram", () => {
  afterEach(() => vi.restoreAllMocks());

  it("desde Instagram avisa que Google puede no dejar ingresar y qué hacer", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.24.110"
    );
    render(<AvisoNavegadorInterno />);
    expect(screen.getByText(/Estás en el navegador de Instagram/)).toBeInTheDocument();
    expect(screen.getByText(/usá tu email o abrí la página en Chrome o Safari/)).toBeInTheDocument();
  });

  it("en un navegador común no muestra nada", () => {
    const { container } = render(<AvisoNavegadorInterno />);
    expect(container).toBeEmptyDOMElement();
  });
});
