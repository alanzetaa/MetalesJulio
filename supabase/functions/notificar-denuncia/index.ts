// Edge Function de Supabase: avisa por mail a TODOS los súper admins cuando
// alguien denuncia a otro miembro en la Comunidad Metales Julio.
//
// Se dispara desde un Database Webhook (Dashboard > Database > Webhooks) con
// evento "insert" sobre la tabla public.denuncias.
//
// Cómo desplegarla: Supabase Dashboard > Edge Functions > notificar-denuncia
// > Code, reemplazar todo por este archivo tal cual y "Deploy" (no hace falta
// la CLI de Supabase ni Node). Usa el mismo secret RESEND_API_KEY que ya
// carga notificar-mensaje. SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los
// inyecta Supabase automáticamente en cualquier Edge Function.
// ANTES de desplegar esta versión hay que correr supabase/blindar-avisos.sql
// (agrega la columna avisado_at; sin ella esta función no manda nada).
//
// El dominio comunidadmetalesjulio.com.ar ya está verificado en Resend
// (DNS delegado a Cloudflare, ver reglas.md) -- FROM_EMAIL puede mandarle a
// cualquier super admin, ya no está limitado al modo sandbox de Resend.
//
// Blindada el 28/12/2026 (ver reglas.md, "Avisos por mail blindados"): la
// función se puede llamar desde afuera (la clave pública alcanza), así que NO
// usa nada de lo que llega en el pedido salvo el id. La denuncia se vuelve a
// leer de la base; si no existe, es vieja o ya se avisó, no se manda nada.
// Antes armaba el mail con los datos del pedido: cualquiera podía mandarles a
// los súper admins un "DENUNCIA" falso, con texto y links a elección, desde
// nuestra casilla de notificaciones. Todo lo que escribió alguien de la
// comunidad (nombres, título, comentario) va escapado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE_URL = "https://metalesjulio.vercel.app/";
const FROM_EMAIL = "Comunidad Metales Julio <notificaciones@comunidadmetalesjulio.com.ar>";
const VERSION = "notificar-denuncia v2 (blindada)";
// Solo se avisa de denuncias guardadas hace menos de esto: el webhook llama
// apenas se guarda la fila.
const MINUTOS_VIGENCIA = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Tiene que coincidir con MOTIVOS_DENUNCIA en web/src/constants/denuncias.ts.
const ETIQUETAS_MOTIVO: Record<string, string> = {
  estafa: "Estafa o intento de estafa",
  producto_no_coincide: "El producto/trabajo no coincide con lo publicado",
  lenguaje_inapropiado: "Lenguaje inapropiado o insultos",
  acoso: "Acoso o comportamiento intimidante",
  spam: "Spam o publicidad no relacionada",
  otro: "Otro",
};

function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function responder(texto: string, status = 200): Response {
  return new Response(texto, { status });
}

