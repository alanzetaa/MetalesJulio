// Edge Function de Supabase: avisos por mail de "Contactá a un administrador"
// (ver reglas.md).
//   - Cuando un miembro le escribe al administrador, avisa a info@metalesjulio.com.ar
//     y a las casillas del secret AVISO_CONSULTAS_COPIA (ver CASILLA_HQ abajo).
//   - Cuando HQ Metales le contesta, le avisa a esa persona, igual que con un
//     mensaje nuevo (y respeta "Avisarme por mail cuando reciba un mensaje"
//     de Mi perfil).
//
// Se dispara desde un trigger de "insert" sobre public.consultas_admin, que
// arma supabase/contacto-administrador.sql copiando el de las denuncias.
//
// Cómo desplegarla: Supabase Dashboard > Edge Functions > "New function", con
// el nombre notificar-consulta, pegar este archivo tal cual (no hace falta la
// CLI de Supabase ni Node). Usa el mismo secret RESEND_API_KEY que ya cargan
// las otras funciones (no hace falta cargarlo de nuevo). SUPABASE_URL y
// SUPABASE_SERVICE_ROLE_KEY ya los inyecta Supabase automáticamente. Para que
// el aviso también le llegue a otras casillas además de info@, cargar el secret
// AVISO_CONSULTAS_COPIA (Edge Functions > Secrets) con las casillas separadas
// por coma.
// Desde el 28/12/2026 (v2, "Avisos por mail blindados" en reglas.md): ANTES
// de desplegar esta versión hay que correr supabase/blindar-avisos.sql
// (agrega la columna avisado_at; sin ella esta función no manda nada).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE_URL = "https://metalesjulio.vercel.app/";
const FROM_EMAIL = "Comunidad Metales Julio <notificaciones@comunidadmetalesjulio.com.ar>";
// Quién recibe el aviso de cada consulta nueva (pedido de Alan, 28/12/2026):
// info@metalesjulio.com.ar siempre, más las casillas cargadas en el secret
// AVISO_CONSULTAS_COPIA (separadas por coma). Esas van en un secret y no acá
// porque este código es público. NO se avisa a los súper admins por su cuenta
// (las denuncias, en cambio, siguen yendo a ellos: eso no cambia).
const CASILLA_HQ = "info@metalesjulio.com.ar";
const COPIAS = (Deno.env.get("AVISO_CONSULTAS_COPIA") || "")
  .split(",")
  .map((s) => s.trim())
  .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

// Para no gastar el cupo de mails de Resend (lo comparten todos los avisos y
// las invitaciones):
//   - A HQ se le avisa de una consulta nueva. Si la persona sigue escribiendo
//     antes de que HQ le conteste, no se manda otro mail (HQ ya sabe que tiene
//     algo para responder), salvo que hayan pasado 24 horas.
//   - A la persona se le avisa de una respuesta; si HQ le manda varias seguidas
//     (dentro de 15 minutos), va un solo mail.
const HORAS_CONSULTA = 24;
const MINUTOS_RESPUESTA = 15;
const LARGO_MAXIMO_EN_MAIL = 1000;
// Solo se avisa de consultas guardadas hace menos de esto (ver Deno.serve).
const MINUTOS_VIGENCIA = 15;
const VERSION = "notificar-consulta v2 (blindada)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Consulta = {
  id: string;
  usuario_id: string;
  de_admin: boolean;
  cuerpo: string;
  foto_paths: string[] | null;
  created_at: string;
};

function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function capitalizar(texto: string | null | undefined): string {
  return String(texto ?? "")
    .trim()
    .toLowerCase()
    .replace(/(^|\s|-)([a-zá-úñ])/g, (_, sep: string, letra: string) => sep + letra.toUpperCase());
}

async function mandarMail(to: string, subject: string, html: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html }),
  });
  return { email: to, ok: res.ok, detalle: res.ok ? null : await res.text() };
}

// deno-lint-ignore no-explicit-any
type Admin = any;

