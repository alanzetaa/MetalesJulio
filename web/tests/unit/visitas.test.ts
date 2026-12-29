import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/supabaseClient", () => ({
  supabase: { rpc: vi.fn() },
}));

import {
  armarParametros,
  clasificarOrigen,
  debeRegistrar,
  detectarDispositivo,
  esRobot,
  hostDe,
  idsDeVisita,
  normalizarRuta,
  origenDe,
  referenteDe,
  registrarEvento,
} from "../../src/lib/visitas";
import { supabase } from "../../src/lib/supabaseClient";

const UA_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0";
const UA_FACEBOOK_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A145M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.0;]";
const UA_ANDROID_CEL =
  "Mozilla/5.0 (Linux; Android 14; SM-A145M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
const UA_ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const UA_IPAD_NUEVO =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const UA_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const PERFIL = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

describe("normalizarRuta", () => {
  it("cambia el id del perfil por :id y lo devuelve aparte, en minúscula", () => {
    expect(normalizarRuta(`/perfil/${PERFIL.toUpperCase()}`)).toEqual({ ruta: "/perfil/:id", perfilId: PERFIL });
  });

  it("acepta las páginas conocidas, con o sin barra final", () => {
    expect(normalizarRuta("/")).toEqual({ ruta: "/", perfilId: null });
    expect(normalizarRuta("/buscar")).toEqual({ ruta: "/buscar", perfilId: null });
    expect(normalizarRuta("/buscar/")).toEqual({ ruta: "/buscar", perfilId: null });
    expect(normalizarRuta("/perfil")).toEqual({ ruta: "/perfil", perfilId: null });
    expect(normalizarRuta("/admin/estadisticas")).toEqual({ ruta: "/admin/estadisticas", perfilId: null });
  });

  it("no anota /baja (llega desde el link de un mail) ni direcciones desconocidas", () => {
    expect(normalizarRuta("/baja")).toBeNull();
    expect(normalizarRuta("/cualquier-cosa")).toBeNull();
    expect(normalizarRuta("/perfil/no-es-un-id")).toBeNull();
    expect(normalizarRuta(`/perfil/${PERFIL}/extra`)).toBeNull();
  });
});

describe("hostDe", () => {
  it("se queda solo con el dominio, en minúscula", () => {
    expect(hostDe("https://L.Instagram.com/?u=https%3A%2F%2Fwww.comunidad")).toBe("l.instagram.com");
    expect(hostDe("https://www.google.com.ar/search?q=metales")).toBe("www.google.com.ar");
  });

  it("devuelve null si no hay sitio anterior o no se entiende", () => {
    expect(hostDe("")).toBeNull();
    expect(hostDe("no es una url")).toBeNull();
  });
});

describe("clasificarOrigen", () => {
  const base = { utmSource: null, userAgent: UA_IPHONE, referrerHost: null, propioHost: "www.comunidadmetalesjulio.com.ar" };

  it("sin sitio anterior es directo", () => {
    expect(clasificarOrigen(base)).toBe("directo");
  });

  it("la marca utm_source del link manda sobre todo lo demás", () => {
    expect(clasificarOrigen({ ...base, utmSource: "IG", referrerHost: "www.google.com" })).toBe("instagram");
    expect(clasificarOrigen({ ...base, utmSource: "email" })).toBe("mail");
    expect(clasificarOrigen({ ...base, utmSource: "wa" })).toBe("whatsapp");
    expect(clasificarOrigen({ ...base, utmSource: "volante" })).toBe("otro");
  });

  it("reconoce el navegador de adentro de Instagram y de Facebook aunque no avisen de dónde vienen", () => {
    expect(clasificarOrigen({ ...base, userAgent: UA_INSTAGRAM })).toBe("instagram");
    expect(clasificarOrigen({ ...base, userAgent: UA_FACEBOOK_ANDROID })).toBe("facebook");
  });

  it("clasifica por el sitio anterior", () => {
    expect(clasificarOrigen({ ...base, referrerHost: "l.instagram.com" })).toBe("instagram");
    expect(clasificarOrigen({ ...base, referrerHost: "lm.facebook.com" })).toBe("facebook");
    expect(clasificarOrigen({ ...base, referrerHost: "www.google.com.ar" })).toBe("google");
    expect(clasificarOrigen({ ...base, referrerHost: "mail.google.com" })).toBe("mail");
    expect(clasificarOrigen({ ...base, referrerHost: "outlook.live.com" })).toBe("mail");
    expect(clasificarOrigen({ ...base, referrerHost: "web.whatsapp.com" })).toBe("whatsapp");
    expect(clasificarOrigen({ ...base, referrerHost: "www.tiendametalesjulio.com.ar" })).toBe("otro");
  });

  it("venir del mismo sitio cuenta como directo", () => {
    expect(clasificarOrigen({ ...base, referrerHost: "www.comunidadmetalesjulio.com.ar" })).toBe("directo");
  });

  it("no confunde dominios que solo se parecen", () => {
    expect(clasificarOrigen({ ...base, referrerHost: "noinstagram.com" })).toBe("otro");
    expect(clasificarOrigen({ ...base, referrerHost: "google.com.falso.net" })).toBe("otro");
  });
});

