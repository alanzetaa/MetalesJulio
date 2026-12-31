import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EstadisticasPage } from "../../src/pages/EstadisticasPage";
import { supabase } from "../../src/lib/supabaseClient";

vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { rpc: vi.fn() },
}));

function respuesta(dias: number) {
  return {
    generado_at: "2026-12-25T22:00:00+00:00",
    dias,
    desde: dias === 1 ? "2026-12-25" : "2026-12-19",
    hasta: "2026-12-25",
    visitas: {
      personas: 120,
      con_sesion: 30,
      vieron_trabajos: 70,
      solo_portada: 45,
      sesiones: 150,
      vistas: 900,
      medicion_desde: "2026-12-10" as string | null,
      hoy: { personas: 12, con_sesion: 3, vistas: 70 },
      serie: [
        { dia: "2026-12-24", personas: 10, con_sesion: 2, vieron_trabajos: 6, vistas: 50 },
        { dia: "2026-12-25", personas: 12, con_sesion: 3, vieron_trabajos: 8, vistas: 70 },
      ],
      tope_diario: 5000,
      dias_tope: [] as string[],
      origenes: [
        { origen: "instagram", sesiones: 80 },
        { origen: "directo", sesiones: 70 },
      ],
      origenes_personas: [
        { origen: "instagram", personas: 70 },
        { origen: "directo", personas: 50 },
      ],
      referentes: [],
      dispositivos: [{ dispositivo: "celular", personas: 100 }],
      paginas: [{ ruta: "/buscar", vistas: 500 }],
      perfiles: [{ id: "p1", nombre: "ana", apellido: "gómez", personas: 9 }],
      embudo: {
        nuevos: 100,
        intentaron: 20,
        abrieron_registro: 15,
        se_registraron: 6,
        cuentas: 6,
        origenes: [{ origen: "instagram", personas: 5 }],
      },
    },
    registros: {
      cuentas_total: 372,
      perfiles_total: 306,
      a_medias: 66,
      cuentas_periodo: 20,
      perfiles_periodo: 15,
      serie: [{ dia: "2026-12-25", cuentas: 2, perfiles: 1 }],
    },
    comunidad: {
      publicaciones_activas: 155,
      ofrezco: 140,
      busco: 15,
      publicaciones_periodo: 10,
      mensajes_periodo: 4,
      conversaciones_periodo: 2,
      likes_periodo: 30,
      serie_mensajes: [{ dia: "2026-12-25", mensajes: 1 }],
      rubros: [{ rubro: "Joyería", cantidad: 50 }],
      provincias: [{ provincia: "CABA", cantidad: 80 }],
    },
    invitaciones: null,
    recordatorios: null,
  };
}

