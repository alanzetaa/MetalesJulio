import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ConsultaAdminModal } from "../../src/components/consultas/ConsultaAdminModal";
import { AdminMensajesTable } from "../../src/components/admin/AdminMensajesTable";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";
import type { AdminConsultaRow, ConsultaAdminRow } from "../../src/lib/database.types";
import { juntarMensajesYConsultas } from "../../src/utils/consultas";

// "Contactá a un administrador" (ver reglas.md): la charla de un miembro con
// HQ Metales, con hasta 2 fotos de cada lado, en la carpeta privada de esa
// persona.

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } },
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
  CONSULTAS_BUCKET: "consultas-fotos",
  isConfigured: true,
}));
// En el navegador de prueba no hay canvas: la foto "comprimida" es la misma.
vi.mock("../../src/utils/imageCompression", () => ({
  comprimirImagen: (f: File) => Promise.resolve(f),
  esHeic: () => false,
  FotoNoSoportadaError: class extends Error {},
}));

const YO = "11111111-1111-4111-8111-111111111111";

function respuesta(resultado: { data?: unknown; error?: unknown }) {
  const final = { data: null, error: null, ...resultado };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "or", "order", "is", "update", "insert", "in"]) b[m] = vi.fn(() => b);
  b.then = (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(final).then(ok, mal);
  return b;
}

interface Preparacion {
  filas?: ConsultaAdminRow[];
  errorAlInsertar?: string;
  errorAlSubir?: boolean;
  errorAlResponder?: string;
}

function preparar(op: Preparacion = {}) {
  const consultas = { lectura: respuesta({ data: op.filas ?? [] }), escrituras: [] as Record<string, unknown>[] };
  vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
    if (tabla !== "consultas_admin") return respuesta({ data: [] });
    // Cada llamada nueva: la primera es la lectura de la charla; las otras
    // son insert/update.
    const b = respuesta(op.errorAlInsertar ? { error: { message: op.errorAlInsertar } } : { data: op.filas ?? [] });
    consultas.escrituras.push(b);
    return b;
  }) as never);
  const storage = {
    upload: vi.fn((path: string) => Promise.resolve(op.errorAlSubir ? { data: null, error: { message: "x" } } : { data: { path }, error: null })),
    remove: vi.fn(() => Promise.resolve({ data: [], error: null })),
    createSignedUrls: vi.fn((paths: string[]) =>
      Promise.resolve({ data: paths.map((p) => ({ path: p, signedUrl: `https://firmado.test/${p}`, error: null })), error: null })
    ),
  };
  vi.mocked(supabase.storage.from).mockReturnValue(storage as never);
  vi.mocked(supabase.rpc).mockResolvedValue(
    (op.errorAlResponder ? { data: null, error: { message: op.errorAlResponder } } : { data: null, error: null }) as never
  );
  return { storage, consultas };
}

function llamadasA(nombre: "insert" | "update") {
  return vi
    .mocked(supabase.from)
    .mock.results.map((r) => r.value as Record<string, ReturnType<typeof vi.fn>>)
    .flatMap((b) => b[nombre].mock.calls);
}

function envolver(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{children}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

function foto(nombre: string) {
  return new File(["x"], nombre, { type: "image/jpeg" });
}

function conPerfil(tienePerfil = true) {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: YO } },
    profile: tienePerfil ? { id: YO } : null,
  } as unknown as ReturnType<typeof useAuth>);
}

