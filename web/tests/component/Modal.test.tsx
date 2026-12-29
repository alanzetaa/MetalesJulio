import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "../../src/components/ui/Modal";

describe("Modal", () => {
  it("no renderiza nada cuando open es false", () => {
    render(
      <Modal open={false} title="Título">
        contenido
      </Modal>
    );
    expect(screen.queryByText("contenido")).not.toBeInTheDocument();
  });

  it("renderiza el título y el contenido cuando open es true", () => {
    render(
      <Modal open title="Título">
        contenido
      </Modal>
    );
    expect(screen.getByText("Título")).toBeInTheDocument();
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });

  it("llama a onClose al clickear la 'x'", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Título" onClose={onClose}>
        contenido
      </Modal>
    );
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("llama a onClose al clickear el overlay, pero no al clickear adentro del modal", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Título" onClose={onClose}>
        contenido
      </Modal>
    );
    fireEvent.mouseDown(screen.getByText("contenido"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByText("contenido").closest(".modal-overlay")!);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("cuando blocking es true no muestra la 'x' ni cierra clickeando afuera", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Título" onClose={onClose} blocking>
        contenido
      </Modal>
    );
    expect(screen.queryByRole("button", { name: "Cerrar" })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByText("contenido").closest(".modal-overlay")!);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Modal: accesibilidad", () => {
  it("es un diálogo modal con nombre (el título)", () => {
    render(
      <Modal open title="Ingresar" onClose={vi.fn()}>
        contenido
      </Modal>
    );
    const dialogo = screen.getByRole("dialog", { name: "Ingresar" });
    expect(dialogo).toHaveAttribute("aria-modal", "true");
    expect(dialogo).toHaveAttribute("aria-labelledby", screen.getByRole("heading", { name: "Ingresar" }).id);
  });

  it("Escape lo cierra si se puede cerrar", async () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Título" onClose={onClose}>
        contenido
      </Modal>
    );
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("Escape no hace nada en un modal que no se puede cerrar (el de nueva contraseña: blocking y sin onClose)", async () => {
    const onClose = vi.fn();
    render(
      <>
        <Modal open title="Nueva contraseña" blocking>
          contenido
        </Modal>
        <Modal open={false} title="Otro" onClose={onClose}>
          otro
        </Modal>
      </>
    );
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Nueva contraseña" })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    const onCloseBloqueado = vi.fn();
    render(
      <Modal open title="Bloqueado" onClose={onCloseBloqueado} blocking>
        contenido
      </Modal>
    );
    await userEvent.keyboard("{Escape}");
    expect(onCloseBloqueado).not.toHaveBeenCalled();
  });

  it("con un modal arriba de otro, Escape cierra solo el de arriba", async () => {
    const cerrarAbajo = vi.fn();
    const cerrarArriba = vi.fn();
    render(
      <>
        <Modal open title="Crear mi cuenta" onClose={cerrarAbajo}>
          registro
        </Modal>
        <Modal open title="Términos y Condiciones" onClose={cerrarArriba}>
          términos
        </Modal>
      </>
    );
    await userEvent.keyboard("{Escape}");
    expect(cerrarArriba).toHaveBeenCalledOnce();
    expect(cerrarAbajo).not.toHaveBeenCalled();
  });

  it("al abrir, el foco pasa al diálogo; al cerrar, vuelve al botón que lo abrió", async () => {
    function Prueba() {
      const [abierto, setAbierto] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setAbierto(true)}>
            Abrir
          </button>
          <Modal open={abierto} title="Ingresar" onClose={() => setAbierto(false)}>
            <input aria-label="Email" />
          </Modal>
        </>
      );
    }
    render(<Prueba />);
    const user = userEvent.setup();
    const abrir = screen.getByRole("button", { name: "Abrir" });
    await user.click(abrir);
    expect(screen.getByRole("dialog", { name: "Ingresar" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(abrir).toHaveFocus();

    // También al cerrar con la "x".
    await user.click(abrir);
    await user.click(screen.getByLabelText("Email"));
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(abrir).toHaveFocus();
  });
});
