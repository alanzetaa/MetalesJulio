/**
 * La dirección que se les manda a Vercel Analytics y Speed Insights, sin datos
 * de nadie: sin el "#access_token=…" con que vuelve el ingreso con Google, sin
 * el código del link para darse de baja de los mails (/baja?t=…) y con el id
 * de los perfiles reemplazado por ":id". Solo se conservan las marcas utm_* de
 * los links (sirven para saber de qué campaña llegó la gente).
 */
const UTM = ["utm_source", "utm_medium", "utm_campaign"];

export function urlParaMedicion(url: string): string {
  try {
    const original = new URL(url);
    const limpia = new URL(original.origin);
    limpia.pathname = original.pathname.replace(/^\/perfil\/[^/]+\/?$/, "/perfil/:id");
    for (const clave of UTM) {
      const valor = original.searchParams.get(clave);
      if (valor) limpia.searchParams.set(clave, valor);
    }
    return limpia.toString();
  } catch {
    // Algo que no es una dirección válida: se manda sin consulta ni hash.
    return url.split(/[?#]/)[0];
  }
}