beforeEach(() => {
  vi.clearAllMocks();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:vista-${++n}`);
  URL.revokeObjectURL = vi.fn();
  conPerfil();
});

describe("Contactá a un administrador: la ventana del miembro", () => {
  it("sin mensajes todavía, explica para qué es y que se pueden sumar 2 fotos", async () => {
    preparar();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    expect(await screen.findByText(/Contanos tu consulta/)).toHaveTextContent("Podés sumar hasta 2 fotos");
    expect(screen.getByRole("dialog")).toHaveTextContent("Administrador");
  });

  it("manda el texto a nombre propio, sin fotos, y avisa que llegó", async () => {
    preparar();
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.type(await screen.findByLabelText("Tu mensaje para el administrador"), "  No puedo subir una foto  ");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(llamadasA("insert")).toHaveLength(1));
    expect(llamadasA("insert")[0][0]).toEqual({ usuario_id: YO, cuerpo: "No puedo subir una foto", foto_paths: [] });
    expect(await screen.findByText("¡Listo! Le llegó al equipo. Te respondemos por acá.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tu mensaje para el administrador")).toHaveValue("");
  });

  it("las fotos se suben a la carpeta privada de la persona y van en el mensaje", async () => {
    const { storage } = preparar();
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), foto("captura.png"));
    expect(await screen.findByAltText("Foto 1 elegida")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Tu mensaje para el administrador"), "Mirá el error");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(llamadasA("insert")).toHaveLength(1));
    expect(supabase.storage.from).toHaveBeenCalledWith("consultas-fotos");
    expect(storage.upload).toHaveBeenCalledTimes(1);
    const path = storage.upload.mock.calls[0][0] as string;
    expect(path).toMatch(new RegExp(`^${YO}/[^/]+\\.png$`));
    expect(llamadasA("insert")[0][0]).toEqual({ usuario_id: YO, cuerpo: "Mirá el error", foto_paths: [path] });
    // Se mandó: la vista previa se va.
    await waitFor(() => expect(screen.queryByAltText("Foto 1 elegida")).not.toBeInTheDocument());
  });

  it("deja elegir 2 fotos como mucho: con 3 usa las primeras y avisa", async () => {
    preparar();
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), [foto("a.jpg"), foto("b.jpg"), foto("c.jpg")]);
    expect(await screen.findByText("Podés mandar hasta 2 fotos por mensaje: se van a usar las primeras.")).toBeInTheDocument();
    expect(await screen.findByAltText("Foto 2 elegida")).toBeInTheDocument();
    expect(screen.queryByAltText("Foto 3 elegida")).not.toBeInTheDocument();
    // Lleno: ya no ofrece sumar más.
    expect(screen.queryByText(/Sumar/)).not.toBeInTheDocument();
  });

  it("se puede quitar una foto antes de mandar", async () => {
    preparar();
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), foto("a.jpg"));
    await user.click(await screen.findByRole("button", { name: "Quitar la foto 1" }));
    expect(screen.queryByAltText("Foto 1 elegida")).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("solo acepta fotos", async () => {
    preparar();
    const user = userEvent.setup({ applyAccept: false });
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), new File(["x"], "virus.exe", { type: "application/x-msdownload" }));
    expect(await screen.findByText("Solo se pueden mandar fotos.")).toBeInTheDocument();
    expect(screen.queryByAltText("Foto 1 elegida")).not.toBeInTheDocument();
  });

  it("si la base no lo acepta (tope de 4 por día), borra las fotos que subió y muestra el motivo", async () => {
    const tope = "Llegaste al límite de 4 consultas en 24 horas. Esperá la respuesta del equipo o probá más tarde.";
    const { storage } = preparar({ errorAlInsertar: tope });
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), foto("a.jpg"));
    await screen.findByAltText("Foto 1 elegida");
    await user.type(screen.getByLabelText("Tu mensaje para el administrador"), "Hola");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(tope)).toBeInTheDocument();
    const subida = storage.upload.mock.calls[0][0] as string;
    expect(storage.remove).toHaveBeenCalledWith([subida]);
    // Lo escrito no se pierde.
    expect(screen.getByLabelText("Tu mensaje para el administrador")).toHaveValue("Hola");
  });

  it("si una foto no se puede subir, no manda nada", async () => {
    preparar({ errorAlSubir: true });
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.upload(await screen.findByLabelText("Sumar fotos"), foto("a.jpg"));
    await screen.findByAltText("Foto 1 elegida");
    await user.type(screen.getByLabelText("Tu mensaje para el administrador"), "Hola");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("No se pudo subir una foto. Probá con otra (JPG o PNG, de hasta 5MB).")).toBeInTheDocument();
    expect(llamadasA("insert")).toHaveLength(0);
  });

  it("no manda lenguaje no permitido", async () => {
    preparar();
    const user = userEvent.setup();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await user.type(await screen.findByLabelText("Tu mensaje para el administrador"), "sos un boludo");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Ese mensaje contiene lenguaje que no está permitido.")).toBeInTheDocument();
    expect(llamadasA("insert")).toHaveLength(0);
  });

  it("sin perfil completo, no deja escribir y lleva a Mi perfil", async () => {
    conPerfil(false);
    preparar();
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    expect(await screen.findByText(/primero completá tu perfil/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Tu mensaje para el administrador")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mi perfil" })).toBeInTheDocument();
  });

  it("muestra la charla con las fotos (con link firmado) y marca como leídas las respuestas", async () => {
    const filas: ConsultaAdminRow[] = [
      { id: "1", usuario_id: YO, de_admin: false, cuerpo: "No me deja publicar", foto_paths: [`${YO}/a.jpg`], created_at: "2026-12-20T10:00:00Z", leido_at: null },
      { id: "2", usuario_id: YO, de_admin: true, cuerpo: "Ya está, probá de nuevo", foto_paths: [`${YO}/b.jpg`], created_at: "2026-12-20T11:00:00Z", leido_at: null },
    ];
    const { storage } = preparar({ filas });
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    const respuestaHQ = await screen.findByText("Ya está, probá de nuevo");
    // Lo de la persona a la derecha; lo del administrador, del otro lado.
    expect(screen.getByText("No me deja publicar").closest(".msg-bubble")).toHaveClass("msg-bubble-mine");
    expect(respuestaHQ.closest(".msg-bubble")).toHaveClass("msg-bubble-other");
    await waitFor(() => expect(storage.createSignedUrls).toHaveBeenCalledWith([`${YO}/a.jpg`, `${YO}/b.jpg`], 3600));
    const fotoHQ = within(respuestaHQ.closest(".msg-bubble") as HTMLElement).getByRole("button", { name: "Ver foto 1 de 1" });
    await waitFor(() => expect(fotoHQ.querySelector("img")).toHaveAttribute("src", `https://firmado.test/${YO}/b.jpg`));
    await waitFor(() => expect(llamadasA("update")).toHaveLength(1));
    expect(llamadasA("update")[0][0]).toHaveProperty("leido_at");
  });

  it("si no hay respuestas sin leer, no marca nada", async () => {
    preparar({
      filas: [{ id: "1", usuario_id: YO, de_admin: false, cuerpo: "Hola", foto_paths: [], created_at: "2026-12-20T10:00:00Z", leido_at: null }],
    });
    envolver(<ConsultaAdminModal open onClose={() => undefined} />);
    await screen.findByText("Hola");
    expect(llamadasA("update")).toHaveLength(0);
  });
});

