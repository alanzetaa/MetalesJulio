-- =====================================================================
-- Invitación por mail a clientes de la tienda (pedido de Alan y Bruno,
-- 30/11/2026 -- ver reglas.md, "Invitación por mail a clientes de la
-- tienda").
--
-- Reglas:
--   * Hasta 20 por día (tope_diario). Sumando los recordatorios de perfil
--     de las últimas 24 horas, nunca más de 60 (tope_combinado): Resend
--     corta en 100 por día y ese cupo lo comparten los avisos de mensajes
--     nuevos de la comunidad.
--   * Solo de 9 a 21, hora argentina.
--   * Un solo mail por persona, primero los que más compraron.
--   * Se saltea a quien ya tiene cuenta en la comunidad y a quien se dio
--     de baja (cada mail trae su propio link a la página /baja del sitio).
--   * Freno automático: con una sola queja por spam, o si rebota más del
--     3% (a partir de 40 enviados), se apaga solo (activo = false).
--   * Arranca apagado: no manda nada hasta que alguien ponga activo = true.
--
-- La lista NO va en este archivo (el repo es público): se importa aparte
-- en la tabla invitaciones_clientes (columnas email y compras). Va sin
-- casilla de "Responder a" (decisión de Alan); si algún día hace falta, se
-- carga en invitaciones_config.responder_a.
-- Claves de Resend en Vault, nunca acá:
--   * 'resend_recordatorios': la misma de los recordatorios (solo envío);
--   * 'resend_lectura': permiso completo, solo para consultar cómo le fue
--     a cada mail (rebotes y quejas), porque la de envío no deja leer.
--     Sin freno no se manda: si esa clave no sirve (mal pegada, sin
--     permiso completo o de otra cuenta de Resend) o la revisión falla, la
--     corrida no manda nada. El mail de prueba avisa si la clave funciona.
--
-- Se puede volver a correr entero sin romper nada.
-- Para frenarlo:  update public.invitaciones_config set activo = false;
-- =====================================================================

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.invitaciones_clientes (
  id bigint generated always as identity primary key,
  email text not null,
  compras int not null default 1,
  token uuid not null default gen_random_uuid(),
  estado text not null default 'pendiente',
  enviado_at timestamptz,
  resend_id text,
  revisado_at timestamptz,
  baja_at timestamptz,
  creado_at timestamptz not null default now(),
  constraint invitaciones_clientes_estado_check check (
    estado in ('pendiente', 'enviado', 'entregado', 'rebotado', 'queja', 'salteado', 'error')
  )
);
create unique index if not exists invitaciones_clientes_email_key
  on public.invitaciones_clientes (lower(email));
create unique index if not exists invitaciones_clientes_token_key
  on public.invitaciones_clientes (token);
create index if not exists invitaciones_clientes_cola_idx
  on public.invitaciones_clientes (estado, compras desc, id);
alter table public.invitaciones_clientes enable row level security;
revoke all on public.invitaciones_clientes from anon, authenticated;

create table if not exists public.invitaciones_config (
  id int primary key default 1 check (id = 1),
  activo boolean not null default false,
  responder_a text,
  tope_diario int not null default 20,
  tope_combinado int not null default 60,
  frenado_motivo text,
  frenado_at timestamptz,
  ultimo_error text,
  ultimo_error_at timestamptz
);
insert into public.invitaciones_config (id) values (1) on conflict (id) do nothing;
alter table public.invitaciones_config enable row level security;
revoke all on public.invitaciones_config from anon, authenticated;
-- A quién avisar por mail cuando el freno apaga el envío (agregado el
-- 14/12/2026: el 03/12 se frenó por rebotes y nadie se enteró hasta 11 días
-- después). La casilla NO va en este archivo, porque el repo es público: se
-- carga aparte desde el SQL Editor con
--   update public.invitaciones_config set avisar_a = 'casilla@ejemplo.com';
-- (varias casillas, separadas por coma). Sin casilla cargada, el freno
-- funciona igual pero no avisa a nadie.
alter table public.invitaciones_config add column if not exists avisar_a text;

-- Arma el mail (formato de Resend) para un destinatario. El texto es el
-- mismo que se revisó con Alan; solo cambia el link de baja de cada uno.
create or replace function public.mail_invitacion(destino text, token uuid, responder_a text)
returns jsonb
language sql
immutable
set search_path = public
as $fn$
  select jsonb_strip_nulls(jsonb_build_object(
    'from', 'Comunidad Metales Julio <invitaciones@comunidadmetalesjulio.com.ar>',
    'to', jsonb_build_array(destino),
    'reply_to', nullif(responder_a, ''),
    'subject', 'Te invitamos a la Comunidad Metales Julio',
    'headers', jsonb_build_object(
      'List-Unsubscribe', '<https://www.comunidadmetalesjulio.com.ar/baja?t=' || token::text || '>'
    ),
    'tags', jsonb_build_array(jsonb_build_object('name', 'campania', 'value', 'invitacion-clientes')),
    'html', replace($html$<!doctype html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Te invitamos a la Comunidad Metales Julio</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
@media (max-width:620px){
  .px{padding-left:22px !important;padding-right:22px !important;}
  .hero{padding-top:30px !important;padding-bottom:34px !important;}
  .h1{font-size:28px !important;line-height:1.15 !important;}
  .lead{font-size:15px !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:#F1ECE3;" bgcolor="#F1ECE3">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#F1ECE3;">Mostrá tus trabajos gratis y que te encuentren quienes buscan lo que hacés.&#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1ECE3" style="background:#F1ECE3;">
<tr><td align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden;">

<!-- Encabezado: mismo que los avisos y recordatorios de la comunidad -->
<tr><td class="px" bgcolor="#0E0D0C" style="background:#0E0D0C;padding:22px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:14px;vertical-align:middle;"><img src="https://www.comunidadmetalesjulio.com.ar/favicon.png" width="40" height="40" alt="" style="display:block;border:0;"></td>
<td style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:16px;font-weight:800;letter-spacing:.04em;color:#F1ECE3;">METALES JULIO</div>
<div style="font-size:11px;font-weight:700;letter-spacing:.18em;color:#C9A76E;text-transform:uppercase;margin-top:3px;">Comunidad de oficios</div>
</td></tr></table>
</td></tr>

<!-- Portada: el mismo titular de comunidadmetalesjulio.com.ar -->
<tr><td class="px hero" bgcolor="#0E0D0C" style="background:#0E0D0C;padding:38px 32px 42px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 14px;font-size:12px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#C9A76E;">Invitación</p>
<h1 class="h1" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:34px;line-height:1.14;font-weight:800;letter-spacing:-.005em;color:#F1ECE3;">El punto de encuentro de los <span style="color:#C9A76E;">artesanos y oficios del metal</span></h1>
<p class="lead" style="margin:18px 0 0;font-size:16px;line-height:1.6;color:#B9B0A2;">Joyeros, plateros, orfebres, cinceladores, cuchilleros, grabadores y escultores muestran sus trabajos. Quien busca una pieza encuentra quién se la haga y le escribe directo.</p>
</td></tr>

<!-- Cuerpo -->
<tr><td class="px" style="padding:36px 32px 4px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 26px;font-size:16px;line-height:1.6;color:#4A443B;">Hola: te escribimos porque sos cliente de Metales Julio. Te invitamos a sumarte a la comunidad: es gratis y funciona así:</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td width="50" valign="top" style="width:50px;padding:1px 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:1;font-weight:800;color:#8C6A3A;">01</td>
<td valign="top" style="padding:0 0 22px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 4px;font-size:17px;line-height:1.3;font-weight:800;color:#171512;">Mostrás lo que hacés</p>
<p style="margin:0;font-size:15px;line-height:1.55;color:#4A443B;">Publicás tus trabajos con fotos, rubro y descripción.</p>
</td>
</tr>
<tr>
<td width="50" valign="top" style="width:50px;padding:1px 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:1;font-weight:800;color:#8C6A3A;">02</td>
<td valign="top" style="padding:0 0 22px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 4px;font-size:17px;line-height:1.3;font-weight:800;color:#171512;">Te encuentran</p>
<p style="margin:0;font-size:15px;line-height:1.55;color:#4A443B;">Quien busca un trabajo en metal te encuentra por rubro y por zona.</p>
</td>
</tr>
<tr>
<td width="50" valign="top" style="width:50px;padding:1px 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:1;font-weight:800;color:#8C6A3A;">03</td>
<td valign="top" style="padding:0 0 22px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 4px;font-size:17px;line-height:1.3;font-weight:800;color:#171512;">Te escriben</p>
<p style="margin:0;font-size:15px;line-height:1.55;color:#4A443B;">Las consultas te llegan por mensaje dentro de la comunidad y te avisamos por mail.</p>
</td>
</tr>
</table>

<p style="margin:4px 0 28px;font-size:16px;line-height:1.6;color:#4A443B;">¿Necesitás que te hagan un trabajo? También podés publicar lo que buscás.</p>

<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#C9A76E" style="border-radius:999px;background:#C9A76E;">
<a href="https://www.comunidadmetalesjulio.com.ar" style="display:inline-block;padding:16px 34px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:800;letter-spacing:.06em;color:#0E0D0C;text-decoration:none;text-transform:uppercase;border-radius:999px;">Sumate gratis</a>
</td></tr></table>

<p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#6B655B;">Te registrás con Google o con tu mail. Tu DNI y tu CUIT no se muestran en la comunidad.</p>
</td></tr>

<!-- Pie: quién escribe, por qué, baja y texto legal (Disposición 4/2009 DNPDP) -->
<tr><td class="px" style="padding:30px 32px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #EEE7DC;padding-top:20px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#4A443B;"><strong style="color:#171512;">Comunidad Metales Julio</strong> · Un proyecto de Metales Julio · Av. Warnes 702, CABA</p>
<p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#4A443B;">Te llega este mail porque compraste en Metales Julio. Si no querés recibir más, <a href="{{LINK_DE_BAJA}}" style="color:#806539;font-weight:700;text-decoration:underline;">date de baja acá</a>: con eso pedís el retiro de tu nombre de esta base de datos.</p>
<p style="margin:0;font-size:11px;line-height:1.55;color:#6B655B;">Ley 25.326, art. 27, inc. 3: «El titular podrá en cualquier momento solicitar el retiro o bloqueo de su nombre de los bancos de datos a los que se refiere el presente artículo». Decreto 1558/01, Anexo I, art. 27, párrafo 3: «En toda comunicación con fines de publicidad que se realice por correo, teléfono, correo electrónico, Internet u otro medio a distancia a conocer, se deberá indicar, en forma expresa y destacada, la posibilidad del titular del dato de solicitar el retiro o bloqueo, total o parcial, de su nombre de la base de datos. A pedido del interesado, se deberá informar el nombre del responsable o usuario del banco de datos que proveyó la información».</p>
</td></tr></table>
</td></tr>

</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>$html$,
      '{{LINK_DE_BAJA}}', 'https://www.comunidadmetalesjulio.com.ar/baja?t=' || token::text),
    'text', replace($txt$INVITACIÓN · COMUNIDAD METALES JULIO

El punto de encuentro de los artesanos y oficios del metal

Joyeros, plateros, orfebres, cinceladores, cuchilleros, grabadores y escultores muestran sus trabajos. Quien busca una pieza encuentra quién se la haga y le escribe directo.

Hola: te escribimos porque sos cliente de Metales Julio. Te invitamos a sumarte a la comunidad: es gratis y funciona así:

1. Mostrás lo que hacés: publicás tus trabajos con fotos, rubro y descripción.
2. Te encuentran: quien busca un trabajo en metal te encuentra por rubro y por zona.
3. Te escriben: las consultas te llegan por mensaje dentro de la comunidad y te avisamos por mail.

¿Necesitás que te hagan un trabajo? También podés publicar lo que buscás.

Sumate gratis: https://www.comunidadmetalesjulio.com.ar

Te registrás con Google o con tu mail. Tu DNI y tu CUIT no se muestran en la comunidad.

--
Comunidad Metales Julio · Un proyecto de Metales Julio · Av. Warnes 702, CABA

Te llega este mail porque compraste en Metales Julio. Si no querés recibir más, date de baja acá: {{LINK_DE_BAJA}}
Con eso pedís el retiro de tu nombre de esta base de datos.

Ley 25.326, art. 27, inc. 3: «El titular podrá en cualquier momento solicitar el retiro o bloqueo de su nombre de los bancos de datos a los que se refiere el presente artículo». Decreto 1558/01, Anexo I, art. 27, párrafo 3: «En toda comunicación con fines de publicidad que se realice por correo, teléfono, correo electrónico, Internet u otro medio a distancia a conocer, se deberá indicar, en forma expresa y destacada, la posibilidad del titular del dato de solicitar el retiro o bloqueo, total o parcial, de su nombre de la base de datos. A pedido del interesado, se deberá informar el nombre del responsable o usuario del banco de datos que proveyó la información».$txt$,
      '{{LINK_DE_BAJA}}', 'https://www.comunidadmetalesjulio.com.ar/baja?t=' || token::text)
  ));
$fn$;

-- Prueba la clave de lectura antes de confiar en el freno: que Resend la
-- acepte, que tenga permiso completo (la de solo envío no puede listar
-- dominios) y que sea de la misma cuenta que manda (la que tiene el dominio
-- de la comunidad). Devuelve null si sirve, o qué le pasa.
create or replace function public.problema_clave_lectura(clave text)
returns text
language plpgsql
set search_path = public, extensions
as $fn$
declare
  resp extensions.http_response;
  ve_dominio boolean;
begin
  if clave is null then
    return 'no está cargada en Vault (nombre: resend_lectura)';
  end if;
  begin
    resp := extensions.http((
      'GET',
      'https://api.resend.com/domains',
      array[extensions.http_header('Authorization', 'Bearer ' || clave)],
      null,
      null
    )::extensions.http_request);
  exception when others then
    return 'no se pudo probar (' || sqlerrm || ')';
  end;
  if resp.status <> 200 then
    return 'no funciona (Resend respondió ' || resp.status || ': ' || left(coalesce(resp.content, ''), 200) || ')';
  end if;
  begin
    select exists (
      select 1 from jsonb_array_elements(resp.content::jsonb -> 'data') d
       where d ->> 'name' like '%comunidadmetalesjulio.com.ar'
    ) into ve_dominio;
  exception when others then
    return 'no se pudo probar (Resend devolvió una respuesta inesperada)';
  end;
  if not ve_dominio then
    return 'es de otra cuenta de Resend (no ve el dominio comunidadmetalesjulio.com.ar)';
  end if;
  return null;
end
$fn$;

-- Revisa cómo les fue a los ya enviados, aplica el freno y manda la
-- tanda que corresponda (o un mail de prueba si se le pasa una dirección).
-- Manda el aviso de que el freno apagó el envío a invitaciones_config.avisar_a.
-- Nunca corta nada: si no hay casilla o Resend falla, lo devuelve como texto
-- para que quede en el resultado de la corrida. Con prueba = true manda un
-- aviso de prueba (ver probar_aviso_invitaciones).
create or replace function public.avisar_freno_invitaciones(clave text, motivo text, prueba boolean default false)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare
  destinos jsonb;
  resp extensions.http_response;
  enviadas int;
  pendientes int;
  asunto text;
begin
  select coalesce(jsonb_agg(trim(c)), '[]'::jsonb) into destinos
    from public.invitaciones_config cfg,
         unnest(string_to_array(coalesce(cfg.avisar_a, ''), ',')) c
   where cfg.id = 1 and trim(c) <> '';
  if jsonb_array_length(destinos) = 0 then
    return ' (No se avisó a nadie: falta cargar invitaciones_config.avisar_a.)';
  end if;

  select count(*) filter (where enviado_at is not null),
         count(*) filter (where estado = 'pendiente')
    into enviadas, pendientes
    from public.invitaciones_clientes;
  asunto := case when prueba then 'Prueba: aviso de freno de las invitaciones'
                 else 'Se frenaron las invitaciones por mail' end;

  begin
    resp := extensions.http((
      'POST',
      'https://api.resend.com/emails',
      array[extensions.http_header('Authorization', 'Bearer ' || clave)],
      'application/json',
      jsonb_build_object(
        'from', 'Comunidad Metales Julio <notificaciones@comunidadmetalesjulio.com.ar>',
        'to', destinos,
        'subject', asunto,
        'text', case when prueba
          then 'Esto es una prueba: el aviso de freno de las invitaciones funciona. Si el freno apaga el envío, te va a llegar un mail como este con el motivo.'
          else 'El freno automático apagó el envío de invitaciones a clientes de la tienda.' end
          || E'\n\nMotivo: ' || motivo
          || E'\nInvitaciones enviadas hasta ahora: ' || enviadas
          || E'\nTodavía en la cola: ' || pendientes
          || case when prueba then '' else
               E'\n\nNo se manda ninguna más hasta que alguien lo revise y lo vuelva a prender a mano '
               || '(update public.invitaciones_config set activo = true;). Antes de prenderlo conviene '
               || 'mirar qué rebotó o quién se quejó, para no arriesgar la cuenta de Resend de la que '
               || 'dependen los avisos de mensajes y la recuperación de contraseña.' end
      )::text
    )::extensions.http_request);
  exception when others then
    return ' (No se pudo mandar el aviso: ' || sqlerrm || '.)';
  end;
  if resp.status <> 200 then
    return ' (No se pudo mandar el aviso: Resend respondió ' || resp.status || '.)';
  end if;
  return ' Aviso mandado por mail.';
end
$fn$;

-- Para probar el aviso sin frenar nada: select public.probar_aviso_invitaciones();
create or replace function public.probar_aviso_invitaciones()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare
  clave_envio text;
begin
  select decrypted_secret into clave_envio
    from vault.decrypted_secrets
   where name = 'resend_recordatorios'
   limit 1;
  if clave_envio is null then
    return 'Falta la clave de Resend en Vault (nombre: resend_recordatorios).';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '30');
  return 'Prueba.' || public.avisar_freno_invitaciones(clave_envio, 'ninguno (es una prueba).', true);
end
$fn$;

create or replace function public.enviar_invitaciones(prueba text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare
  cfg public.invitaciones_config%rowtype;
  hora_ar int := extract(hour from now() at time zone 'America/Argentina/Buenos_Aires');
  clave_envio text;
  clave_lectura text;
  desde timestamptz;
  r record;
  resp extensions.http_response;
  ev text;
  enviados_24h int;
  recordatorios_24h int := 0;
  cupo int;
  base int;
  rebotados int;
  quejas int;
  mandados int := 0;
  revisados int := 0;
  salteados int := 0;
  aviso text := '';
  revision_fallo boolean := false;
  problema text;
begin
  select * into cfg from public.invitaciones_config where id = 1;
  if cfg.id is null then
    raise exception 'Falta la fila de configuración: volvé a correr invitacion-clientes.sql.';
  end if;

  select decrypted_secret into clave_envio
    from vault.decrypted_secrets
   where name = 'resend_recordatorios'
   limit 1;
  if clave_envio is null then
    raise exception 'Falta la clave de Resend en Vault (nombre: resend_recordatorios).';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '30');

  -- Prueba: un solo mail a la dirección indicada. No toca la lista ni el cupo.
  if prueba is not null then
    resp := extensions.http((
      'POST',
      'https://api.resend.com/emails',
      array[extensions.http_header('Authorization', 'Bearer ' || clave_envio)],
      'application/json',
      public.mail_invitacion(prueba, '00000000-0000-0000-0000-000000000000'::uuid, cfg.responder_a)::text
    )::extensions.http_request);
    if resp.status <> 200 then
      raise exception 'Resend respondió %: %', resp.status, left(resp.content, 400);
    end if;
    select decrypted_secret into clave_lectura
      from vault.decrypted_secrets
     where name = 'resend_lectura'
     limit 1;
    problema := public.problema_clave_lectura(clave_lectura);
    return 'Prueba enviada a ' || prueba
      || coalesce(' (Responder a: ' || nullif(cfg.responder_a, '') || ')', '')
      || '. Revisá la bandeja de entrada y también la de spam. '
      || case
           when problema is null then 'La clave de lectura de Resend (la del freno) funciona.'
           else 'Ojo: la clave de lectura de Resend ' || problema
             || '. Mientras no se arregle, no se manda ninguna invitación.'
         end;
  end if;

  select decrypted_secret into clave_lectura
    from vault.decrypted_secrets
   where name = 'resend_lectura'
   limit 1;
  if clave_lectura is null then
    return 'Falta la clave de lectura de Resend en Vault (nombre: resend_lectura). '
      || 'Sin ella no hay freno automático, así que no se manda nada.';
  end if;

  -- 1) Cómo les fue a los ya enviados (rebotes y quejas por spam), de a 15
  --    por corrida (el cron corre cada hora, también de noche). Cada mail se
  --    vuelve a mirar cada 12 horas durante 7 días, porque las quejas pueden
  --    llegar días después.
  for r in
    select i.id, i.resend_id
      from public.invitaciones_clientes i
     where i.resend_id is not null
       and i.estado in ('enviado', 'entregado')
       and i.enviado_at > now() - interval '7 days'
       and i.enviado_at < now() - interval '30 minutes'
       and (i.revisado_at is null or i.revisado_at < now() - interval '12 hours')
     order by i.revisado_at nulls first, i.enviado_at, i.id
     limit 15
  loop
    begin
      resp := extensions.http((
        'GET',
        'https://api.resend.com/emails/' || r.resend_id,
        array[extensions.http_header('Authorization', 'Bearer ' || clave_lectura)],
        null,
        null
      )::extensions.http_request);
    exception when others then
      update public.invitaciones_config
         set ultimo_error = 'Revisando envíos: ' || sqlerrm, ultimo_error_at = now()
       where id = 1;
      revision_fallo := true;
      exit;
    end;
    if resp.status <> 200 then
      update public.invitaciones_config
         set ultimo_error = 'Revisando envíos, Resend respondió ' || resp.status || ': ' || left(resp.content, 300),
             ultimo_error_at = now()
       where id = 1;
      revision_fallo := true;
      exit;
    end if;
    ev := resp.content::jsonb ->> 'last_event';
    update public.invitaciones_clientes
       set revisado_at = now(),
           estado = case
             when ev = 'complained' then 'queja'
             when ev in ('bounced', 'suppressed') then 'rebotado'
             when ev = 'failed' then 'error'
             when ev in ('delivered', 'opened', 'clicked') then 'entregado'
             else estado
           end
     where id = r.id;
    revisados := revisados + 1;
    perform pg_sleep(0.2);
  end loop;

  -- 2) Freno automático. Cuenta solo lo que pasó después del último freno,
  --    para que reactivarlo a mano no lo vuelva a frenar por lo mismo.
  desde := coalesce(cfg.frenado_at, '-infinity'::timestamptz);
  select count(*) into quejas
    from public.invitaciones_clientes
   where estado = 'queja' and revisado_at > desde;
  select count(*), count(*) filter (where estado = 'rebotado')
    into base, rebotados
    from public.invitaciones_clientes
   where enviado_at > desde;

  if coalesce(cfg.activo, false) and quejas > 0 then
    update public.invitaciones_config
       set activo = false, frenado_motivo = 'Alguien marcó la invitación como spam.', frenado_at = now()
     where id = 1;
    return 'FRENADO: alguien marcó la invitación como spam. No se manda nada más hasta revisarlo.'
      || public.avisar_freno_invitaciones(clave_envio, 'alguien marcó la invitación como spam.');
  end if;
  if coalesce(cfg.activo, false) and base >= 40 and rebotados * 100 > base * 3 then
    update public.invitaciones_config
       set activo = false,
           frenado_motivo = 'Rebotó más del 3%: ' || rebotados || ' de ' || base || '.',
           frenado_at = now()
     where id = 1;
    return 'FRENADO: rebotó más del 3% (' || rebotados || ' de ' || base || '). No se manda nada más hasta revisarlo.'
      || public.avisar_freno_invitaciones(clave_envio,
           'rebotó más del 3% (' || rebotados || ' de ' || base || ' desde que se prendió por última vez).');
  end if;

  if not coalesce(cfg.activo, false) then
    return coalesce('Apagado: ' || cfg.frenado_motivo, 'Apagado (activo = false).')
      || ' Revisados: ' || revisados || '.';
  end if;
  if hora_ar < 9 or hora_ar >= 21 then
    return 'Fuera de horario: solo se manda de 9 a 21. Revisados: ' || revisados || '.';
  end if;

  -- 3) Cupo: el propio del día y el combinado con los recordatorios.
  select count(*) into enviados_24h
    from public.invitaciones_clientes
   where enviado_at > now() - interval '24 hours';
  if to_regclass('public.recordatorios_perfil') is not null then
    execute 'select count(*) from public.recordatorios_perfil where enviado_at > now() - interval ''24 hours'''
       into recordatorios_24h;
  end if;
  cupo := least(cfg.tope_diario - enviados_24h, cfg.tope_combinado - enviados_24h - recordatorios_24h);
  if cupo <= 0 then
    return 'Cupo completo por ahora (' || enviados_24h || ' invitaciones y ' || recordatorios_24h
      || ' recordatorios en las últimas 24 horas). Revisados: ' || revisados || '.';
  end if;

  -- 4) Sin freno no se manda: la revisión de esta corrida tuvo que andar y
  --    la clave de lectura tiene que servir ahora mismo.
  if revision_fallo then
    return 'No se mandó nada: no se pudo revisar cómo les fue a los ya enviados '
      || '(ver invitaciones_config.ultimo_error). Sin esa revisión el freno no ve rebotes ni quejas.';
  end if;
  problema := public.problema_clave_lectura(clave_lectura);
  if problema is not null then
    update public.invitaciones_config
       set ultimo_error = 'Clave de lectura: ' || problema, ultimo_error_at = now()
     where id = 1;
    return 'No se mandó nada: la clave de lectura de Resend ' || problema
      || '. Sin ella el freno no ve rebotes ni quejas.';
  end if;

  -- 5) Saltear a quien ya tiene cuenta en la comunidad.
  update public.invitaciones_clientes i
     set estado = 'salteado'
   where i.estado = 'pendiente'
     and exists (select 1 from auth.users u where lower(u.email) = lower(i.email));
  get diagnostics salteados = row_count;

  -- 6) Mandar de a uno. La Idempotency-Key evita que un reintento mande dos
  --    veces el mismo mail. Si Resend rechaza una dirección (422), esa queda
  --    en 'error' y se corta la corrida: si el problema fuera general (por
  --    ejemplo, una casilla de "Responder a" mal escrita), no se pierde más
  --    que una fila por hora.
  for r in
    select i.id, i.email, i.token
      from public.invitaciones_clientes i
     where i.estado = 'pendiente' and i.baja_at is null
     order by i.compras desc, i.id
     limit cupo
       for update skip locked
  loop
    begin
      resp := extensions.http((
        'POST',
        'https://api.resend.com/emails',
        array[
          extensions.http_header('Authorization', 'Bearer ' || clave_envio),
          extensions.http_header('Idempotency-Key', 'invitacion-' || r.id)
        ],
        'application/json',
        public.mail_invitacion(r.email, r.token, cfg.responder_a)::text
      )::extensions.http_request);
    exception when others then
      update public.invitaciones_config
         set ultimo_error = 'Enviando: ' || sqlerrm, ultimo_error_at = now()
       where id = 1;
      aviso := ' Se cortó por un error (ver invitaciones_config.ultimo_error).';
      exit;
    end;
    if resp.status = 200 then
      update public.invitaciones_clientes
         set estado = 'enviado', enviado_at = now(), resend_id = resp.content::jsonb ->> 'id'
       where id = r.id;
      mandados := mandados + 1;
    else
      if resp.status = 422 then
        update public.invitaciones_clientes set estado = 'error' where id = r.id;
      end if;
      update public.invitaciones_config
         set ultimo_error = 'Enviando (fila ' || r.id || '), Resend respondió ' || resp.status || ': '
               || left(resp.content, 300),
             ultimo_error_at = now()
       where id = 1;
      aviso := ' Se cortó por un error (ver invitaciones_config.ultimo_error).';
      exit;
    end if;
    perform pg_sleep(0.2);
  end loop;

  return 'Enviados: ' || mandados || '.'
    || case when salteados > 0 then ' Ya tenían cuenta: ' || salteados || '.' else '' end
    || ' Revisados: ' || revisados || '.' || aviso;
end
$fn$;

-- La página /baja del sitio llama a esta función con el código del link.
-- Solo marca la baja (no devuelve datos de nadie) y el código es un uuid
-- al azar, así que se puede llamar sin estar logueado.
create or replace function public.registrar_baja_invitacion(t uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $fn$
begin
  update public.invitaciones_clientes
     set baja_at = coalesce(baja_at, now())
   where token = t;
  return found;
end
$fn$;

revoke all on function public.enviar_invitaciones(text) from public, anon, authenticated;
revoke all on function public.problema_clave_lectura(text) from public, anon, authenticated;
revoke all on function public.mail_invitacion(text, uuid, text) from public, anon, authenticated;
revoke all on function public.avisar_freno_invitaciones(text, text, boolean) from public, anon, authenticated;
revoke all on function public.probar_aviso_invitaciones() from public, anon, authenticated;
revoke all on function public.registrar_baja_invitacion(uuid) from public;
grant execute on function public.registrar_baja_invitacion(uuid) to anon, authenticated;