describe("detectarDispositivo", () => {
  it("distingue celular, tablet y compu", () => {
    expect(detectarDispositivo(UA_IPHONE, 5)).toBe("celular");
    expect(detectarDispositivo(UA_ANDROID_CEL, 5)).toBe("celular");
    expect(detectarDispositivo(UA_ANDROID_TABLET, 5)).toBe("tablet");
    expect(detectarDispositivo(UA_IPAD_NUEVO, 5)).toBe("tablet");
    expect(detectarDispositivo(UA_IPAD_NUEVO, 0)).toBe("compu");
    expect(detectarDispositivo(UA_WINDOWS, 0)).toBe("compu");
  });
});

describe("esRobot", () => {
  it("descarta navegadores automatizados y robots de vistas previas", () => {
    expect(esRobot(UA_WINDOWS, true)).toBe(true);
    expect(esRobot("Googlebot/2.1 (+http://www.google.com/bot.html)", false)).toBe(true);
    expect(esRobot("facebookexternalhit/1.1", false)).toBe(true);
    expect(esRobot("WhatsApp/2.23.20.0", false)).toBe(true);
    expect(esRobot("Mozilla/5.0 HeadlessChrome/124.0", false)).toBe(true);
  });

  it("deja pasar a la gente, incluido el navegador de Instagram", () => {
    expect(esRobot(UA_IPHONE, false)).toBe(false);
    expect(esRobot(UA_INSTAGRAM, false)).toBe(false);
    expect(esRobot(UA_FACEBOOK_ANDROID, false)).toBe(false);
    expect(esRobot(UA_WINDOWS, false)).toBe(false);
  });

  it("no descarta los celulares CUBOT (su user agent dice 'CUBOT', que contiene 'bot')", () => {
    for (const ua of [
      "Mozilla/5.0 (Linux; Android 11; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; CUBOT KINGKONG 5 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 9; Cubot P30 Build/PPR1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
    ]) {
      expect(esRobot(ua, false), ua).toBe(false);
      expect(detectarDispositivo(ua, 5), ua).toBe("celular");
    }
    // Un robot sigue siendo robot aunque diga CUBOT en algún lado.
    expect(esRobot("Googlebot/2.1 CUBOT", false)).toBe(true);
  });
});

describe("referenteDe y origenDe (de dónde llegó, según document.referrer)", () => {
  const PROPIO = "www.comunidadmetalesjulio.com.ar";
  const base = { utmSource: null, userAgent: UA_ANDROID_CEL, propioHost: PROPIO };

  it("la vuelta del login con Google no cuenta como sitio anterior (ni Google ni Supabase)", () => {
    for (const referrer of [
      "https://accounts.google.com/",
      "https://accounts.google.com/o/oauth2/v2/auth?client_id=x",
      "https://makuoimgqzquewifvuse.supabase.co/auth/v1/callback?code=x",
      "https://supabase.co/",
    ]) {
      expect(referenteDe(referrer), referrer).toBeNull();
      expect(origenDe({ ...base, referrer }), referrer).toEqual({ origen: "directo", referente: null });
      expect(clasificarOrigen({ ...base, referrerHost: hostDe(referrer) }), referrer).toBe("directo");
    }
    // El buscador de Google sigue siendo Google.
    expect(origenDe({ ...base, referrer: "https://www.google.com.ar/" })).toEqual({
      origen: "google",
      referente: "www.google.com.ar",
    });
    // Y un dominio que solo se parece no se ignora.
    expect(referenteDe("https://supabase.co.falso.net/")).toBe("supabase.co.falso.net");
  });

  it("reconoce las apps de Android que avisan 'android-app://' y anota el nombre del paquete", () => {
    const casos: Array<[string, string]> = [
      ["com.whatsapp", "whatsapp"],
      ["com.whatsapp.w4b", "whatsapp"],
      ["com.instagram.android", "instagram"],
      ["com.facebook.katana", "facebook"],
      ["com.facebook.orca", "facebook"],
      ["com.facebook.lite", "facebook"],
      ["com.google.android.gm", "mail"],
      ["com.google.android.googlequicksearchbox", "google"],
    ];
    for (const [paquete, origen] of casos) {
      for (const referrer of [`android-app://${paquete}/`, `android-app://${paquete}`, `android-app://${paquete}/https/www.google.com/`]) {
        expect(referenteDe(referrer), referrer).toBe(paquete);
        expect(origenDe({ ...base, referrer }), referrer).toEqual({ origen, referente: paquete });
      }
    }
  });

  it("una app de Android desconocida queda como 'otro', con su paquete", () => {
    expect(origenDe({ ...base, referrer: "android-app://org.telegram.messenger/" })).toEqual({
      origen: "otro",
      referente: "org.telegram.messenger",
    });
    // Un nombre que existe en cualquier objeto no confunde la búsqueda.
    expect(clasificarOrigen({ ...base, referrerHost: "constructor" })).toBe("otro");
  });

  it("sin sitio anterior o desde el propio sitio es directo y no anota referente", () => {
    expect(origenDe({ ...base, referrer: "" })).toEqual({ origen: "directo", referente: null });
    expect(origenDe({ ...base, referrer: `https://${PROPIO}/buscar` })).toEqual({ origen: "directo", referente: null });
  });
});

