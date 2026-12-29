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
    desde: "2026-12-19",
    hasta: "2026-12-25",
    visitas: {
      personas: 120,
      con_sesion: 30,
      sesiones: 150,
      vistas: 900,
      hoy: { personas: 12, con_sesion: 3, vistas: 70 },
      serie: [
        { dia: "2026-12-24", personas: 10, con_sesion: 2, vistas: 50 },
        { dia: "2026-12-25", personas: 12, con_sesion: 3, vistas: 70 },
      ],
      tope_diario: 5000,
      dias_tope: [] as string[],
      origenes: [
        { origen: "instagram", sesiones: 80 },
        { origen: "directo", sesiones: 70 },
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

  it("pide 30 días por defecto y muestra los números que devuelve la base", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: respuesta(30), error: null } as never);
    renderPage();
    expect(await screen.findByText("Visitantes en el período")).toBeInTheDocument();
    expect(supabase.rpc).toHaveBeenCalledWith("admin_estadisticas", { p_dias: 30 });
    const tile = screen.getByText("Visitantes en el período").closest(".est-tile") as HTMLElement;
    expect(within(tile).getByText("120")).toBeInTheDocument();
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
    await screen.findByText("Visitantes en el período");
    await userEvent.click(screen.getByRole("button", { name: "Últimos 7 días" }));
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_estadisticas", { p_dias: 7 });
    expect(screen.getByRole("button", { name: "Últimos 7 días" })).toHaveAttribute("aria-pressed", "true");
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
    // De dónde llegan: 80 y 70 visitas de 150.
    expect(recuadro("De dónde llegan", "Instagram")).toHaveTextContent("80Instagram53% de las visitas");
    expect(recuadro("De dónde llegan", "Directo o sin dato")).toHaveTextContent("70Directo o sin dato47% de las visitas");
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
      "Visitantes hoy",
      "Visitantes en el período",
      "Entraron con su cuenta",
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

  it("un número 1 va con la palabra en singular: \"1 visita\", \"1 página vista\"", async () => {
    const datos = respuesta(30);
    datos.visitas.sesiones = 1;
    datos.visitas.hoy.vistas = 1;
    vi.mocked(supabase.rpc).mockResolvedValue({ data: datos, error: null } as never);
    const { container } = renderPage();
    await screen.findByText("Visitantes hoy");
    const nota = (etiqueta: string) =>
      [...container.querySelectorAll(".est-tile")].find((t) => t.querySelector("span")?.textContent === etiqueta);
    expect(nota("Páginas vistas")).toHaveTextContent(/1 visita$/);
    expect(nota("Visitantes hoy")).toHaveTextContent(/1 página vista$/);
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
    expect(screen.getByRole("listitem", { name: /vie 25\/12: 12 visitantes, 3 con su cuenta, 70 páginas vistas/ })).toBeInTheDocument();
    expect(screen.getAllByText("Ver los números").length).toBeGreaterThan(0);
  });
});
