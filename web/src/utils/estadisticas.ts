/**
 * Lo que devuelve admin_estadisticas() (ver supabase/comunidad-abierta.sql),
 * normalizado: cualquier dato que falte o venga con otra forma queda en 0 o
 * en una lista vacía, para que la pantalla de HQ nunca se rompa por un campo
 * de menos (por ejemplo, si la base tiene una versión vieja de la función).
 */

export interface DiaVisitas {
  dia: string;
  personas: number;
  conSesion: number;
  vieronTrabajos: number;
  vistas: number;
}

export interface DiaRegistros {
  dia: string;
  cuentas: number;
  perfiles: number;
}

export interface DiaMensajes {
  dia: string;
  mensajes: number;
}

export interface Fila {
  clave: string;
  valor: number;
}

export interface PerfilVisto {
  id: string;
  nombre: string;
  apellido: string;
  personas: number;
}

export interface Invitaciones {
  activo: boolean;
  frenadoMotivo: string | null;
  frenadoAt: string | null;
  topeDiario: number;
  enviadas: number;
  enviadas24h: number;
  pendientes: number;
  bajas: number;
  rebotes: number;
  quejas: number;
  seSumaron: number;
}

export interface Recordatorios {
  enviados: number;
  personas: number;
  completaron: number;
}

export interface Estadisticas {
  generadoAt: string | null;
  dias: number;
  desde: string | null;
  hasta: string | null;
  visitas: {
    personas: number;
    /** Entraron con su cuenta (ver admin_estadisticas, "por_visitante"). */
    conSesion: number;
    /** Pasaron por Buscar o por un perfil. */
    vieronTrabajos: number;
    /** No pasaron de la portada. */
    soloPortada: number;
    /**
     * false si la base todavía tiene la función de antes del 31/12/2026 (sin
     * "vieron los trabajos"): falta correr supabase/estadisticas-hoy.sql.
     */
    conDesglose: boolean;
    sesiones: number;
    vistas: number;
    /** Primer día con visitas anotadas ("AAAA-MM-DD"), o null si no hay ninguna. */
    medicionDesde: string | null;
    hoy: { personas: number; conSesion: number; vistas: number };
    serie: DiaVisitas[];
    /** Tope de registros por día (freno de la base); 0 si la función no lo informa. */
    topeDiario: number;
    /** Días del período en que se llegó al tope (ese día no se contó todo). */
    diasTope: string[];
    /** Visitas (no visitantes) por origen: lo que se mostraba antes del 31/12/2026. */
    origenes: Fila[];
    /** Visitantes por origen (de dónde llegó cada uno la primera vez en el período). */
    origenesPersonas: Fila[];
    referentes: Fila[];
    dispositivos: Fila[];
    paginas: Fila[];
    perfiles: PerfilVisto[];
    embudo: {
      nuevos: number;
      intentaron: number;
      abrieronRegistro: number;
      seRegistraron: number;
      cuentas: number;
      origenes: Fila[];
    };
  };
  registros: {
    cuentasTotal: number;
    perfilesTotal: number;
    aMedias: number;
    cuentasPeriodo: number;
    perfilesPeriodo: number;
    serie: DiaRegistros[];
  };
  comunidad: {
    publicacionesActivas: number;
    ofrezco: number;
    busco: number;
    publicacionesPeriodo: number;
    mensajesPeriodo: number;
    conversacionesPeriodo: number;
    likesPeriodo: number;
    serieMensajes: DiaMensajes[];
    rubros: Fila[];
    provincias: Fila[];
  };
  invitaciones: Invitaciones | null;
  recordatorios: Recordatorios | null;
}

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}

function lista(v: unknown): Obj[] {
  return Array.isArray(v) ? v.map(obj) : [];
}