Deno.serve(async (req) => {
  let payload;
  try {
    payload = await req.json();
  } catch {
    return responder("ignorado");
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Para comprobar desde afuera qué versión quedó desplegada y si ya existe
  // la columna avisado_at, sin mandar ningún mail.
  if (payload?.type === "PING") {
    const { error } = await admin.from("denuncias").select("avisado_at").limit(1);
    return responder(`${VERSION} · columna avisado_at: ${error ? "FALTA" : "ok"}`);
  }

  if (payload?.type !== "INSERT" || payload?.table !== "denuncias" || typeof payload?.record?.id !== "string" || !UUID.test(payload.record.id)) {
    return responder("ignorado");
  }

  const { data: denuncia, error: errorLectura } = await admin
    .from("denuncias")
    .select("id, publicacion_id, denunciante_id, denunciado_id, motivo, comentario, created_at, avisado_at")
    .eq("id", payload.record.id)
    .maybeSingle();
  if (errorLectura) {
    console.error("No se pudo leer la denuncia:", errorLectura.message);
    return responder("error al leer la denuncia", 500);
  }
  if (!denuncia) {
    return responder("ignorado: no existe");
  }
  if (denuncia.avisado_at) {
    return responder("ignorado: ya se avisó");
  }
  const edad = Date.now() - new Date(denuncia.created_at).getTime();
  if (!(edad < MINUTOS_VIGENCIA * 60 * 1000)) {
    return responder("ignorado: denuncia vieja");
  }

  // Se marca ANTES de mandar, y solo si nadie la marcó todavía: si llegan dos
  // pedidos con el mismo id al mismo tiempo, uno solo sigue.
  const { data: marcada, error: errorMarca } = await admin
    .from("denuncias")
    .update({ avisado_at: new Date().toISOString() })
    .eq("id", denuncia.id)
    .is("avisado_at", null)
    .select("id");
  if (errorMarca) {
    console.error("No se pudo marcar la denuncia como avisada:", errorMarca.message);
    return responder("error al marcar la denuncia", 500);
  }
  if (!marcada || marcada.length === 0) {
    return responder("ignorado: ya se avisó");
  }

  const [{ data: superAdmins }, { data: denunciante }, { data: denunciado }, { data: publicacion }] = await Promise.all([
    admin.from("super_admins").select("user_id"),
    admin.from("profiles").select("nombre, apellido").eq("id", denuncia.denunciante_id).maybeSingle(),
    admin.from("profiles").select("nombre, apellido").eq("id", denuncia.denunciado_id).maybeSingle(),
    admin.from("publicaciones").select("titulo").eq("id", denuncia.publicacion_id).maybeSingle(),
  ]);

  if (!superAdmins || superAdmins.length === 0) {
    return responder("no hay super admins para avisar");
  }

  const emails = (
    await Promise.all(
      superAdmins.map(async (sa: { user_id: string }) => {
        const { data } = await admin.auth.admin.getUserById(sa.user_id);
        return data?.user?.email ?? null;
      })
    )
  ).filter((email): email is string => Boolean(email));

  if (emails.length === 0) {
    return responder("sin emails de super admins");
  }

  const nombreDenunciante = [denunciante?.nombre, denunciante?.apellido].filter(Boolean).join(" ") || "Alguien de la comunidad";
  const nombreDenunciado = [denunciado?.nombre, denunciado?.apellido].filter(Boolean).join(" ") || "Alguien de la comunidad";
  const tituloPublicacion = publicacion?.titulo || "una publicación";
  const motivoLabel = ETIQUETAS_MOTIVO[denuncia.motivo] || String(denuncia.motivo);

  const html = `
    <p style="background:#fdecea;color:#c0392b;font-weight:700;padding:10px 14px;border-radius:6px;margin:0 0 14px;">
      🚨 Se registró una denuncia nueva en la comunidad
    </p>
    <p><strong>${escapeHtml(nombreDenunciante)}</strong> denunció a <strong>${escapeHtml(nombreDenunciado)}</strong>
    sobre la publicación "<strong>${escapeHtml(tituloPublicacion)}</strong>" en la Comunidad Metales Julio.</p>
    <p><strong>Motivo:</strong> ${escapeHtml(motivoLabel)}</p>
    ${denuncia.comentario ? `<p style="color:#555;white-space:pre-wrap;">"${escapeHtml(String(denuncia.comentario))}"</p>` : ""}
    <p><a href="${SITE_URL}" style="color:#b3986a;">Entrá a HQ Metales para ver el detalle</a></p>
  `;

  // Un pedido a Resend POR CADA admin, no uno solo con todos los mails
  // juntos en "to": en modo sandbox (sin dominio propio verificado) Resend
  // rechaza el pedido ENTERO si aunque sea uno de los destinatarios no es
  // la casilla verificada -- eso hacía que ni siquiera le llegara al admin
  // que sí era válido. Separando los envíos, uno que falla no bloquea a
  // los demás.
  const resultados = await Promise.all(
    emails.map(async (email) => {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: [email],
          // El emoji 🚨 y "DENUNCIA" en mayúsculas son a propósito -- pedido
          // explícito del dueño para que el asunto se note en la bandeja de
          // entrada y no se confunda con un aviso de mensaje común.
          subject: `🚨 DENUNCIA en Comunidad Metales Julio — ${motivoLabel}`,
          html: html,
        }),
      });
      return { email, ok: resendRes.ok, detalle: resendRes.ok ? null : await resendRes.text() };
    })
  );

  const fallidos = resultados.filter((r) => !r.ok);
  if (fallidos.length > 0) {
    console.error("Fallaron algunos avisos de denuncia:", JSON.stringify(fallidos));
  }

  return new Response(JSON.stringify({ enviados: resultados.length - fallidos.length, fallidos: fallidos.length }), { status: 200 });
});
