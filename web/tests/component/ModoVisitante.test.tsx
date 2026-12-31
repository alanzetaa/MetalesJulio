import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "../../src/components/layout/AppShell";
import { BuscarPage } from "../../src/pages/BuscarPage";
import { PerfilPublicoPage } from "../../src/pages/PerfilPublicoPage";
import { ToastProvider } from "../../src/context/ToastContext";
import { useAuth } from "../../src/context/AuthContext";
import { supabase } from "../../src/lib/supabaseClient";
import { registrarEvento } from "../../src/lib/visitas";
import type { ComunidadPublicacionRow, ProfileRow } from "../../src/lib/database.types";
import { borrarBusqueda, guardarBusqueda, guardarVolverA, leerVolverA, tomarBusqueda } from "../../src/utils/volverA";

vi.mock("../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));

vi.mock("../../src/lib/visitas", () => ({ registrarEvento: vi.fn() }));

vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), signInWithOAuth: vi.fn() },
  },
  fotoUrl: (path: string) => `https://cdn.test/${path}`,
  isConfigured: true,
}));

const AUTOR = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

const PUBLICACION: ComunidadPublicacionRow = {
  id: "pub-1",
  titulo: "anillo de plata cincelado",
  categoria: "Joyería",
  descripcion: "hecho a mano",
  tipo: "ofrezco",
  created_at: "2026-12-01T12:00:00Z",
  autor_id: AUTOR,
  nombre: "ana",
  apellido: "g",
  provincia: "CABA",
  ciudad: null,
  foto_paths: [],
  likes_count: 3,
};

/** Imita el "query builder" de supabase-js: cada método devuelve el mismo objeto y se puede esperar con await. */
function respuesta(resultado: { data?: unknown; error?: unknown; count?: number }) {
  const final = { data: null, error: null, ...resultado };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "is", "update", "insert", "delete", "in"]) b[m] = vi.fn(() => b);
  b.maybeSingle = vi.fn(() => Promise.resolve(final));
  b.then = (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(final).then(ok, mal);
  return b;
}

function prepararSupabase() {
  vi.mocked(supabase.from).mockImplementation(((tabla: string) => {
    if (tabla === "comunidad_publicaciones" || tabla === "comunidad_publicaciones_publica") {
      return respuesta({ data: [PUBLICACION] });
    }
    if (tabla === "perfil_publico" || tabla === "perfil_publico_publica") {
      return respuesta({
        data: { id: AUTOR, nombre: "ana", apellido: "g", provincia: "CABA", ciudad: null, descripcion: "orfebre", created_at: "2026-01-01" },
      });
    }
    if (tabla === "mensajes") return respuesta({ count: 0 });
    return respuesta({ data: [] });
  }) as never);
  vi.mocked(supabase.auth.signOut).mockResolvedValue({ error: null });
}

const PERFIL: ProfileRow = {
  id: "yo",
  nombre: "beto",
  apellido: "pérez",
  dni: "30111222",
  cuit: null,
  email: "beto@test.com",
  ubicacion: null,
  ciudad: null,
  provincia: "CABA",
  descripcion: null,
  whatsapp: null,
  instagram: null,
  contacto_email: null,
  suspendido_hasta: null,
  notificar_mensajes: true,
  terminos_version_aceptada: 2,
  terminos_aceptados_at: null,
  ultima_actividad: null,
  created_at: "2026-01-01T00:00:00Z",
};

function auth(estado: {
  session: boolean;
  profile?: ProfileRow | null;
  loadingProfile?: boolean;
  impersonatingLabel?: string | null;
}) {
  vi.mocked(useAuth).mockReturnValue({
    session: estado.session ? { user: { id: "yo", email: "beto@test.com" } } : null,
    loadingSession: false,
    profile: estado.profile ?? null,
    loadingProfile: estado.loadingProfile ?? false,
    isSuperAdmin: false,
    enRecuperacion: false,
    setEnRecuperacion: vi.fn(),
    refetchProfile: vi.fn(),
    impersonatingLabel: estado.impersonatingLabel ?? null,
    verComo: vi.fn(),
    salirDeVerComo: vi.fn(),
    enVerComo: () => false,
  } as unknown as ReturnType<typeof useAuth>);
}