/** Lo que devuelve la base sobre la invitación por mail (sin motivo ni fecha de freno). */
function invitacionesDePrueba(activo: boolean) {
  return {
    activo,
    frenado_motivo: null as string | null,
    frenado_at: null as string | null,
    tope_diario: 50,
    enviadas: 400,
    enviadas_24h: 50,
    pendientes: 7000,
    bajas: 3,
    rebotes: 2,
    quejas: 0,
    se_sumaron: 12,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <EstadisticasPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("HQ Metales > Estadísticas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("pide 30 días si se elige ese período y muestra los números que devuelve la base", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    renderPage();
    expect(await screen.findByText("Vieron los trabajos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "30 días" }));
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_estadisticas", { p_dias: 30 });
    const tile = screen.getByText("Vieron los trabajos").closest(".est-tile") as HTMLElement;
    expect(tile).toHaveTextContent("70Vieron los trabajosde 120 que entraron");
    // En "De dónde llegan" y en "De dónde llegaron los que se sumaron".
    expect(screen.getAllByText("Instagram")).toHaveLength(2);
    expect(screen.getByText("Cuentas sin perfil")).toBeInTheDocument();
    // Embudo con porcentaje sobre los visitantes nuevos.
    expect(screen.getByText("6% de los visitantes nuevos")).toBeInTheDocument();
    // Sin invitaciones instaladas no aparece la sección de mails.
    expect(screen.queryByText("Mails")).not.toBeInTheDocument();
    // Queda a la vista que se cuentan navegadores, no personas.
    expect(screen.getByText(/Se cuentan navegadores: la misma persona en el celular/)).toBeInTheDocument();
    // Desde que todos los trabajos se ven sin cuenta, esa tarjeta ya no existe.
    expect(screen.queryByText("Visibles sin cuenta")).not.toBeInTheDocument();
    // Si ningún día llegó al tope, no hay aviso.
    expect(screen.queryByText(/se llegó al tope/)).not.toBeInTheDocument();
  });

  it("avisa los días en que se llegó al tope de registros", async () => {
    const datos = respuesta(30);
    datos.visitas.dias_tope = ["2026-12-24"];
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    renderPage();
    const aviso = await screen.findByText(/^Este día se llegó al tope de 5\.000 registros y no se contó todo/);
    expect(aviso).toHaveTextContent("jue 24/12");
  });

  it("si fueron varios días, el aviso va en plural", async () => {
    const datos = respuesta(30);
    datos.visitas.dias_tope = ["2026-12-24", "2026-12-25"];
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    renderPage();
    const aviso = await screen.findByText(/^Estos días se llegó al tope de 5\.000 registros y no se contó todo/);
    expect(aviso).toHaveTextContent("jue 24/12, vie 25/12");
  });

  it("al cambiar de período vuelve a pedir con esa cantidad de días", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    renderPage();
    await screen.findByText("Vieron los trabajos");
    await userEvent.click(screen.getByRole("button", { name: "7 días" }));
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_estadisticas", { p_dias: 7 });
    expect(screen.getByRole("button", { name: "7 días" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Hoy" })).toHaveAttribute("aria-pressed", "false");
  });

  it("si la base responde con error (por ejemplo, falta correr el SQL) lo dice en vez de quedar en blanco", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: null,
      error: { message: "Could not find the function public.admin_estadisticas" },
    } as never);
    renderPage();
    expect(await screen.findByText(/No se pudieron cargar las estadísticas/)).toBeInTheDocument();
    expect(screen.getByText(/falta correr supabase\/comunidad-abierta.sql/)).toBeInTheDocument();
  });

  it("dice cuándo se actualizaron los datos, en hora argentina y 24 h, y cómo se cuentan las visitas", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    renderPage();
    // generado_at es 22:00 UTC: 19:00 en la Argentina.
    expect(await screen.findByText("Actualizado el 25/12 a las 19:00")).toBeInTheDocument();
    expect(screen.queryByText(/Datos de las/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Visitantes distintos que entraron a cada perfil (sin contar a su dueño cuando entra con su cuenta).")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Las visitas no se asocian a la cuenta de nadie: de cada ingreso solo se anota si fue alguien del equipo o una cuenta recién creada\./
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/queda asociado a su cuenta/)).not.toBeInTheDocument();
  });

  it("menos gráficos y más números: un solo gráfico y el resto en recuadros o listas", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    const { container } = renderPage();
    await screen.findByText("Visitantes por día");
    // El único gráfico que queda es el de visitantes por día.
    expect(container.querySelectorAll(".est-chart")).toHaveLength(1);
    expect(screen.getAllByText("Ver los números")).toHaveLength(1);
    expect(screen.queryByText("Cuentas nuevas por día")).not.toBeInTheDocument();
    expect(screen.queryByText("Mensajes por día")).not.toBeInTheDocument();
    expect(container.querySelector(".est-barra")).toBeNull();

    const recuadro = (grupo: string, nombre: string) => {
      const seccion = screen.getByRole("region", { name: grupo });
      return within(seccion).getByText(nombre).closest(".est-tile") as HTMLElement;
    };
    // De dónde llegan: 70 y 50 visitantes de 120 (por visitante, no por visita).
    expect(recuadro("De dónde llegan", "Instagram")).toHaveTextContent("70Instagram58% de los visitantes");
    expect(recuadro("De dónde llegan", "Directo o sin dato")).toHaveTextContent("50Directo o sin dato42% de los visitantes");
    expect(recuadro("Desde qué aparato", "Celular")).toHaveTextContent("100Celular100% de los visitantes");
    // La base del paso a paso no muestra "100%".
    expect(recuadro("Paso a paso", "Visitantes nuevos")).toHaveTextContent("100Visitantes nuevosentraron por primera vez");
    expect(recuadro("Paso a paso", "Crearon su cuenta")).toHaveTextContent("6Crearon su cuenta6% de los visitantes nuevos");
    expect(recuadro("De dónde llegaron los que se sumaron", "Instagram")).toHaveTextContent("5Instagram100% de los que se sumaron");
    expect(recuadro("Publicaciones por rubro", "Joyería")).toHaveTextContent("50Joyería100% de las publicaciones");

    // Las listas largas: nombre y número por renglón, sin barras.
    const paginas = within(screen.getByRole("region", { name: "Páginas más vistas" })).getAllByRole("listitem");
    expect(paginas).toHaveLength(1);
    expect(paginas[0]).toHaveTextContent("Buscar en la comunidad500");
    const perfiles = screen.getByRole("region", { name: "Perfiles más visitados" });
    expect(within(perfiles).getByRole("link", { name: "Ana Gómez" })).toHaveAttribute("href", "/perfil/p1");
    expect(within(perfiles).getByRole("listitem")).toHaveTextContent("Ana Gómez9");
    expect(within(screen.getByRole("region", { name: "Miembros por provincia" })).getByRole("listitem")).toHaveTextContent(
      "CABA80"
    );
    // Sin datos, la lista lo dice en vez de quedar vacía.
    expect(within(screen.getByRole("region", { name: "Sitios que mandaron gente" })).getByText("Todavía no hay datos.")).toBeInTheDocument();
  });

  it("una sola pantalla: a la vista lo más importante y el resto en 'Ver todo el detalle', cerrado y sin repetir números", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    const { container } = renderPage();
    await screen.findByText("Visitantes por día");
    const detalle = container.querySelector("details.est-detalle") as HTMLDetailsElement;
    expect(detalle).not.toBeNull();
    expect(detalle.open).toBe(false);
    expect(within(detalle).getByText("Ver todo el detalle").tagName).toBe("SUMMARY");

    const enDetalle = (texto: string) => detalle.contains(screen.getByText(texto, { exact: true }));
    // A la vista (fuera del detalle).
    for (const t of [
      "Vieron los trabajos",
      "Se fueron sin mirar",
      "Con su cuenta",
      "Páginas vistas",
      "Visitantes por día",
      "De dónde llegan",
    ]) {
      expect(enDetalle(t), t).toBe(false);
    }
    // Guardado en el detalle.
    for (const t of [
      "Desde qué aparato",
      "Páginas más vistas",
      "Perfiles más visitados",
      "Sitios que mandaron gente",
      "Paso a paso",
      "De dónde llegaron los que se sumaron",
      "Cuentas nuevas en el período",
      "Cuentas sin perfil",
      "Me gusta",
      "Publicaciones por rubro",
      "Miembros por provincia",
    ]) {
      expect(enDetalle(t), t).toBe(true);
    }
    // Lo que ya muestra HQ Metales (miembros totales, mensajes) no se repite acá.
    for (const t of ["La comunidad", "Perfiles completos", "Publicaciones activas", "Mensajes en el período", "Mensajes"]) {
      expect(screen.queryByText(t, { exact: true }), t).not.toBeInTheDocument();
    }
    const tile = (etiqueta: string) => screen.getByText(etiqueta, { exact: true }).closest(".est-tile") as HTMLElement;
    expect(tile("Cuentas nuevas en el período")).toHaveTextContent("20Cuentas nuevas en el período15 completaron el perfil");
    expect(tile("Publicaciones que ofrecen")).toHaveTextContent("140Publicaciones que ofrecenactivas hoy");
    // Ningún recuadro fijo aparece dos veces (en los grupos, "Instagram" puede
    // estar en "De dónde llegan" y en "De dónde llegaron los que se sumaron").
    const etiquetas = [...container.querySelectorAll(".est-tile > span")]
      .filter((s) => !s.closest(".est-grupo"))
      .map((s) => s.textContent);
    expect(etiquetas.length).toBeGreaterThanOrEqual(9);
    expect(new Set(etiquetas).size).toBe(etiquetas.length);

    // Al tocar el botón se abre el detalle.
    await userEvent.click(within(detalle).getByText("Ver todo el detalle"));
    expect(detalle.open).toBe(true);
  });

  it("la invitación por mail: si el freno la pausó se avisa a la vista, en calma y con el motivo explicado", async () => {
    const invitaciones = { ...invitacionesDePrueba(false), frenado_motivo: "Rebotó más del 3%: 2 de 50.", frenado_at: "2026-12-15T07:30:00Z" };
    vi.mocked(supabase.rpc).mockResolvedValue({ data: { ...respuesta(30), invitaciones }, error: null } as never);
    renderPage();
    const pausa = await screen.findByText("en pausa");
    const cartel = pausa.closest("p") as HTMLElement;
    expect(cartel).toHaveClass("is-pausa");
    expect(cartel).not.toHaveClass("is-frenado");
    expect(cartel).toHaveTextContent(
      "Invitación a clientes de la tienda: en pausa desde el 15/12, 04:30. Motivo: rebotó más del 3% (2 de 50). " +
        "Es una protección automática: si vuelven muchos mails porque la casilla ya no existe, se pausa sola para que los mails de la comunidad no caigan en spam. " +
        "El sitio funciona normal.",
    );
    expect(screen.queryByText("frenada")).not.toBeInTheDocument();
  });

  it("la invitación pausada por una queja de spam, o sin motivo guardado, también se explica", async () => {
    const conMotivo = (motivo: string | null) => ({ ...invitacionesDePrueba(false), frenado_motivo: motivo });
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: { ...respuesta(30), invitaciones: conMotivo("Alguien marcó la invitación como spam.") },
      error: null,
    } as never);
    const { unmount } = renderPage();
    expect((await screen.findByText("en pausa")).closest("p")).toHaveTextContent(
      "Invitación a clientes de la tienda: en pausa. Motivo: alguien marcó la invitación como spam. " +
        "Es una protección automática para que los mails de la comunidad no caigan en spam. El sitio funciona normal.",
    );
    unmount();

    vi.mocked(supabase.rpc).mockResolvedValue({ data: { ...respuesta(30), invitaciones: conMotivo(null) }, error: null } as never);
    renderPage();
    expect((await screen.findByText("en pausa")).closest("p")).toHaveTextContent(
      /^Invitación a clientes de la tienda: en pausa\. El sitio funciona normal\.$/,
    );
  });

  it("un número 1 va con la palabra en singular: \"de 1 que entró\", \"1 página vista\"", async () => {
    const datos = respuesta(30);
    datos.visitas.personas = 1;
    datos.visitas.vieron_trabajos = 1;
    datos.visitas.solo_portada = 0;
    datos.visitas.con_sesion = 0;
    datos.visitas.serie[1].vistas = 1;
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    const { container } = renderPage();
    await screen.findByText("Vieron los trabajos");
    const nota = (etiqueta: string) =>
      [...container.querySelectorAll(".est-tile")].find((t) => t.querySelector("span")?.textContent === etiqueta);
    expect(nota("Vieron los trabajos")).toHaveTextContent(/de 1 que entróVer quiénes$/);
    expect(screen.getByRole("listitem", { name: /vie 25\/12: 12 visitantes, .*1 página vista$/ })).toBeInTheDocument();
  });

  it("la invitación por mail: si está frenada se avisa a la vista; si anda, su estado queda en el detalle", async () => {
    const invitaciones = (activo: boolean) => ({
      activo,
      frenado_motivo: activo ? null : "muchos rebotes",
      frenado_at: null,
      tope_diario: 50,
      enviadas: 400,
      enviadas_24h: 50,
      pendientes: 7000,
      bajas: 3,
      rebotes: 2,
      quejas: 0,
      se_sumaron: 12,
    });
    const datos = { ...respuesta(30), invitaciones: invitaciones(false) };
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    const { container, unmount } = renderPage();
    const frenada = await screen.findByText("en pausa");
    const detalle = () => container.querySelector("details.est-detalle") as HTMLElement;
    expect(detalle().contains(frenada)).toBe(false);
    expect(frenada.closest("p")).toHaveTextContent("Invitación a clientes de la tienda: en pausa. Motivo: muchos rebotes.");
    expect(screen.getAllByText(/Invitación a clientes de la tienda/)).toHaveLength(1);
    expect(detalle().contains(screen.getByText("Invitaciones enviadas"))).toBe(true);
    unmount();

    vi.mocked(supabase.rpc).mockResolvedValue({ data: { ...respuesta(30), invitaciones: invitaciones(true) }, error: null } as never);
    const segunda = renderPage();
    const andando = await screen.findByText("mandándose");
    expect(screen.getAllByText(/Invitación a clientes de la tienda/)).toHaveLength(1);
    expect((segunda.container.querySelector("details.est-detalle") as HTMLElement).contains(andando)).toBe(true);
  });

  it("si nadie se sumó todavía, ese grupo lo dice en vez de quedar vacío", async () => {
    const datos = respuesta(30);
    datos.visitas.embudo.origenes = [];
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    renderPage();
    const grupo = await screen.findByRole("region", { name: "De dónde llegaron los que se sumaron" });
    expect(within(grupo).getByText("Todavía nadie se sumó desde que se miden las visitas.")).toBeInTheDocument();
    expect(within(grupo).queryByRole("listitem")).toBeNull();
    expect(grupo.querySelector(".est-tile")).toBeNull();
  });

  it("cada día del gráfico se puede leer con el teclado y como tabla", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    renderPage();
    await screen.findByText("Visitantes por día");
    expect(
      screen.getByRole("listitem", { name: /vie 25\/12: 12 visitantes, 8 vieron los trabajos, 3 con su cuenta, 70 páginas vistas/ })
    ).toBeInTheDocument();
    expect(screen.getAllByText("Ver los números").length).toBeGreaterThan(0);
  });
});