describe("debeRegistrar", () => {
  it("solo en el sitio de producción", () => {
    expect(debeRegistrar("www.comunidadmetalesjulio.com.ar", true)).toBe(true);
    expect(debeRegistrar("comunidadmetalesjulio.com.ar", true)).toBe(true);
    expect(debeRegistrar("metalesjulio.vercel.app", true)).toBe(true);
  });

  it("nunca en desarrollo, localhost ni en las vistas previas de Vercel", () => {
    expect(debeRegistrar("www.comunidadmetalesjulio.com.ar", false)).toBe(false);
    expect(debeRegistrar("localhost", true)).toBe(false);
    expect(debeRegistrar("metales-julio-git-rama-alan.vercel.app", true)).toBe(false);
    expect(debeRegistrar("comunidadmetalesjulio.com.ar.falso.com", true)).toBe(false);
  });
});

describe("idsDeVisita", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const instagram = () => ({ origen: "instagram" as const, referente: "l.instagram.com" });
  const directo = () => ({ origen: "directo" as const, referente: null });

  it("la primera vez crea visitante y sesión, y guarda el origen", () => {
    const a = idsDeVisita(1_000_000, instagram);
    expect(a.visitante).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.sesion).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.sesion).not.toBe(a.visitante);
    expect(a.origen).toBe("instagram");
  });

  it("dentro de los 30 minutos sigue la misma sesión y el mismo origen, aunque la página se recargue", () => {
    const a = idsDeVisita(1_000_000, instagram);
    const b = idsDeVisita(1_000_000 + 29 * 60 * 1000, directo);
    expect(b.visitante).toBe(a.visitante);
    expect(b.sesion).toBe(a.sesion);
    expect(b.origen).toBe("instagram");
    expect(b.referente).toBe("l.instagram.com");
  });

  it("pasados 30 minutos sin actividad empieza una sesión nueva, con el mismo visitante", () => {
    const a = idsDeVisita(1_000_000, instagram);
    const b = idsDeVisita(1_000_000 + 31 * 60 * 1000, directo);
    expect(b.visitante).toBe(a.visitante);
    expect(b.sesion).not.toBe(a.sesion);
    expect(b.origen).toBe("directo");
  });

  it("si lo guardado está roto o adulterado, arranca de cero sin fallar", () => {
    window.localStorage.setItem("mj_visitas", "{esto no es json");
    expect(idsDeVisita(1_000_000, directo).visitante).toMatch(/^[0-9a-f-]{36}$/);
    window.localStorage.setItem("mj_visitas", JSON.stringify({ visitante: "<script>", sesion: 3, ultima: "x" }));
    const c = idsDeVisita(1_000_000, directo);
    expect(c.visitante).toMatch(/^[0-9a-f-]{36}$/);
    expect(c.sesion).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("una hora guardada en el futuro no estira la sesión", () => {
    const a = idsDeVisita(5_000_000, instagram);
    const b = idsDeVisita(1_000_000, directo);
    expect(b.sesion).not.toBe(a.sesion);
  });

  it("no usa una clave que el sitio borra al cargar (las que contienen 'supabase' o empiezan con 'sb-')", () => {
    idsDeVisita(1_000_000, directo);
    const claves = Object.keys(window.localStorage);
    expect(claves).toEqual(["mj_visitas"]);
    expect(claves.some((k) => k.includes("supabase") || k.startsWith("sb-"))).toBe(false);
  });
});