async function avisarAHQ(admin: Admin, consulta: Consulta): Promise<Response> {
  const creada = new Date(consulta.created_at).getTime();
  let corte = new Date(creada - HORAS_CONSULTA * 60 * 60 * 1000);

  const { data: ultimaRespuesta } = await admin
    .from("consultas_admin")
    .select("created_at")
    .eq("usuario_id", consulta.usuario_id)
    .eq("de_admin", true)
    .lt("created_at", consulta.created_at)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (ultimaRespuesta && new Date(ultimaRespuesta.created_at).getTime() > corte.getTime()) {
    corte = new Date(ultimaRespuesta.created_at);
  }

  const { count: anteriores } = await admin
    .from("consultas_admin")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", consulta.usuario_id)
    .eq("de_admin", false)
    .neq("id", consulta.id)
    .gt("created_at", corte.toISOString())
    .lte("created_at", consulta.created_at);

  if ((anteriores ?? 0) > 0) {
    return new Response("ya se avisó de esta consulta", { status: 200 });
  }

  const { data: perfil } = await admin
    .from("profiles")
    .select("nombre, apellido")
    .eq("id", consulta.usuario_id)
    .maybeSingle();

  // info@ va siempre; si una casilla se repite, recibe un solo mail.
  const emails: string[] = [];
  for (const email of [CASILLA_HQ, ...COPIAS]) {
    if (!emails.some((e) => e.toLowerCase() === email.toLowerCase())) emails.push(email);
  }

  const nombre = [capitalizar(perfil?.nombre), capitalizar(perfil?.apellido)].filter(Boolean).join(" ") || "Alguien de la comunidad";
  const cuerpo = consulta.cuerpo.length > LARGO_MAXIMO_EN_MAIL
    ? consulta.cuerpo.slice(0, LARGO_MAXIMO_EN_MAIL) + "…"
    : consulta.cuerpo;
  const fotos = (consulta.foto_paths ?? []).length;

  const html = `
    <p style="background:#e8f1f8;color:#0e4a6e;font-weight:700;padding:10px 14px;border-radius:6px;margin:0 0 14px;">
      📩 Llegó una consulta para el administrador
    </p>
    <p><strong>${escapeHtml(nombre)}</strong> le escribió al administrador en la Comunidad Metales Julio:</p>
    <p style="color:#555;white-space:pre-wrap;">"${escapeHtml(cuerpo)}"</p>
    ${fotos > 0 ? `<p>${fotos === 1 ? "Mandó 1 foto (se ve en HQ Metales)." : `Mandó ${fotos} fotos (se ven en HQ Metales).`}</p>` : ""}
    <p><a href="${SITE_URL}" style="color:#b3986a;">Entrá a HQ Metales para responder</a> (en "Mensajes de la comunidad").</p>
  `;

  // Un pedido a Resend por cada admin, igual que en notificar-denuncia: si
  // una casilla falla, no frena a las demás.
  const resultados = await Promise.all(
    emails.map((email: string) => mandarMail(email, `📩 CONSULTA en Comunidad Metales Julio — ${nombre}`, html))
  );
  const fallidos = resultados.filter((r) => !r.ok);
  if (fallidos.length > 0) {
    console.error("Fallaron algunos avisos de consulta:", JSON.stringify(fallidos));
  }
  return new Response(JSON.stringify({ enviados: resultados.length - fallidos.length, fallidos: fallidos.length }), { status: 200 });
}