/** Lo que devuelve admin_visitantes() (supabase/estadisticas-hoy.sql). */
function quienes(dias: number, extra: { totalVisitantes?: number; totalMiembros?: number } = {}) {
  const filas = [
    {
      // 13:32 UTC = 10:32 en la Argentina.
      primera: "2026-12-25T13:32:00+00:00",
      ultima: "2026-12-25T13:50:00+00:00",
      veces: 1,
      paginas: 5,
      perfiles: 2,
      vio_trabajos: true,
      solo_portada: false,
      con_cuenta: false,
      cuenta_nueva: false,
      intento: true,
      abrio_registro: true,
      dispositivo: "celular",
      origen: "instagram",
    },
    {
      primera: "2026-12-25T12:05:00+00:00",
      ultima: "2026-12-25T12:06:00+00:00",
      veces: 1,
      paginas: 1,
      perfiles: 0,
      vio_trabajos: false,
      solo_portada: true,
      con_cuenta: false,
      cuenta_nueva: false,
      intento: false,
      abrio_registro: false,
      dispositivo: "compu",
      origen: "directo",
    },
    {
      // Con varios días, el día anterior (para ver la fecha en el renglón).
      primera: dias === 1 ? "2026-12-25T10:10:00+00:00" : "2026-12-24T23:10:00+00:00",
      ultima: "2026-12-25T11:00:00+00:00",
      veces: 2,
      paginas: 7,
      perfiles: 0,
      vio_trabajos: true,
      solo_portada: false,
      con_cuenta: true,
      cuenta_nueva: false,
      intento: false,
      abrio_registro: false,
      dispositivo: null,
      origen: "whatsapp",
    },
    {
      primera: dias === 1 ? "2026-12-25T04:15:00+00:00" : "2026-12-24T20:00:00+00:00",
      ultima: dias === 1 ? "2026-12-25T04:30:00+00:00" : "2026-12-24T20:30:00+00:00",
      veces: 1,
      paginas: 2,
      perfiles: 0,
      vio_trabajos: false,
      solo_portada: false,
      con_cuenta: true,
      cuenta_nueva: true,
      intento: false,
      abrio_registro: true,
      dispositivo: "tablet",
      origen: null,
    },
  ];
  const miembros = [
    { id: "m1", nombre: "beto", apellido: "álvarez", ultima_actividad: "2026-12-25T14:01:00+00:00" },
    { id: "m2", nombre: "carla", apellido: "de la cruz", ultima_actividad: dias === 1 ? "2026-12-25T11:15:00+00:00" : "2026-12-24T22:15:00+00:00" },
  ];
  return {
    generado_at: "2026-12-25T22:00:00+00:00",
    dias,
    desde: dias === 1 ? "2026-12-25" : "2026-12-19",
    hasta: "2026-12-25",
    tope: 300,
    visitantes: { total: extra.totalVisitantes ?? filas.length, filas },
    miembros: { total: extra.totalMiembros ?? miembros.length, filas: miembros },
  };
}

