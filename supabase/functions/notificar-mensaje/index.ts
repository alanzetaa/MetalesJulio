// Edge Function de Supabase: avisa por mail cuando alguien recibe un mensaje
// nuevo en la Comunidad Metales Julio.
//
// Se dispara desde un Database Webhook (Dashboard > Database > Webhooks) con
// evento "insert" sobre la tabla public.mensajes.
//
// Cómo desplegarla: Supabase Dashboard > Edge Functions > notificar-mensaje
// > Code, reemplazar todo por este archivo tal cual y "Deploy" (no hace falta
// la CLI de Supabase ni Node). Usa el secret RESEND_API_KEY (Edge Functions >
// Secrets). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los inyecta Supabase
// automáticamente en cualquier Edge Function, no hace falta cargarlos.
// ANTES de desplegar esta versión hay que correr supabase/blindar-avisos.sql
// (agrega la columna avisado_at; sin ella esta función no manda nada).
//
// El dominio comunidadmetalesjulio.com.ar ya está verificado en Resend
// (DNS delegado a Cloudflare, ver reglas.md) -- FROM_EMAIL puede mandarle a
// cualquier miembro, ya no está limitado al modo sandbox de Resend.
//
// Blindada el 28/12/2026 (ver reglas.md, "Avisos por mail blindados"): la
// función se puede llamar desde afuera (la clave pública alcanza), así que NO
// usa nada de lo que llega en el pedido salvo el id. El mensaje se vuelve a
// leer de la base; si no existe, es viejo o ya se avisó, no se manda nada.
// Antes tomaba el destinatario y la fecha del pedido: cualquiera podía
// llenarle la casilla de avisos a un miembro (y gastar el cupo de Resend).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE_URL = "https://metalesjulio.vercel.app/";
const FROM_EMAIL = "Comunidad Metales Julio <notificaciones@comunidadmetalesjulio.com.ar>";
const VERSION = "notificar-mensaje v2 (blindada)";
// Solo se avisa de mensajes guardados hace menos de esto: el webhook llama
// apenas se guarda la fila.
const MINUTOS_VIGENCIA = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Ventana de agrupado, en minutos -- ver reglas.md ("Resend tiene DOS
// topes..."): con el plan gratis de Resend (100 mails/día) una comunidad
// chica ya lo pisaba fácil. Antes se agrupaba solo dentro de la MISMA
// conversación (mismo remitente+destinatario+publicación); ahora se agrupa
// por DESTINATARIO nomás, sin importar quién le escribió ni sobre qué
// publicación -- si ya le avisamos hace menos de VENTANA_MIN que tiene algo
// nuevo, no se manda otro mail aunque sea de otra persona/publicación
// distinta (igual lo ve todo adentro de la plataforma). Por eso el mail deja
// de nombrar a quién escribió: un solo mail puede representar mensajes de
// varias personas distintas.
const VENTANA_MIN = 15;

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
    const { error } = await admin.from("mensajes").select("avisado_at").limit(1);
    return responder(`${VERSION} · columna avisado_at: ${error ? "FALTA" : "ok"}`);
  }

  if (payload?.type !== "INSERT" || payload?.table !== "mensajes" || typeof payload?.record?.id !== "string" || !UUID.test(payload.record.id)) {
    return responder("ignorado");
  }

  const { data: mensaje, error: errorLectura } = await admin
    .from("mensajes")
    .select("id, destinatario_id, created_at, avisado_at")
    .eq("id", payload.record.id)
    .maybeSingle();
  if (errorLectura) {
    console.error("No se pudo leer el mensaje:", errorLectura.message);
    return responder("error al leer el mensaje", 500);
  }
  if (!mensaje) {
    return responder("ignorado: no existe");
  }
  if (mensaje.avisado_at) {
    return responder("ignorado: ya se avisó");
  }
  const edad = Date.now() - new Date(mensaje.created_at).getTime();
  if (!(edad < MINUTOS_VIGENCIA * 60 * 1000)) {
    return responder("ignorado: mensaje viejo");
  }

  // Se marca ANTES de seguir, y solo si nadie lo marcó todavía: si llegan dos
  // pedidos con el mismo id al mismo tiempo, uno solo sigue. Queda marcado
  // aunque después no se mande el mail (por la ventana de agrupado o porque
  // la persona apagó los avisos): "avisado_at" quiere decir "ya se resolvió".
  const { data: marcado, error: errorMarca } = await admin
    .from("mensajes")
    .update({ avisado_at: new Date().toISOString() })
    .eq("id", mensaje.id)
    .is("avisado_at", null)
    .select("id");
  if (errorMarca) {
    console.error("No se pudo marcar el mensaje como avisado:", errorMarca.message);
    return responder("error al marcar el mensaje", 500);
  }
  if (!marcado || marcado.length === 0) {
    return responder("ignorado: ya se avisó");
  }

  const [{ data: destinatario }, { data: destinatarioPerfil }] = await Promise.all([
    admin.auth.admin.getUserById(mensaje.destinatario_id),
    admin.from("profiles").select("notificar_mensajes").eq("id", mensaje.destinatario_id).maybeSingle(),
  ]);

  // La persona destinataria puede haber destildado "Avisarme por mail cuando
  // reciba un mensaje" en Mi perfil (tildado por default) -- si es así, no
  // se manda mail (el mensaje se sigue viendo igual adentro de la plataforma).
  if (destinatarioPerfil?.notificar_mensajes === false) {
    return responder("destinatario desactivó las notificaciones por mail");
  }

  const destinatarioEmail = destinatario?.user?.email;
  if (!destinatarioEmail) {
    return responder("sin email de destinatario");
  }

  const ventanaAntes = new Date(new Date(mensaje.created_at).getTime() - VENTANA_MIN * 60 * 1000).toISOString();
  const { count: mensajesRecientes } = await admin
    .from("mensajes")
    .select("id", { count: "exact", head: true })
    .eq("destinatario_id", mensaje.destinatario_id)
    .neq("id", mensaje.id)
    .gte("created_at", ventanaAntes)
    .lt("created_at", mensaje.created_at);

  if ((mensajesRecientes ?? 0) > 0) {
    return responder("ya se avisó hace poco a este destinatario");
  }

  // Genérico a propósito: este mail puede representar mensajes de más de una
  // persona/publicación distinta (ver VENTANA_MIN más arriba), así que no
  // conviene nombrar a nadie en particular -- manda directo a la plataforma
  // a revisar.
  const html = `
    <p>Tenés mensajes nuevos en la Comunidad Metales Julio.</p>
    <p><a href="${SITE_URL}" style="color:#b3986a;">Entrá a la comunidad para leerlos</a></p>
  `;

  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: destinatarioEmail,
      subject: "Tenés mensajes nuevos en Comunidad Metales Julio",
      html: html,
    }),
  });

  if (!resendRes.ok) {
    const detalle = await resendRes.text();
    return responder("error al mandar el mail: " + detalle, 500);
  }

  return responder("ok");
});