async function avisarAlMiembro(admin: Admin, consulta: Consulta): Promise<Response> {
  const [{ data: usuario }, { data: perfil }] = await Promise.all([
    admin.auth.admin.getUserById(consulta.usuario_id),
    admin.from("profiles").select("notificar_mensajes").eq("id", consulta.usuario_id).maybeSingle(),
  ]);

  if (perfil?.notificar_mensajes === false) {
    return new Response("la persona desactivó los avisos por mail", { status: 200 });
  }
  const email = usuario?.user?.email;
  if (!email) {
    return new Response("sin email de la persona", { status: 200 });
  }

  const desde = new Date(new Date(consulta.created_at).getTime() - MINUTOS_RESPUESTA * 60 * 1000).toISOString();
  const { count: recientes } = await admin
    .from("consultas_admin")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", consulta.usuario_id)
    .eq("de_admin", true)
    .neq("id", consulta.id)
    .gte("created_at", desde)
    .lte("created_at", consulta.created_at);

  if ((recientes ?? 0) > 0) {
    return new Response("ya se le avisó hace poco", { status: 200 });
  }

  const html = `
    <p>El equipo de la Comunidad Metales Julio respondió tu consulta.</p>
    <p><a href="${SITE_URL}" style="color:#b3986a;">Entrá a la comunidad para leer la respuesta</a> (en Mensajes).</p>
  `;
  const r = await mandarMail(email, "Respondieron tu consulta en Comunidad Metales Julio", html);
  if (!r.ok) {
    return new Response("error al mandar el mail: " + r.detalle, { status: 500 });
  }
  return new Response("ok", { status: 200 });
}

Deno.serve(async (req) => {
  let payload;
  try {
    payload = await req.json();
  } catch {
    return new Response("ignorado", { status: 200 });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Para comprobar desde afuera qué versión quedó desplegada y si ya existe
  // la columna avisado_at, sin mandar ningún mail.
  if (payload?.type === "PING") {
    const { error } = await admin.from("consultas_admin").select("avisado_at").limit(1);
    return new Response(`${VERSION} · columna avisado_at: ${error ? "FALTA" : "ok"}`, { status: 200 });
  }

  if (payload?.type !== "INSERT" || payload?.table !== "consultas_admin" || typeof payload?.record?.id !== "string" || !UUID.test(payload.record.id)) {
    return new Response("ignorado", { status: 200 });
  }

  // La función queda con "Verify JWT" apagado, igual que notificar-denuncia:
  // cualquiera que conozca su dirección le puede mandar un pedido (y aunque
  // estuviera prendido, la clave pública del sitio alcanza). Por eso no se usa
  // nada de lo que llega en el pedido salvo el id: la consulta se vuelve a leer
  // de la base, y si no existe, no es de los últimos minutos (el aviso sale
  // apenas se guarda) o ya se avisó (avisado_at), no se manda nada.
  const { data: consulta, error: errorLectura } = await admin
    .from("consultas_admin")
    .select("id, usuario_id, de_admin, cuerpo, foto_paths, created_at, avisado_at")
    .eq("id", payload.record.id)
    .maybeSingle();
  if (errorLectura) {
    console.error("No se pudo leer la consulta:", errorLectura.message);
    return new Response("error al leer la consulta", { status: 500 });
  }
  if (!consulta) {
    return new Response("ignorado", { status: 200 });
  }
  if (consulta.avisado_at) {
    return new Response("ignorado: ya se avisó", { status: 200 });
  }
  const edad = Date.now() - new Date(consulta.created_at).getTime();
  if (!(edad < MINUTOS_VIGENCIA * 60 * 1000)) {
    return new Response("ignorado: consulta vieja", { status: 200 });
  }

  // Se marca ANTES de seguir, y solo si nadie la marcó todavía: si llega dos
  // veces el mismo id (o alguien repite el pedido a mano), uno solo sigue.
  // Queda marcada aunque después no se mande el mail (por las reglas de abajo
  // para no repetir avisos): "avisado_at" quiere decir "ya se resolvió".
  const { data: marcada, error: errorMarca } = await admin
    .from("consultas_admin")
    .update({ avisado_at: new Date().toISOString() })
    .eq("id", consulta.id)
    .is("avisado_at", null)
    .select("id");
  if (errorMarca) {
    console.error("No se pudo marcar la consulta como avisada:", errorMarca.message);
    return new Response("error al marcar la consulta", { status: 500 });
  }
  if (!marcada || marcada.length === 0) {
    return new Response("ignorado: ya se avisó", { status: 200 });
  }

  return consulta.de_admin
    ? await avisarAlMiembro(admin, consulta as Consulta)
    : await avisarAHQ(admin, consulta as Consulta);
});