describe("registrarEvento", () => {
  it("fuera de producción no manda nada (tests y localhost)", () => {
    registrarEvento("vista", { pathname: "/buscar" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});

describe("clasificarOrigen: los Google de cada país", () => {
  const base = { utmSource: null, userAgent: UA_WINDOWS, propioHost: "www.comunidadmetalesjulio.com.ar" };
  it("reconoce google.com, google.com.ar, google.es y google.co.uk", () => {
    for (const host of ["www.google.com", "www.google.com.ar", "google.es", "www.google.co.uk"]) {
      expect(clasificarOrigen({ ...base, referrerHost: host }), host).toBe("google");
    }
  });
});

describe("armarParametros (lo que se le manda a registrar_evento)", () => {
  const IDS = {
    visitante: "11111111-2222-4333-8444-555555555555",
    sesion: "66666666-7777-4888-9999-000000000000",
    origen: "instagram" as const,
    referente: "l.instagram.com",
  };
  // Los mismos formatos que exige la base (supabase/comunidad-abierta.sql).
  const RUTA_SQL = /^\/[a-z/:-]{0,39}$/;
  const DETALLE_SQL = /^[a-z_]{1,20}$/;
  const ORIGENES_SQL = ["directo", "instagram", "facebook", "whatsapp", "google", "mail", "otro"];
  const DISPOSITIVOS_SQL = ["celular", "tablet", "compu"];

  it("tiene exactamente los nueve parámetros de la función de la base, con esos nombres", () => {
    const p = armarParametros({
      evento: "vista",
      ruta: normalizarRuta("/buscar"),
      detalle: null,
      ids: IDS,
      dispositivo: "celular",
    });
    expect(Object.keys(p).sort()).toEqual(
      [
        "p_detalle",
        "p_dispositivo",
        "p_evento",
        "p_origen",
        "p_perfil",
        "p_referente",
        "p_ruta",
        "p_sesion",
        "p_visitante",
      ].sort()
    );
    expect(p).toEqual({
      p_visitante: IDS.visitante,
      p_sesion: IDS.sesion,
      p_evento: "vista",
      p_ruta: "/buscar",
      p_detalle: null,
      p_origen: "instagram",
      p_referente: "l.instagram.com",
      p_dispositivo: "celular",
      p_perfil: null,
    });
  });

  it("un perfil manda la ruta genérica y el id aparte", () => {
    const p = armarParametros({
      evento: "vista",
      ruta: normalizarRuta(`/perfil/${PERFIL}`),
      detalle: null,
      ids: IDS,
      dispositivo: "compu",
    });
    expect(p.p_ruta).toBe("/perfil/:id");
    expect(p.p_perfil).toBe(PERFIL);
  });

  it("todas las rutas conocidas, los detalles, orígenes y dispositivos pasan los formatos de la base", () => {
    const rutas = [
      "/",
      "/buscar",
      "/guardados",
      "/publicaciones",
      "/mensajes",
      "/perfil",
      `/perfil/${PERFIL}`,
      "/admin",
      "/admin/seguridad",
      "/admin/estadisticas",
      "/suspendido",
    ];
    for (const r of rutas) {
      const p = armarParametros({ evento: "vista", ruta: normalizarRuta(r), detalle: null, ids: IDS, dispositivo: "compu" });
      expect(p.p_ruta).toMatch(RUTA_SQL);
    }
    for (const d of ["me_gusta", "guardar", "mensaje"] as const) {
      const p = armarParametros({ evento: "sin_cuenta", ruta: null, detalle: d, ids: IDS, dispositivo: "tablet" });
      expect(p.p_detalle).toMatch(DETALLE_SQL);
      expect(p.p_ruta).toBeNull();
    }
    for (const o of ORIGENES_SQL) {
      const origen = clasificarOrigen({ utmSource: o, userAgent: "", referrerHost: null, propioHost: "x.com" });
      expect(ORIGENES_SQL).toContain(origen);
    }
    for (const ua of [UA_IPHONE, UA_ANDROID_TABLET, UA_WINDOWS, UA_IPAD_NUEVO]) {
      expect(DISPOSITIVOS_SQL).toContain(detectarDispositivo(ua, 5));
    }
  });
});