function conLista(opciones: { estadisticas?: (dias: number) => unknown; lista?: (dias: number) => unknown; errorLista?: string } = {}) {
  vi.mocked(supabase.rpc).mockImplementation(((fn: string, args: { p_dias: number }) => {
    if (fn === "admin_visitantes") {
      if (opciones.errorLista) return Promise.resolve({ data: null, error: { message: opciones.errorLista } });
      return Promise.resolve({ data: (opciones.lista ?? quienes)(args.p_dias), error: null });
    }
    return Promise.resolve({ data: (opciones.estadisticas ?? respuesta)(args.p_dias), error: null });
  }) as never);
}

describe("HQ Metales > Estadísticas: \"Hoy\" de entrada (pedido de Alan, 31/12/2026)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("arranca en Hoy: pide 1 día, y todos los recuadros son del mismo día", async () => {
    conLista();
    const { container } = renderPage();
    expect(await screen.findByRole("heading", { name: "Visitas de hoy (vie 25/12)" })).toBeInTheDocument();
    expect(supabase.rpc).toHaveBeenCalledWith("admin_estadisticas", { p_dias: 1 });
    expect(screen.getByRole("button", { name: "Hoy" })).toHaveAttribute("aria-pressed", "true");
    const tile = (etiqueta: string) => screen.getByText(etiqueta, { exact: true }).closest(".est-tile") as HTMLElement;
    expect(tile("Vieron los trabajos")).toHaveTextContent("70Vieron los trabajosde 120 que entraronVer quiénes");
    expect(tile("Se fueron sin mirar")).toHaveTextContent("45Se fueron sin mirarsolo vieron la portadaVer quiénes");
    expect(tile("Con su cuenta")).toHaveTextContent("30Con su cuenta90 sin registroVer quiénes");
    expect(tile("Páginas vistas")).toHaveTextContent("900Páginas vistasentre todos");
    // Ya no hay un "hoy" aparte de un "período": eso era lo que confundía.
    for (const viejo of ["Visitantes hoy", "Visitantes en el período", "Entraron con su cuenta"]) {
      expect(screen.queryByText(viejo), viejo).not.toBeInTheDocument();
    }
    // Con un solo día no hay gráfico por día.
    expect(screen.queryByText("Visitantes por día")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".est-chart")).toHaveLength(0);
    // 120 − 70 − 45 = 5 fueron directo a otra sección con su cuenta.
    expect(
      screen.getByText(
        "Otros 5 entraron con su cuenta directo a otra sección, sin pasar por los trabajos (por ejemplo, a completar su perfil o a ver sus mensajes)."
      )
    ).toBeInTheDocument();
    // Las visitas se miden desde antes de hoy: no hace falta aclararlo.
    expect(screen.queryByText(/Las visitas se miden desde/)).not.toBeInTheDocument();
    // La lista no se pide hasta que se toca un recuadro.
    expect(supabase.rpc).not.toHaveBeenCalledWith("admin_visitantes", expect.anything());
  });

  it("si suman justo el total, no hay renglón de \"otros\"", async () => {
    conLista({
      estadisticas: (d) => {
        const r = respuesta(d);
        r.visitas.solo_portada = 50;
        return r;
      },
    });
    renderPage();
    await screen.findByText("Vieron los trabajos");
    expect(screen.queryByText(/directo a otra sección/)).not.toBeInTheDocument();
  });

  it("con varios días: el título dice desde cuándo y vuelve el gráfico", async () => {
    conLista();
    renderPage();
    await screen.findByText("Vieron los trabajos");
    await userEvent.click(screen.getByRole("button", { name: "7 días" }));
    expect(await screen.findByRole("heading", { name: "Visitas del sáb 19/12 al vie 25/12" })).toBeInTheDocument();
    expect(screen.getByText("Visitantes por día")).toBeInTheDocument();
  });

  it("si el período empieza antes de que se midieran las visitas, lo aclara", async () => {
    conLista({
      estadisticas: (d) => {
        const r = respuesta(d);
        r.visitas.medicion_desde = "2026-12-22";
        return r;
      },
    });
    renderPage();
    await screen.findByText("Vieron los trabajos");
    // Hoy (25/12) es después del 22/12: no hace falta.
    expect(screen.queryByText(/Las visitas se miden desde/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "7 días" }));
    expect(await screen.findByText("Las visitas se miden desde el mar 22/12: antes de ese día no hay datos.")).toBeInTheDocument();
  });

  it("si la base todavía tiene la función de antes, avisa qué falta correr y \"De dónde llegan\" sigue como antes", async () => {
    conLista({
      estadisticas: (d) => {
        const r = respuesta(d) as Record<string, unknown> & ReturnType<typeof respuesta>;
        const { vieron_trabajos: _a, solo_portada: _b, origenes_personas: _c, medicion_desde: _d, ...viejo } = r.visitas;
        void _a;
        void _b;
        void _c;
        void _d;
        return { ...r, visitas: viejo };
      },
    });
    renderPage();
    const aviso = await screen.findByText(/Falta correr/);
    expect(aviso.closest("p")).toHaveTextContent(
      "Falta correr supabase/estadisticas-hoy.sql en Supabase: hasta entonces “Vieron los trabajos” y “Se fueron sin mirar” aparecen en cero."
    );
    const grupo = screen.getByRole("region", { name: "De dónde llegan" });
    expect(within(grupo).getByText("Instagram").closest(".est-tile")).toHaveTextContent("80Instagram53% de las visitas");
    expect(screen.queryByText(/directo a otra sección/)).not.toBeInTheDocument();
  });
});

