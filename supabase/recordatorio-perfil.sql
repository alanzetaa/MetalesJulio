-- =====================================================================
-- Recordatorio por mail a quien se registró pero no completó su perfil
-- (pedido de Alan, 29/11/2026 -- ver reglas.md, "Recordatorio de perfil
-- incompleto por mail").
--
-- Reglas:
--   * Solo cuentas creadas hasta el 29/11/2026 inclusive (eran 106 sin
--     perfil ese día): no queda corriendo para siempre con gente nueva.
--   * Como máximo 4 mails por persona: el 1ro, el 2do a los 10 días, el 3ro
--     a los 15 y el 4to a los 15 más. Si en el medio completa el perfil, no
--     le llega ninguno más: se chequea justo antes de cada envío.
--   * Tope global de 50 mails cada 24 horas: Resend corta en 100 por día y
--     ese cupo lo comparten los avisos de mensajes nuevos de la comunidad.
--   * Solo se manda entre las 9 y las 21, hora argentina.
--   * Cuando ya no queda nadie por avisar, el trabajo programado se borra solo.
--
-- Se manda desde la base: pg_cron revisa cada hora y, si toca, hace UNA sola
-- llamada al endpoint batch de Resend con toda la tanda (extensión http).
-- La clave de Resend vive en Vault con el nombre 'resend_recordatorios' y
-- NUNCA en este archivo (el repo es público).
--
-- Se puede volver a correr entero sin romper nada.
-- Para frenarlo:  select cron.unschedule('recordatorio-perfil');
-- =====================================================================

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.recordatorios_perfil (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  numero int not null check (numero between 1 and 4),
  enviado_at timestamptz not null default now(),
  resend_id text
);
create index if not exists recordatorios_perfil_user_idx
  on public.recordatorios_perfil (user_id);
alter table public.recordatorios_perfil enable row level security;
revoke all on public.recordatorios_perfil from anon, authenticated;

-- Arma un mail (formato de Resend) para un destinatario.
create or replace function public.mail_recordatorio_perfil(destino text, numero int, miembros int)
returns jsonb
language sql
immutable
set search_path = public
as $fn$
  select jsonb_build_object(
    'from', 'Comunidad Metales Julio <notificaciones@comunidadmetalesjulio.com.ar>',
    'to', jsonb_build_array(destino),
    'subject', case numero
      when 1 then 'Te falta un paso para entrar a la Comunidad Metales Julio'
      when 2 then 'Tu perfil en la Comunidad Metales Julio sigue sin completar'
      when 3 then 'Seguís a un paso de la Comunidad Metales Julio'
      else 'Último recordatorio: completá tu perfil en la Comunidad Metales Julio'
    end,
    'html', replace(replace(replace($html$<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Comunidad Metales Julio</title>
</head>
<body style="margin:0;padding:0;background:#F1ECE3;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F1ECE3;">Completá tu perfil y empezá a publicar o a buscar quién te haga un trabajo en metal.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1ECE3;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;overflow:hidden;">
<tr><td style="background:#0E0D0C;padding:20px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:14px;vertical-align:middle;"><img src="https://www.comunidadmetalesjulio.com.ar/favicon.png" width="40" height="40" alt="" style="display:block;border:0;"></td>
<td style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:16px;font-weight:800;letter-spacing:.04em;color:#F1ECE3;">METALES JULIO</div>
<div style="font-size:11px;font-weight:700;letter-spacing:.18em;color:#C9A76E;text-transform:uppercase;margin-top:3px;">Comunidad de oficios</div>
</td></tr></table>
</td></tr>
<tr><td style="padding:32px 28px 8px;font-family:Arial,Helvetica,sans-serif;color:#171512;">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;font-weight:800;color:#171512;">{{TITULO}}</h1>
<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#4A443B;">Hola: te registraste en la Comunidad Metales Julio, pero todavía no completaste tu perfil.</p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#4A443B;">Para publicar tus trabajos o escribirle a otros miembros, primero tenés que completarlo. Cuando entres, te lleva directo a <strong style="color:#171512;">Mi perfil</strong>.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:999px;background:#C9A76E;">
<a href="https://www.comunidadmetalesjulio.com.ar" style="display:inline-block;padding:15px 30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:800;letter-spacing:.05em;color:#0E0D0C;text-decoration:none;text-transform:uppercase;border-radius:999px;">Completar mi perfil</a>
</td></tr></table>
<p style="margin:26px 0 0;font-size:15px;line-height:1.6;color:#4A443B;">Ya somos <strong style="color:#171512;">{{MIEMBROS}}</strong> entre artesanos, oficios y gente que busca un trabajo en metal.</p>
<p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:#6B655B;">Tu DNI y tu CUIT no se muestran en la comunidad.</p>
</td></tr>
<tr><td style="padding:26px 28px 28px;">
<div style="border-top:1px solid #EEE7DC;padding-top:18px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#8F877B;">Te escribimos porque creaste una cuenta con este mail en comunidadmetalesjulio.com.ar. Este es el recordatorio {{NUMERO}} de 4: no te vamos a mandar más que eso. Si ya no te interesa, ignorá este mail.</div>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>$html$,
      '{{TITULO}}', case numero
        when 1 then 'Te falta un paso'
        when 2 then 'Tu perfil sigue sin completar'
        when 3 then 'Seguís a un paso'
        else 'Último recordatorio'
      end),
      '{{MIEMBROS}}', miembros::text),
      '{{NUMERO}}', numero::text),
    'text', replace(replace($txt$Hola: te registraste en la Comunidad Metales Julio, pero todavía no completaste tu perfil.

Para publicar tus trabajos o escribirle a otros miembros, primero tenés que completarlo. Cuando entres, te lleva directo a Mi perfil:
https://www.comunidadmetalesjulio.com.ar

Ya somos {{MIEMBROS}} entre artesanos, oficios y gente que busca un trabajo en metal. Tu DNI y tu CUIT no se muestran en la comunidad.

--
Te escribimos porque creaste una cuenta con este mail en comunidadmetalesjulio.com.ar. Este es el recordatorio {{NUMERO}} de 4: no te vamos a mandar más que eso. Si ya no te interesa, ignorá este mail.$txt$,
      '{{MIEMBROS}}', miembros::text),
      '{{NUMERO}}', numero::text)
  );
$fn$;

-- Manda la tanda que corresponda (o un mail de prueba si se le pasa una dirección).
create or replace function public.enviar_recordatorios_perfil(prueba text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare
  tope_24h constant int := 50;
  max_por_persona constant int := 4;
  espera constant int[] := array[10, 15, 15];  -- días antes del 2do, 3ro y 4to mail
  corte constant timestamptz := '2026-11-30 00:00:00-03';  -- cuentas creadas hasta el 29/11/2026 inclusive
  hora_ar int := extract(hour from now() at time zone 'America/Argentina/Buenos_Aires');
  cupo int;
  pendientes int;
  clave text;
  miembros int;
  lote jsonb := '[]'::jsonb;
  ids uuid[] := '{}';
  nums int[] := '{}';
  r record;
  encabezados extensions.http_header[];
  resp extensions.http_response;
  datos jsonb;
  i int;
begin
  if prueba is null then
    if hora_ar < 9 or hora_ar >= 21 then
      return 'Fuera de horario: solo se manda de 9 a 21, hora argentina.';
    end if;
    select tope_24h - count(*) into cupo
      from public.recordatorios_perfil
     where enviado_at > now() - interval '24 hours';
    if cupo <= 0 then
      return 'Ya se mandaron ' || tope_24h || ' en las últimas 24 horas.';
    end if;
  end if;

  select decrypted_secret into clave
    from vault.decrypted_secrets
   where name = 'resend_recordatorios'
   limit 1;
  if clave is null then
    raise exception 'Falta la clave de Resend en Vault (nombre: resend_recordatorios).';
  end if;
  select count(*) into miembros from public.profiles;

  if prueba is not null then
    lote := jsonb_build_array(public.mail_recordatorio_perfil(prueba, 1, miembros));
    encabezados := array[extensions.http_header('Authorization', 'Bearer ' || clave)];
  else
    for r in
      with hist as (
        select rp.user_id, max(rp.numero) as ultimo, max(rp.enviado_at) as cuando
          from public.recordatorios_perfil rp
         group by rp.user_id
      )
      select u.id, u.email, coalesce(h.ultimo, 0) + 1 as siguiente
        from auth.users u
        left join hist h on h.user_id = u.id
       where u.email is not null and u.email <> ''
         and u.created_at < corte
         and not exists (select 1 from public.profiles p where p.id = u.id)
         and coalesce(h.ultimo, 0) < max_por_persona
         and (h.cuando is null or h.cuando < now() - make_interval(days => espera[h.ultimo]))
       order by coalesce(h.ultimo, 0), u.created_at
       limit cupo
    loop
      lote := lote || jsonb_build_array(public.mail_recordatorio_perfil(r.email, r.siguiente, miembros));
      ids := ids || r.id;
      nums := nums || r.siguiente;
    end loop;

    if coalesce(array_length(ids, 1), 0) = 0 then
      -- Si ya no queda nadie sin perfil con recordatorios pendientes, se borra el programado.
      select count(*) into pendientes
        from auth.users u
       where u.created_at < corte
         and not exists (select 1 from public.profiles p where p.id = u.id)
         and coalesce((select max(rp.numero) from public.recordatorios_perfil rp where rp.user_id = u.id), 0) < max_por_persona;
      if pendientes = 0 then
        begin
          perform cron.unschedule('recordatorio-perfil');
        exception when others then
          null;
        end;
        return 'Terminado: ya no queda nadie por avisar.';
      end if;
      return 'No hay nadie para avisar ahora.';
    end if;

    -- Misma tanda = misma clave: si un reintento repite la llamada, Resend no la manda dos veces.
    encabezados := array[
      extensions.http_header('Authorization', 'Bearer ' || clave),
      extensions.http_header('Idempotency-Key', 'recordatorio-' || md5(array_to_string(ids, ',') || ':' || array_to_string(nums, ',')))
    ];
  end if;

  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  resp := extensions.http((
    'POST',
    'https://api.resend.com/emails/batch',
    encabezados,
    'application/json',
    lote::text
  )::extensions.http_request);

  if resp.status = 409 and prueba is null then
    -- Reintento de una tanda que Resend ya había aceptado (misma Idempotency-Key):
    -- se registra igual para no volver a mandarla.
    for i in 1 .. array_length(ids, 1) loop
      insert into public.recordatorios_perfil (user_id, numero) values (ids[i], nums[i]);
    end loop;
    return 'Esa tanda ya se había mandado: quedó registrada.';
  end if;
  if resp.status <> 200 then
    raise exception 'Resend respondió %: %', resp.status, left(resp.content, 400);
  end if;

  if prueba is not null then
    return 'Prueba enviada a ' || prueba || '. Revisá la bandeja de entrada y también la de spam.';
  end if;

  datos := resp.content::jsonb -> 'data';
  for i in 1 .. array_length(ids, 1) loop
    insert into public.recordatorios_perfil (user_id, numero, resend_id)
    values (ids[i], nums[i], datos -> (i - 1) ->> 'id');
  end loop;
  return 'Enviados: ' || array_length(ids, 1) || ' mails.';
end
$fn$;

revoke all on function public.enviar_recordatorios_perfil(text) from public, anon, authenticated;
revoke all on function public.mail_recordatorio_perfil(text, int, int) from public, anon, authenticated;