const PEPITO = "33333333-3333-4333-8333-333333333333";

const CONSULTAS_HQ: AdminConsultaRow[] = [
  {
    id: "c1",
    created_at: "2026-12-20T10:00:00Z",
    usuario_id: PEPITO,
    usuario_nombre: "pepito",
    usuario_apellido: "pérez",
    de_admin: false,
    cuerpo: "No puedo subir fotos",
    foto_paths: [`${PEPITO}/error.jpg`],
  },
];

function tablaHQ(consultas: AdminConsultaRow[], onRespondida = vi.fn()) {
  envolver(
    <AdminMensajesTable
      mensajes={juntarMensajesYConsultas([], consultas)}
      todosLosMensajes={[]}
      consultas={consultas}
      onConsultaRespondida={onRespondida}
    />
  );
  return onRespondida;
}

describe("Contactá a un administrador: HQ Metales", () => {
  it('en "Mensajes de la comunidad" aparece De Pepito Para Administrador, sin responder y con sus fotos', () => {
    preparar();
    tablaHQ(CONSULTAS_HQ);
    expect(screen.getByText("Pepito Pérez → Administrador")).toBeInTheDocument();
    expect(screen.getByText("Consulta al administrador")).toBeInTheDocument();
    expect(screen.getByText("Sin responder")).toBeInTheDocument();
    expect(screen.getByText("· 1 foto")).toBeInTheDocument();
  });

  it("una vez contestada, ya no dice Sin responder", () => {
    preparar();
    tablaHQ([
      ...CONSULTAS_HQ,
      { ...CONSULTAS_HQ[0], id: "c2", created_at: "2026-12-20T12:00:00Z", de_admin: true, cuerpo: "Listo", foto_paths: [] },
    ]);
    expect(screen.getByText("Administrador → Pepito Pérez")).toBeInTheDocument();
    expect(screen.queryByText("Sin responder")).not.toBeInTheDocument();
    // La respuesta de HQ tiene su propia etiqueta, en otro color.
    const respuesta = screen.getByText("Respuesta del administrador");
    expect(respuesta).toHaveClass("admin-badge-respuesta");
    expect(screen.getByText("Consulta al administrador")).not.toHaveClass("admin-badge-respuesta");
  });

  it("se contesta desde la tabla, con foto, a la carpeta de esa persona", async () => {
    const { storage } = preparar();
    const user = userEvent.setup();
    const onRespondida = tablaHQ(CONSULTAS_HQ);
    await user.click(screen.getByText("Consulta al administrador"));
    const ventana = await screen.findByRole("dialog");
    expect(ventana).toHaveTextContent("Pepito Pérez ↔ Administrador");
    expect(within(ventana).getByText("No puedo subir fotos")).toBeInTheDocument();
    await user.upload(within(ventana).getByLabelText("Sumar fotos"), foto("solucion.jpg"));
    await within(ventana).findByAltText("Foto 1 elegida");
    await user.type(within(ventana).getByLabelText("Respuesta para Pepito Pérez"), "Probá con JPG");
    await user.click(within(ventana).getByRole("button", { name: "Responder" }));
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledTimes(1));
    const path = storage.upload.mock.calls[0][0] as string;
    expect(path).toMatch(new RegExp(`^${PEPITO}/[^/]+\\.jpg$`));
    expect(supabase.rpc).toHaveBeenCalledWith("admin_responder_consulta", {
      p_usuario: PEPITO,
      p_cuerpo: "Probá con JPG",
      p_foto_paths: [path],
    });
    expect(await screen.findByText("Respuesta enviada.")).toBeInTheDocument();
    expect(onRespondida).toHaveBeenCalledTimes(1);
  });

  it("si la respuesta falla, borra la foto subida y avisa", async () => {
    const { storage } = preparar({ errorAlResponder: "No autorizado." });
    const user = userEvent.setup();
    const onRespondida = tablaHQ(CONSULTAS_HQ);
    await user.click(screen.getByText("Consulta al administrador"));
    const ventana = await screen.findByRole("dialog");
    await user.upload(within(ventana).getByLabelText("Sumar fotos"), foto("a.jpg"));
    await within(ventana).findByAltText("Foto 1 elegida");
    await user.type(within(ventana).getByLabelText("Respuesta para Pepito Pérez"), "Hola");
    await user.click(within(ventana).getByRole("button", { name: "Responder" }));
    expect(await screen.findByText("Error al responder: No autorizado.")).toBeInTheDocument();
    expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0][0]]);
    expect(onRespondida).not.toHaveBeenCalled();
  });
});