function armar(ruta: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const arbol = () => (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[ruta]}>
          <Routes>
            <Route path="/" element={<div>PORTADA</div>} />
            <Route path="/perfil" element={<div>MI PERFIL</div>} />
            <Route element={<AppShell />}>
              <Route path="/buscar" element={<BuscarPage />} />
              <Route path="/mensajes" element={<div>MENSAJES</div>} />
              <Route path="/perfil/:userId" element={<PerfilPublicoPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
  const r = render(arbol());
  return { ...r, queryClient, rerenderMismo: () => r.rerender(arbol()) };
}

function tablasConsultadas(): string[] {
  return vi.mocked(supabase.from).mock.calls.map((c) => c[0] as string);
}

describe("Comunidad abierta: modo visitante", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prepararSupabase();
  });

  it("sin cuenta, /buscar muestra los trabajos leyendo SOLO la vista pública", async () => {
    auth({ session: false });
    armar("/buscar");
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    expect(tablasConsultadas()).toContain("comunidad_publicaciones_publica");
    expect(tablasConsultadas()).not.toContain("comunidad_publicaciones");
    // Nada que sea de miembros: ni mensajes, ni me gusta propios, ni guardados.
    expect(tablasConsultadas()).not.toContain("mensajes");
    expect(tablasConsultadas()).not.toContain("publicacion_likes");
    expect(tablasConsultadas()).not.toContain("publicaciones_guardadas");
  });

  it("sin cuenta se ve Ingresar y Sumate gratis, sin menú de la app ni Salir", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    expect(screen.getByRole("button", { name: "Ingresar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sumate/ })).toBeInTheDocument();
    expect(screen.queryByText("Mis publicaciones")).not.toBeInTheDocument();
    expect(screen.queryByText("Mensajes")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Salir" })).not.toBeInTheDocument();
  });

  it("dar me gusta sin cuenta pide sumarse, lo anota para HQ y no toca la base", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(screen.getByRole("button", { name: /me gusta/i }));
    expect(screen.getByText("Sumate a la comunidad")).toBeInTheDocument();
    expect(screen.getByText(/Para dar me gusta, necesitás una cuenta\. Registrarte es gratis\./)).toBeInTheDocument();
    expect(registrarEvento).toHaveBeenCalledWith("sin_cuenta", { detalle: "me_gusta" });
    expect(tablasConsultadas()).not.toContain("publicacion_likes");
  });

  it("guardar sin cuenta pide sumarse", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(screen.getByTitle("Guardar publicación"));
    expect(screen.getByText(/Para guardar publicaciones, necesitás una cuenta\. Registrarte es gratis\./)).toBeInTheDocument();
    expect(registrarEvento).toHaveBeenCalledWith("sin_cuenta", { detalle: "guardar" });
    expect(tablasConsultadas()).not.toContain("publicaciones_guardadas");
  });

  it("escribir sin cuenta pide sumarse; 'Crear mi cuenta' abre el registro e 'Ya tengo cuenta' el ingreso", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(screen.getByText(/Para escribirle a alguien de la comunidad, necesitás una cuenta y completar tu perfil con tu DNI\. Registrarte es gratis\./)).toBeInTheDocument();
    expect(registrarEvento).toHaveBeenCalledWith("sin_cuenta", { detalle: "mensaje" });

    await userEvent.click(screen.getByRole("button", { name: "Crear mi cuenta" }));
    expect(screen.queryByText("Sumate a la comunidad")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Crear mi cuenta" })).toBeInTheDocument();
    // Abrir el registro también se anota (embudo de HQ).
    expect(registrarEvento).toHaveBeenCalledWith("registro_abierto");

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await userEvent.click(screen.getByRole("button", { name: "Ya tengo cuenta" }));
    expect(screen.getByRole("heading", { name: "Ingresar" })).toBeInTheDocument();
  });

  it("sin cuenta hay un pie con 'Términos y Condiciones' que abre los Términos", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    const pie = screen.getByRole("contentinfo");
    await userEvent.click(within(pie).getByRole("button", { name: "Términos y Condiciones" }));
    const dialogo = screen.getByRole("dialog", { name: "Términos y Condiciones" });
    expect(within(dialogo).getByText("4. Tus datos")).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sin cuenta pide a los buscadores no indexar (meta robots en el <head>), y con cuenta ya no", async () => {
    auth({ session: false });
    const { rerenderMismo } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    const meta = document.head.querySelector('meta[name="robots"]');
    expect(meta).not.toBeNull();
    expect(meta).toHaveAttribute("content", "noindex, noimageindex");
    auth({ session: true, profile: PERFIL });
    rerenderMismo();
    await screen.findByText("Mis publicaciones");
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it("sin cuenta y sin trabajos para mostrar, el aviso invita a volver o a sumarse; a un miembro, a publicar", async () => {
    vi.mocked(supabase.from).mockImplementation(((tabla: string) =>
      tabla === "mensajes" ? respuesta({ count: 0 }) : respuesta({ data: [] })) as never);
    auth({ session: false });
    const visitante = armar("/buscar");
    expect(
      await screen.findByText(
        "Todavía no hay trabajos para mostrar acá. Volvé en unos días o sumate gratis para publicar el tuyo."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/¡Sumate y sé el primero en publicar!/)).not.toBeInTheDocument();
    visitante.unmount();

    auth({ session: true, profile: PERFIL });
    armar("/buscar");
    expect(await screen.findByText(/Todavía no hay publicaciones en la comunidad\./)).toBeInTheDocument();
    expect(screen.getByText(/¡Sé el primero en publicar desde "Mis publicaciones"!/)).toBeInTheDocument();
  });

  it("sin cuenta, el resto de la app sigue mandando a la portada", async () => {
    auth({ session: false });
    armar("/mensajes");
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
    expect(screen.queryByText("MENSAJES")).not.toBeInTheDocument();
  });

  it("sin cuenta, el perfil público se lee de las vistas públicas", async () => {
    auth({ session: false });
    armar(`/perfil/${AUTOR}`);
    expect(await screen.findByText("Ana G.", { selector: "h2" })).toBeInTheDocument();
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    expect(tablasConsultadas()).toContain("perfil_publico_publica");
    expect(tablasConsultadas()).toContain("comunidad_publicaciones_publica");
    expect(tablasConsultadas()).not.toContain("perfil_publico");
    expect(tablasConsultadas()).not.toContain("comunidad_publicaciones");
  });
});