/** Números que llegan como número o como texto ("12"); cualquier otra cosa es 0. */
function num(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function texto(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** Solo fechas con forma "AAAA-MM-DD"; lo demás se descarta. */
function dias(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
}

function filas(v: unknown, claveCampo: string, valorCampo: string): Fila[] {
  return lista(v)
    .map((x) => ({ clave: texto(x[claveCampo]) ?? "", valor: num(x[valorCampo]) }))
    .filter((f) => f.clave !== "");
}

export function normalizarEstadisticas(raw: unknown): Estadisticas {
  const r = obj(raw);
  const v = obj(r.visitas);
  const hoy = obj(v.hoy);
  const emb = obj(v.embudo);
  const reg = obj(r.registros);
  const com = obj(r.comunidad);
  const inv = r.invitaciones == null ? null : obj(r.invitaciones);
  const rec = r.recordatorios == null ? null : obj(r.recordatorios);

  return {
    generadoAt: texto(r.generado_at),
    dias: num(r.dias),
    desde: texto(r.desde),
    hasta: texto(r.hasta),
    visitas: {
      personas: num(v.personas),
      conSesion: num(v.con_sesion),
      vieronTrabajos: num(v.vieron_trabajos),
      soloPortada: num(v.solo_portada),
      conDesglose: "vieron_trabajos" in v,
      sesiones: num(v.sesiones),
      vistas: num(v.vistas),
      medicionDesde: dias([v.medicion_desde])[0] ?? null,
      hoy: { personas: num(hoy.personas), conSesion: num(hoy.con_sesion), vistas: num(hoy.vistas) },
      serie: lista(v.serie)
        .filter((d) => texto(d.dia))
        .map((d) => ({
          dia: texto(d.dia) as string,
          personas: num(d.personas),
          conSesion: num(d.con_sesion),
          vieronTrabajos: num(d.vieron_trabajos),
          vistas: num(d.vistas),
        })),
      topeDiario: num(v.tope_diario),
      diasTope: dias(v.dias_tope),
      origenes: filas(v.origenes, "origen", "sesiones"),
      origenesPersonas: filas(v.origenes_personas, "origen", "personas"),
      referentes: filas(v.referentes, "referente", "sesiones"),
      dispositivos: filas(v.dispositivos, "dispositivo", "personas"),
      paginas: filas(v.paginas, "ruta", "vistas"),
      perfiles: lista(v.perfiles)
        .filter((p) => texto(p.id))
        .map((p) => ({
          id: texto(p.id) as string,
          nombre: texto(p.nombre) ?? "",
          apellido: texto(p.apellido) ?? "",
          personas: num(p.personas),
        })),
      embudo: {
        nuevos: num(emb.nuevos),
        intentaron: num(emb.intentaron),
        abrieronRegistro: num(emb.abrieron_registro),
        seRegistraron: num(emb.se_registraron),
        cuentas: num(emb.cuentas),
        origenes: filas(emb.origenes, "origen", "personas"),
      },
    },
    registros: {
      cuentasTotal: num(reg.cuentas_total),
      perfilesTotal: num(reg.perfiles_total),
      aMedias: num(reg.a_medias),
      cuentasPeriodo: num(reg.cuentas_periodo),
      perfilesPeriodo: num(reg.perfiles_periodo),
      serie: lista(reg.serie)
        .filter((d) => texto(d.dia))
        .map((d) => ({ dia: texto(d.dia) as string, cuentas: num(d.cuentas), perfiles: num(d.perfiles) })),
    },
    comunidad: {
      publicacionesActivas: num(com.publicaciones_activas),
      ofrezco: num(com.ofrezco),
      busco: num(com.busco),
      publicacionesPeriodo: num(com.publicaciones_periodo),
      mensajesPeriodo: num(com.mensajes_periodo),
      conversacionesPeriodo: num(com.conversaciones_periodo),
      likesPeriodo: num(com.likes_periodo),
      serieMensajes: lista(com.serie_mensajes)
        .filter((d) => texto(d.dia))
        .map((d) => ({ dia: texto(d.dia) as string, mensajes: num(d.mensajes) })),
      rubros: filas(com.rubros, "rubro", "cantidad"),
      provincias: filas(com.provincias, "provincia", "cantidad"),
    },
    invitaciones: inv
      ? {
          activo: inv.activo === true,
          frenadoMotivo: texto(inv.frenado_motivo),
          frenadoAt: texto(inv.frenado_at),
          topeDiario: num(inv.tope_diario),
          enviadas: num(inv.enviadas),
          enviadas24h: num(inv.enviadas_24h),
          pendientes: num(inv.pendientes),
          bajas: num(inv.bajas),
          rebotes: num(inv.rebotes),
          quejas: num(inv.quejas),
          seSumaron: num(inv.se_sumaron),
        }
      : null,
    recordatorios: rec
      ? { enviados: num(rec.enviados), personas: num(rec.personas), completaron: num(rec.completaron) }
      : null,
  };
}

/** "45%" (redondeado); "—" si no hay base para calcularlo. */
export function porcentaje(parte: number, total: number): string {
  if (!total) return "—";
  return `${Math.round((parte / total) * 100)}%`;
}

const NOMBRE_ORIGEN: Record<string, string> = {
  directo: "Directo o sin dato",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  google: "Google",
  mail: "Mail",
  otro: "Otros sitios",
  desconocido: "Sin dato",
};

export function nombreOrigen(clave: string): string {
  return NOMBRE_ORIGEN[clave] ?? clave;
}

const DESDE_ORIGEN: Record<string, string> = {
  directo: "directo o sin dato",
  instagram: "desde Instagram",
  facebook: "desde Facebook",
  whatsapp: "desde WhatsApp",
  google: "desde Google",
  mail: "desde un mail",
  otro: "desde otro sitio",
};

/** De dónde llegó un visitante, para leer en un renglón: "desde Instagram". */
export function desdeOrigen(clave: string | null): string | null {
  if (!clave) return null;
  return DESDE_ORIGEN[clave] ?? `desde ${clave}`;
}

/** Un visitante de la lista de "Quiénes entraron" (sin nombre: ver admin_visitantes()). */
export interface Visitante {
  primera: string;
  ultima: string;
  veces: number;
  paginas: number;
  perfiles: number;
  vioTrabajos: boolean;
  soloPortada: boolean;
  conCuenta: boolean;
  cuentaNueva: boolean;
  intento: boolean;
  abrioRegistro: boolean;
  dispositivo: string | null;
  origen: string | null;
}

export interface MiembroConectado {
  id: string;
  nombre: string;
  apellido: string;
  ultimaActividad: string;
}

export interface QuienesEntraron {
  dias: number;
  desde: string | null;
  hasta: string | null;
  /** Cuántas filas trae cada lista como mucho (las más recientes). */
  tope: number;
  visitantes: { total: number; filas: Visitante[] };
  miembros: { total: number; filas: MiembroConectado[] };
}

/** Lo que devuelve admin_visitantes() (supabase/estadisticas-hoy.sql), normalizado como el resto. */
export function normalizarQuienesEntraron(raw: unknown): QuienesEntraron {
  const r = obj(raw);
  const vis = obj(r.visitantes);
  const mie = obj(r.miembros);
  return {
    dias: num(r.dias),
    desde: texto(r.desde),
    hasta: texto(r.hasta),
    tope: num(r.tope),
    visitantes: {
      total: num(vis.total),
      filas: lista(vis.filas)
        .filter((f) => texto(f.primera))
        .map((f) => ({
          primera: texto(f.primera) as string,
          ultima: texto(f.ultima) ?? (texto(f.primera) as string),
          veces: num(f.veces),
          paginas: num(f.paginas),
          perfiles: num(f.perfiles),
          vioTrabajos: f.vio_trabajos === true,
          soloPortada: f.solo_portada === true,
          conCuenta: f.con_cuenta === true,
          cuentaNueva: f.cuenta_nueva === true,
          intento: f.intento === true,
          abrioRegistro: f.abrio_registro === true,
          dispositivo: texto(f.dispositivo),
          origen: texto(f.origen),
        })),
    },
    miembros: {
      total: num(mie.total),
      filas: lista(mie.filas)
        .filter((m) => texto(m.id) && texto(m.ultima_actividad))
        .map((m) => ({
          id: texto(m.id) as string,
          nombre: texto(m.nombre) ?? "",
          apellido: texto(m.apellido) ?? "",
          ultimaActividad: texto(m.ultima_actividad) as string,
        })),
    },
  };
}

const NOMBRE_DISPOSITIVO: Record<string, string> = { celular: "Celular", tablet: "Tablet", compu: "Computadora" };

export function nombreDispositivo(clave: string): string {
  return NOMBRE_DISPOSITIVO[clave] ?? clave;
}

const NOMBRE_PAGINA: Record<string, string> = {
  "/": "Portada",
  "/buscar": "Buscar en la comunidad",
  "/perfil/:id": "Perfiles públicos",
  "/perfil": "Mi perfil",
  "/guardados": "Favoritos",
  "/publicaciones": "Mis publicaciones",
  "/mensajes": "Mensajes",
  "/admin": "HQ Metales",
  "/admin/estadisticas": "HQ: Estadísticas",
  "/admin/seguridad": "HQ: Seguridad",
  "/suspendido": "Cuenta suspendida",
};

export function nombrePagina(ruta: string): string {
  return NOMBRE_PAGINA[ruta] ?? ruta;
}

const DIAS_SEMANA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-12-22" → "lun 22/12". La fecha ya viene cortada en hora argentina. */
export function etiquetaDia(dia: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!m) return dia;
  const fecha = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${DIAS_SEMANA[fecha.getUTCDay()]} ${m[3]}/${m[2]}`;
}

export function formatoNumero(n: number): string {
  return n.toLocaleString("es-AR");
}

/** "1 visita" / "3 visitas": el número con la palabra en singular o plural. */
export function cuantos(n: number, singular: string, plural: string): string {
  return `${formatoNumero(n)} ${n === 1 ? singular : plural}`;
}

const ZONA = "America/Argentina/Buenos_Aires";

/**
 * Día ("AAAA-MM-DD") y hora ("17:05", 24 h) de un momento, en hora
 * argentina; null si la fecha no se entiende.
 */
export function diaYHoraArgentina(iso: string | null): { dia: string; hora: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((p) => p.type === tipo)?.value ?? "";
  return { dia: `${parte("year")}-${parte("month")}-${parte("day")}`, hora: `${parte("hour")}:${parte("minute")}` };
}

/**
 * Escalones "redondos" para el eje: 1, 2, 5, 10, 20, 25, 50... Siempre
 * enteros: se cuentan personas y mensajes, así que un eje con "2,5" no tiene
 * sentido (el 2,5 solo se usa desde 25 para arriba).
 */
function escalon(maximo: number): number {
  if (maximo <= 4) return 1;
  const bruto = maximo / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const paso = m * potencia;
    if (!Number.isInteger(paso)) continue;
    if (paso >= bruto) return paso;
  }
  return 10 * potencia;
}

/** Marcas del eje vertical, de 0 a un tope redondo que cubre el máximo. */
export function ejeDe(maximo: number): number[] {
  const paso = escalon(Math.max(maximo, 1));
  const tope = Math.max(paso, Math.ceil(maximo / paso) * paso);
  const marcas: number[] = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push(Math.round(v * 100) / 100);
  return marcas;
}
