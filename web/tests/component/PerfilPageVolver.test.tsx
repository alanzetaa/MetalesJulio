import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PerfilPage } from "../../src/pages/PerfilPage";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";
import { TERMINOS_VERSION_ACTUAL } from "../../src/constants/terminos";
import { guardarVolverA, leerVolverA } from "../../src/utils/volverA";
import type { ProfileRow } from "../../src/lib/database.types";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/lib/supabaseClient", () => ({ supabase: { from: vi.fn() } }));
// Sin red: la búsqueda de ciudades devuelve siempre una sugerencia.
vi.mock("../../src/hooks/useNominatimSearch", () => ({
  useNominatimSearch: (q: string) => ({
    suggestions: q ? [{ display_name: "Rosario, Santa Fe", address: { city: "Rosario", state: "Santa Fe" } }] : [],
    loading: false,
    error: false,
  }),
}));

const PERFIL = "/perfil/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

function mockAuth(profile: ProfileRow | null) {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: "user-1", email: "ana@test.com", user_metadata: {} } },
    loadingSession: false,
    profile,
    loadingProfile: false,
    isSuperAdmin: false,
    refetchProfile: vi.fn().mockResolvedValue(undefined),
  } as unknown as ReturnType<typeof useAuth>);
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/perfil"]}>
      <ToastProvider>
        <Routes>
          <Route path="/perfil" element={<PerfilPage />} />
          <Route path="/perfil/:userId" element={<div>PERFIL DEL ARTESANO</div>} />
          <Route path="/publicaciones" element={<div>MIS PUBLICACIONES</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

async function completarYGuardar() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Nombre *"), "Ana");
  await user.type(screen.getByLabelText("Apellido *"), "Gómez");
  await user.type(screen.getByLabelText("DNI *"), "30123456");
  await user.type(screen.getByLabelText("Ciudad *"), "Rosa");
  fireEvent.mouseDown(await screen.findByRole("button", { name: "Rosario, Santa Fe" }));
  await user.click(screen.getByRole("checkbox", { name: /acepto los términos/i }));
  await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
}

describe("PerfilPage: al completar el perfil por primera vez", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(supabase.from).mockReturnValue({
      upsert: vi.fn().mockResolvedValue({ error: null }),
    } as unknown as ReturnType<typeof supabase.from>);
  });

  it("si venía del modo visitante, vuelve a esa página (y la borra)", async () => {
    guardarVolverA(PERFIL);
    mockAuth(null);
    renderPage();
    await completarYGuardar();
    expect(await screen.findByText("PERFIL DEL ARTESANO")).toBeInTheDocument();
    expect(screen.getByText("¡Perfil completo! Ya podés seguir donde estabas.")).toBeInTheDocument();
    expect(leerVolverA()).toBeNull();
  });

  it("si no, sigue yendo a Mis publicaciones como siempre", async () => {
    mockAuth(null);
    renderPage();
    await completarYGuardar();
    expect(await screen.findByText("MIS PUBLICACIONES")).toBeInTheDocument();
    expect(screen.getByText("¡Perfil completo! Ahora podés crear tu primera publicación.")).toBeInTheDocument();
  });
});

describe("PerfilPage: textos de la comunidad abierta", () => {
  const base: ProfileRow = {
    id: "user-1",
    nombre: "ana",
    apellido: "gomez",
    dni: "30123456",
    cuit: null,
    email: "ana@test.com",
    ubicacion: null,
    ciudad: "Rosario, Santa Fe",
    provincia: "Santa Fe",
    descripcion: null,
    whatsapp: null,
    instagram: null,
    contacto_email: null,
    suspendido_hasta: null,
    notificar_mensajes: true,
    terminos_version_aceptada: TERMINOS_VERSION_ACTUAL,
    terminos_aceptados_at: "2026-12-01T12:00:00Z",
    ultima_actividad: null,
    created_at: "2026-01-01T00:00:00Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("avisa que la descripción y la ciudad se ven también sin cuenta", () => {
    mockAuth(base);
    renderPage();
    expect(screen.getByText(/Se ve en tu perfil, también para quien no tiene cuenta\. No pongas teléfonos/)).toBeInTheDocument();
    expect(
      screen.getByText("Se muestra en tu perfil y en tus publicaciones, también para quien no tiene cuenta.")
    ).toBeInTheDocument();
  });

  it("explica quién ve el DNI, el CUIT y la dirección", () => {
    mockAuth(base);
    renderPage();
    expect(
      screen.getByText(
        "Tu DNI y tu CUIT no se muestran en la comunidad. Los pedimos para que cada persona tenga una sola cuenta; solo los ve el equipo que administra la plataforma."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "No se muestra en la comunidad: la ven vos y el equipo que administra la plataforma. Mientras escribís, la buscamos en OpenStreetMap para sugerirte opciones."
      )
    ).toBeInTheDocument();
  });

  it("a quien había aceptado una versión anterior le explica que los Términos cambiaron", () => {
    mockAuth({ ...base, terminos_version_aceptada: TERMINOS_VERSION_ACTUAL - 1 });
    renderPage();
    expect(screen.getByText(/Los Términos cambiaron: ahora la comunidad es abierta/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /acepto los términos/i })).not.toBeChecked();
  });

  it("a quien nunca aceptó, o ya aceptó la versión actual, no le muestra ese aviso", () => {
    mockAuth({ ...base, terminos_version_aceptada: 0, terminos_aceptados_at: null });
    const r = renderPage();
    expect(screen.queryByText(/Los Términos cambiaron/)).not.toBeInTheDocument();
    r.unmount();
    mockAuth(base);
    renderPage();
    expect(screen.queryByText(/Los Términos cambiaron/)).not.toBeInTheDocument();
  });
});