describe("Comunidad abierta: miembros", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    prepararSupabase();
  });

  it("al salir desde /buscar no aparece ni por un instante el encabezado de visitante", async () => {
    auth({ session: true, profile: PERFIL });
    const { rerenderMismo } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    let encabezadoVisitanteDuranteLaSalida: boolean | null = null;
    vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
      // Como en supabase-js: el aviso de "sesión cerrada" llega (y la app se
      // vuelve a dibujar sin sesión) antes de que termine signOut y de que
      // se navegue a la portada. El await deja terminar el click, así el
      // redibujo de abajo se aplica de verdad antes de mirar la pantalla.
      await Promise.resolve();
      auth({ session: false });
      rerenderMismo();
      encabezadoVisitanteDuranteLaSalida = screen.queryByRole("button", { name: /Sumate/ }) !== null;
      return { error: null };
    });
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
    expect(encabezadoVisitanteDuranteLaSalida).toBe(false);
  });

  it("'Salir' cierra la sesión de todos lados normalmente, pero durante 'Ver como' solo la de esta pestaña", async () => {
    auth({ session: true, profile: PERFIL });
    const primero = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(supabase.auth.signOut).toHaveBeenLastCalledWith(undefined);
    primero.unmount();

    auth({ session: true, profile: PERFIL, impersonatingLabel: "Ana G." });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(supabase.auth.signOut).toHaveBeenLastCalledWith({ scope: "local" });
  });

  it("'Salir' borra la página a la que había que volver", async () => {
    guardarVolverA("/buscar");
    auth({ session: true, profile: PERFIL });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
    expect(leerVolverA()).toBeNull();
  });

  it("'Salir' borra la búsqueda (y el mensaje pendiente) que había quedado de antes de ingresar", async () => {
    auth({ session: true, profile: PERFIL });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    guardarBusqueda({ texto: "anillo", rubro: "", tipos: [], mensajeA: "pub-1" });
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
    expect(tomarBusqueda()).toBeNull();
  });

  it("sin cuenta, lo guardado en /buscar se descarta al irse a otra página (y se conserva en /buscar)", async () => {
    borrarBusqueda();
    auth({ session: false });
    guardarBusqueda({ texto: "anillo", rubro: "", tipos: [], mensajeA: "pub-1" });
    const enBuscar = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    enBuscar.unmount();
    // Sigue ahí: en /buscar no se toca (se usa al ingresar desde ahí).
    expect(tomarBusqueda()?.mensajeA).toBe("pub-1");

    guardarBusqueda({ texto: "anillo", rubro: "", tipos: [], mensajeA: "pub-1" });
    armar(`/perfil/${AUTOR}`);
    // Se mira el almacenamiento directo: tomarBusqueda() lo borraría al leerlo.
    expect(window.sessionStorage.getItem("mj_busqueda_al_ingresar")).toBeNull();
  });

  it("con cuenta, /buscar sigue leyendo la vista de miembros y muestra el menú", async () => {
    auth({ session: true, profile: PERFIL });
    armar("/buscar");
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    expect(tablasConsultadas()).toContain("comunidad_publicaciones");
    expect(tablasConsultadas()).not.toContain("comunidad_publicaciones_publica");
    expect(screen.getByText("Mis publicaciones")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sumate/ })).not.toBeInTheDocument();
  });

  it("'Salir' cierra la sesión y lleva a la portada (no se queda en modo visitante)", async () => {
    auth({ session: true, profile: PERFIL });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
      auth({ session: false });
      return { error: null };
    });
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(supabase.auth.signOut).toHaveBeenCalled();
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
  });

  it("quien ingresa desde el modo visitante y ya tiene perfil se queda donde estaba", async () => {
    auth({ session: false });
    const { rerenderMismo } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    auth({ session: true, profile: null, loadingProfile: true });
    rerenderMismo();
    auth({ session: true, profile: PERFIL });
    rerenderMismo();
    expect(await screen.findByText("Mis publicaciones")).toBeInTheDocument();
    expect(screen.queryByText("MI PERFIL")).not.toBeInTheDocument();
  });

  it("quien se registra desde el modo visitante (todavía sin perfil) va a completarlo", async () => {
    auth({ session: false });
    const { rerenderMismo } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    auth({ session: true, profile: null, loadingProfile: true });
    rerenderMismo();
    expect(screen.queryByText("MI PERFIL")).not.toBeInTheDocument();
    auth({ session: true, profile: null });
    rerenderMismo();
    expect(await screen.findByText("MI PERFIL")).toBeInTheDocument();
    // Al terminar de completar el perfil vuelve a esta página (PerfilPage).
    expect(leerVolverA()).toBe("/buscar");
  });

  it("quien ingresa por email desde el modo visitante y ya tiene perfil no se queda con la página a la que volver anotada", async () => {
    auth({ session: false });
    const { rerenderMismo } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    // Lo que hace LoginModal al ingresar con email desde el modo visitante.
    guardarVolverA("/buscar");
    auth({ session: true, profile: null, loadingProfile: true });
    rerenderMismo();
    expect(leerVolverA()).toBe("/buscar");
    auth({ session: true, profile: PERFIL });
    rerenderMismo();
    expect(await screen.findByText("Mis publicaciones")).toBeInTheDocument();
    expect(leerVolverA()).toBeNull();
  });

  it("si el perfil ya estaba cargado, recargarlo no desmonta la página (no se pierde lo escrito)", async () => {
    auth({ session: true, profile: PERFIL });
    const { rerenderMismo } = armar("/buscar");
    const titulo = await screen.findByText("Anillo de plata cincelado");
    auth({ session: true, profile: PERFIL, loadingProfile: true });
    rerenderMismo();
    expect(screen.getByText("Anillo de plata cincelado")).toBe(titulo);
    expect(screen.getByText("Mis publicaciones")).toBeInTheDocument();
  });

  it("'Salir' vacía la caché de datos (no quedan en memoria en modo visitante)", async () => {
    auth({ session: true, profile: PERFIL });
    const { queryClient } = armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);
    vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
      auth({ session: false });
      return { error: null };
    });
    await userEvent.click(document.getElementById("logoutBtn") as HTMLElement);
    expect(await screen.findByText("PORTADA")).toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });

  it("un miembro sin perfil que entra directo a /buscar (sin pasar por visitante) no es redirigido", async () => {
    auth({ session: true, profile: null });
    armar("/buscar");
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("MI PERFIL")).not.toBeInTheDocument());
  });
});

