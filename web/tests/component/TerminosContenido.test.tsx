import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TerminosContenido } from "../../src/components/perfil/TerminosContenido";

const PARRAFOS_SECCION_4 = [
  "Al registrarte nos das tu nombre, apellido, DNI, email y ciudad y, si querés, tu CUIT, tu celular y tu dirección. Pedimos el DNI para que cada persona tenga una sola cuenta. Tu DNI, tu CUIT, el email de tu cuenta, tu celular y tu dirección no se muestran en la comunidad: solo los ve el equipo que administra la plataforma. Mientras escribís tu dirección, la buscamos en OpenStreetMap para sugerirte opciones.",
  "La comunidad es abierta: cualquier persona que entre al sitio, tenga cuenta o no, puede ver tu nombre con la inicial de tu apellido, tu ciudad y provincia, la descripción de tu perfil y tus publicaciones con sus fotos. Por eso, no escribas teléfonos, emails ni direcciones en esos textos. El contacto entre miembros se hace exclusivamente por la mensajería privada de la plataforma, y para escribir o publicar hay que tener una cuenta con el perfil completo.",
  "El equipo que administra la plataforma tiene acceso a todos los mensajes y puede leerlos, por ejemplo para revisar denuncias, problemas técnicos o usos indebidos. También ve cuándo fue tu última conexión, y puede entrar a tu cuenta para esas mismas revisiones: cuando lo hace, queda registrado quién lo hizo y cuándo.",
  "Para saber cuánta gente visita el sitio, tu navegador guarda un código elegido al azar (no es tu nombre ni tu email) y anotamos qué páginas y qué perfiles se miran, cuándo alguien inicia sesión o abre el formulario para registrarse, si alguien intenta dar me gusta, guardar o escribir sin cuenta, desde qué tipo de aparato y desde dónde llegó (por ejemplo, desde Instagram). Este registro no guarda tu IP ni tu cuenta. Es solo para estadísticas internas y se borra a los 120 días. Los servicios que alojan el sitio registran la IP por seguridad, como en cualquier página.",
  "Tus datos son utilizados exclusivamente por Comunidad Metales Julio, únicamente para el funcionamiento de la plataforma: administrar tu cuenta, mostrar tu perfil y tus publicaciones, permitir que otros miembros te contacten a través de la mensajería interna, medir cuánta gente visita el sitio y comunicarnos con vos cuando sea necesario (por ejemplo, avisos sobre tu cuenta o tus publicaciones, novedades relevantes de la comunidad, o soporte ante un problema o un reporte). No vendemos ni alquilamos tus datos, y no los compartimos con terceros, salvo con los servicios que hacen funcionar el sitio —alojamiento, estadísticas de visitas y medición de velocidad (Vercel), base de datos (Supabase), envío de mails (Resend), sugerencia de direcciones (OpenStreetMap), tipografías (Google Fonts), banderas de países (flagcdn) e inicio de sesión con Google si lo elegís— o cuando una autoridad competente lo exija por ley. Algunos de estos servicios tienen servidores fuera de la Argentina. Podés pedir en cualquier momento que corrijamos o eliminemos tus datos escribiéndonos por los medios de contacto de la plataforma.",
];

const NEGRITAS_SECCION_4 = [
  "Tu DNI, tu CUIT, el email de tu cuenta, tu celular y tu dirección no se muestran en la comunidad",
  "La comunidad es abierta",
  "exclusivamente por Comunidad Metales Julio",
  "No vendemos ni alquilamos tus datos, y no los compartimos con terceros",
];

const limpio = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

/** Los elementos entre el título de la sección 4 y el de la 5. */
function seccion4(): Element[] {
  const titulo = screen.getByRole("heading", { name: "4. Tus datos" });
  const elementos: Element[] = [];
  for (let el = titulo.nextElementSibling; el && el.tagName !== "H4"; el = el.nextElementSibling) elementos.push(el);
  return elementos;
}

describe("Términos y Condiciones, sección 4 (Tus datos)", () => {
  it("tiene exactamente los cinco párrafos vigentes, en orden", () => {
    render(<TerminosContenido />);
    const elementos = seccion4();
    expect(elementos.every((el) => el.tagName === "P")).toBe(true);
    expect(elementos.map((el) => limpio(el.textContent))).toEqual(PARRAFOS_SECCION_4);
  });

  it("marca en negrita lo importante", () => {
    render(<TerminosContenido />);
    const negritas = seccion4().flatMap((p) => [...p.querySelectorAll("strong")].map((s) => limpio(s.textContent)));
    expect(negritas).toEqual(NEGRITAS_SECCION_4);
  });

  it("no cambia la línea de versión ni las otras secciones", () => {
    render(<TerminosContenido />);
    expect(screen.getByText("Última actualización: diciembre de 2026")).toBeInTheDocument();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "1. Qué es esta plataforma",
      "2. No somos parte de ninguna transacción",
      "3. Sin responsabilidad por lo que ocurra entre miembros",
      "4. Tus datos",
      "5. Tu responsabilidad como miembro",
      "6. Moderación",
      "7. Cambios en estos términos",
    ]);
  });
});