describe("HQ Metales > Estadísticas: quiénes entraron", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("al tocar \"Vieron los trabajos\" se abre la lista ya filtrada, sin nombres, con todo lo que se sabe de cada uno", async () => {
    conLista();
    renderPage();
    const recuadro = (await screen.findByText("Vieron los trabajos")).closest("button") as HTMLElement;
    expect(recuadro).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(recuadro);
    expect(supabase.rpc).toHaveBeenCalledWith("admin_visitantes", { p_dias: 1 });
    const lista = await screen.findByRole("region", { name: "Quiénes entraron hoy" });
    expect(recuadro).toHaveAttribute("aria-expanded", "true");
    expect(recuadro).toHaveAttribute("aria-controls", lista.id);
    expect(recuadro).toHaveTextContent("Ocultar la lista");
    expect(within(lista).getByRole("button", { name: "Vieron los trabajos 2" })).toHaveAttribute("aria-pressed", "true");
    expect(within(lista).getByRole("button", { name: "Todos 4" })).toHaveAttribute("aria-pressed", "false");
    expect(within(lista).getByRole("button", { name: "Se fueron sin mirar 1" })).toBeInTheDocument();
    expect(within(lista).getByRole("button", { name: "Con su cuenta 2" })).toBeInTheDocument();

    const renglones = within(lista).getAllByRole("listitem").filter((li) => li.classList.contains("est-visitante"));
    expect(renglones.map((r) => r.textContent)).toEqual([
      "10:32Sin registroCelular · desde Instagram · 5 páginasVio los trabajos · miró 2 perfiles · quiso dar me gusta, guardar o escribir · abrió el registro",
      // Sin aparato anotado: no se inventa.
      "07:10Con su cuentadesde WhatsApp · 7 páginasVio los trabajos · entró 2 veces",
    ]);
    expect(within(lista).getByText(/Sin nombres: el registro de visitas no guarda la cuenta de nadie/)).toBeInTheDocument();
  });

  it("los filtros cambian la lista; \"Todos\" muestra a todos, también la cuenta nueva", async () => {
    conLista();
    renderPage();
    await userEvent.click((await screen.findByText("Se fueron sin mirar")).closest("button") as HTMLElement);
    const lista = await screen.findByRole("region", { name: "Quiénes entraron hoy" });
    const renglones = () => within(lista).getAllByRole("listitem").filter((li) => li.classList.contains("est-visitante"));
    expect(renglones().map((r) => r.textContent)).toEqual(["09:05Sin registroComputadora · directo o sin dato · 1 páginaSolo vio la portada"]);
    await userEvent.click(within(lista).getByRole("button", { name: "Todos 4" }));
    expect(renglones()).toHaveLength(4);
    expect(renglones()[3]).toHaveTextContent("01:15Cuenta nuevaTablet · 2 páginasFue a otra sección");
    // Ya tiene cuenta: "abrió el registro" no suma nada.
    expect(renglones()[3]).not.toHaveTextContent("abrió el registro");
    await userEvent.click(within(lista).getByRole("button", { name: "Con su cuenta 2" }));
    expect(renglones().map((r) => r.querySelector(".est-quien")?.textContent)).toEqual(["Con su cuenta", "Cuenta nueva"]);
  });

  it("los miembros que se conectaron van aparte, con nombre y hora de su última conexión", async () => {
    conLista();
    renderPage();
    await userEvent.click((await screen.findByText("Con su cuenta", { exact: true })).closest("button") as HTMLElement);
    const miembros = await screen.findByRole("region", { name: "Miembros que se conectaron hoy (2)" });
    expect(within(miembros).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Beto Álvarez11:01", "Carla De La Cruz08:15"]);
    expect(within(miembros).getByText(/No incluye al equipo de HQ Metales/)).toBeInTheDocument();
  });

  it("con varios días, cada renglón dice también qué día", async () => {
    conLista();
    renderPage();
    await screen.findByText("Vieron los trabajos");
    await userEvent.click(screen.getByRole("button", { name: "7 días" }));
    await screen.findByRole("heading", { name: "Visitas del sáb 19/12 al vie 25/12" });
    await userEvent.click(screen.getByText("Vieron los trabajos").closest("button") as HTMLElement);
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_visitantes", { p_dias: 7 });
    const lista = await screen.findByRole("region", { name: "Quiénes entraron en el período" });
    const horas = [...lista.querySelectorAll(".est-visitante-hora")].map((h) => h.textContent);
    expect(horas).toEqual(["vie 25/12, 10:32", "jue 24/12, 20:10"]);
    expect(within(lista).getByRole("region", { name: "Miembros que se conectaron en el período (2)" })).toHaveTextContent(
      "Carla De La Cruzjue 24/12, 19:15"
    );
  });

  it("se cierra con el mismo recuadro o con \"Cerrar\"; otro recuadro cambia el filtro sin cerrarla", async () => {
    conLista();
    renderPage();
    const vieron = (await screen.findByText("Vieron los trabajos")).closest("button") as HTMLElement;
    const portada = screen.getByText("Se fueron sin mirar").closest("button") as HTMLElement;
    await userEvent.click(vieron);
    const lista = await screen.findByRole("region", { name: "Quiénes entraron hoy" });
    await userEvent.click(portada);
    expect(within(lista).getByRole("button", { name: "Se fueron sin mirar 1" })).toHaveAttribute("aria-pressed", "true");
    expect(vieron).toHaveAttribute("aria-expanded", "false");
    expect(portada).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(portada);
    expect(screen.queryByRole("region", { name: "Quiénes entraron hoy" })).not.toBeInTheDocument();
    await userEvent.click(vieron);
    await userEvent.click(await screen.findByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("region", { name: "Quiénes entraron hoy" })).not.toBeInTheDocument();
    // Páginas vistas no abre nada.
    expect(screen.getByText("Páginas vistas").closest("button")).toBeNull();
  });

  it("si hay más de 300, dice que muestra los más recientes; sin nadie, lo dice en vez de quedar vacío", async () => {
    conLista({ lista: (d) => quienes(d, { totalVisitantes: 512, totalMiembros: 2 }) });
    const { unmount } = renderPage();
    await userEvent.click((await screen.findByText("Vieron los trabajos")).closest("button") as HTMLElement);
    expect(await screen.findByText("Se muestran los 4 que entraron más recientemente, de 512.")).toBeInTheDocument();
    unmount();

    conLista({
      lista: (d) => ({ ...quienes(d), visitantes: { total: 0, filas: [] }, miembros: { total: 0, filas: [] } }),
    });
    renderPage();
    await userEvent.click((await screen.findByText("Se fueron sin mirar")).closest("button") as HTMLElement);
    expect(await screen.findByText("Nadie se fue sin mirar hoy.")).toBeInTheDocument();
    expect(screen.getByText("Ningún miembro se conectó hoy.")).toBeInTheDocument();
  });

  it("con muchos visitantes muestra de a 50, con un botón para ver más; al cambiar de filtro vuelve a los primeros", async () => {
    conLista({
      lista: (d) => {
        const base = quienes(d);
        const una = base.visitantes.filas[0];
        const filas = Array.from({ length: 120 }, (_, i) => ({
          ...una,
          primera: new Date(Date.UTC(2026, 11, 25, 23, 0) - i * 60_000).toISOString(),
          con_cuenta: i % 2 === 0,
        }));
        return { ...base, visitantes: { total: 120, filas } };
      },
    });
    renderPage();
    await userEvent.click((await screen.findByText("Vieron los trabajos")).closest("button") as HTMLElement);
    const lista = await screen.findByRole("region", { name: "Quiénes entraron hoy" });
    const cuantosRenglones = () => lista.querySelectorAll(".est-visitante").length;
    expect(cuantosRenglones()).toBe(50);
    await userEvent.click(within(lista).getByRole("button", { name: "Ver 50 más (quedan 70)" }));
    expect(cuantosRenglones()).toBe(100);
    await userEvent.click(within(lista).getByRole("button", { name: "Ver 20 más (quedan 20)" }));
    expect(cuantosRenglones()).toBe(120);
    expect(within(lista).queryByRole("button", { name: /más \(quedan/ })).not.toBeInTheDocument();
    await userEvent.click(within(lista).getByRole("button", { name: "Con su cuenta 60" }));
    expect(cuantosRenglones()).toBe(50);
    expect(within(lista).getByRole("button", { name: "Ver 10 más (quedan 10)" })).toBeInTheDocument();
  });

  it("si falta correr el SQL nuevo, la lista lo dice", async () => {
    conLista({ errorLista: "Could not find the function public.admin_visitantes" });
    renderPage();
    await userEvent.click((await screen.findByText("Vieron los trabajos")).closest("button") as HTMLElement);
    expect(await screen.findByText(/No se pudo cargar la lista/)).toHaveTextContent(
      "falta correr supabase/estadisticas-hoy.sql en Supabase"
    );
  });
});