describe("Perfil público: 'Volver a los trabajos'", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prepararSupabase();
  });

  it("si se entró directo al perfil por un link, lleva a la lista de trabajos", async () => {
    auth({ session: false });
    armar(`/perfil/${AUTOR}`);
    expect(await screen.findByRole("heading", { name: "Ana G." })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "← Volver a los trabajos" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Ana G." })).not.toBeInTheDocument());
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "← Volver a los trabajos" })).not.toBeInTheDocument();
  });

  it("si se llegó desde la lista, vuelve a la lista", async () => {
    auth({ session: false });
    armar("/buscar");
    await screen.findByText("Anillo de plata cincelado");
    await userEvent.click(screen.getByRole("link", { name: "Ana G." }));
    expect(await screen.findByRole("heading", { name: "Ana G." })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "← Volver a los trabajos" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Ana G." })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Ana G." })).toBeInTheDocument();
  });

  it("en el navegador de verdad: si se llegó al perfil por un redirect (al volver del ingreso con Google), no se va del sitio", async () => {
    // Al volver de Google, la portada manda al perfil con "replace": la clave
    // de la página cambia, pero no hay ninguna página del sitio antes.
    auth({ session: false });
    window.history.replaceState(null, "", "/volver-del-ingreso");
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/volver-del-ingreso" element={<Navigate to={`/perfil/${AUTOR}`} replace />} />
              <Route element={<AppShell />}>
                <Route path="/buscar" element={<BuscarPage />} />
                <Route path="/perfil/:userId" element={<PerfilPublicoPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Ana G." })).toBeInTheDocument();
    const atras = vi.spyOn(window.history, "go");
    await userEvent.click(screen.getByRole("button", { name: "← Volver a los trabajos" }));
    expect(await screen.findByText("Anillo de plata cincelado")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/buscar");
    expect(atras).not.toHaveBeenCalled();
    atras.mockRestore();
  });

  it("un miembro también lo ve", async () => {
    auth({ session: true, profile: PERFIL });
    armar(`/perfil/${AUTOR}`);
    expect(await screen.findByRole("heading", { name: "Ana G." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "← Volver a los trabajos" })).toBeInTheDocument();
  });
});
