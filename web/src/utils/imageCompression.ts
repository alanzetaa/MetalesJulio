const MAX_ANCHO = 1600;
const MAX_ALTO = 1600;
const CALIDAD_JPEG = 0.82;
const HEIC_TIMEOUT_MS = 30_000;

/**
 * Calcula el ancho/alto redimensionado sin pasarse de un máximo, manteniendo
 * la proporción original -- nunca agranda una imagen más chica que el
 * máximo (el mínimo con 1 evita eso). Separado de comprimirImagen() para
 * poder testearlo sin necesitar un navegador de verdad (canvas, etc.).
 */
export function calcularDimensionesRedimensionadas(
  anchoOriginal: number,
  altoOriginal: number,
  maxAncho: number = MAX_ANCHO,
  maxAlto: number = MAX_ALTO
): { ancho: number; alto: number } {
  const escala = Math.min(1, maxAncho / anchoOriginal, maxAlto / altoOriginal);
  return {
    ancho: Math.round(anchoOriginal * escala),
    alto: Math.round(altoOriginal * escala),
  };
}

/**
 * Se lanza cuando una foto HEIC (formato de iPhone) no se pudo convertir a
 * JPEG. Subirla igual dejaría una foto rota para casi todos los que no usan
 * Safari -- ver reglas.md ("Fotos HEIC").
 */
export class FotoNoSoportadaError extends Error {
  constructor() {
    super("No pudimos procesar esa foto (formato HEIC de iPhone). Probá con otra o exportala como JPG.");
    this.name = "FotoNoSoportadaError";
  }
}

/**
 * HEIC/HEIF es el formato por defecto de la cámara del iPhone. Solo Safari
 * lo sabe mostrar: en Chrome/Edge/Firefox una foto así queda rota. Se
 * chequea también la extensión porque en Windows el navegador muchas veces
 * deja el `type` vacío para estos archivos.
 */
export function esHeic(file: Pick<File, "name" | "type">): boolean {
  return /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

async function convertirHeicAJpeg(file: File): Promise<File> {
  try {
    // Import dinámico: la librería pesa ~3MB y solo hace falta cuando
    // alguien elige una foto HEIC. Se usa el build "csp" porque el sitio
    // no permite 'unsafe-eval'; igual corre en un Worker creado desde una
    // URL blob:, por eso vercel.json tiene worker-src 'self' blob:.
    const { heicTo } = await import("heic-to/csp");
    // Con tope de tiempo: si el worker interno de heic-to falla una vez,
    // la librería lo sigue reusando y las conversiones siguientes no
    // terminan nunca (ni resuelven ni fallan) -- sin esto la pantalla
    // quedaría colgada en vez de mostrar el aviso.
    const blob = await Promise.race([
      heicTo({ blob: file, type: "image/jpeg", quality: CALIDAD_JPEG }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), HEIC_TIMEOUT_MS)),
    ]);
    const nuevoNombre = file.name.replace(/\.[^./\\]+$/, "") + ".jpg";
    return new File([blob], nuevoNombre, { type: "image/jpeg" });
  } catch {
    throw new FotoNoSoportadaError();
  }
}

/**
 * Redimensiona y comprime una foto en el navegador antes de subirla, sin
 * ninguna librería externa (Canvas nativo) -- ver reglas.md ("Compresión de
 * fotos"). Las fotos de un celular moderno son mucho más grandes de lo que
 * hace falta para verse bien en una card de la comunidad; esto acorta la
 * subida y la descarga sin que se note diferencia visual real.
 *
 * Las HEIC se convierten primero a JPEG (con la librería heic-to, la única
 * excepción a "sin librerías") y nunca se suben tal cual: si la conversión
 * falla, lanza FotoNoSoportadaError.
 *
 * Si el canvas logra volver a codificar la foto, se sube SIEMPRE esa versión,
 * aunque no salga más liviana que la original: volver a codificarla le borra
 * los datos ocultos de la cámara (EXIF), que pueden traer la ubicación GPS de
 * donde se sacó (muchas veces, la casa o el taller de la persona). Desde que
 * la comunidad es abierta, las fotos las puede ver cualquiera. Si el navegador
 * no puede volver a codificarla, se sube la original, pero si es una JPEG se le
 * sacan antes esos datos (ver sinDatosDeCamara).
 */
export async function comprimirImagen(original: File): Promise<File> {
  const file = esHeic(original) ? await convertirHeicAJpeg(original) : original;

  // Los GIF animados pierden la animación si se pasan por canvas -- se
  // suben tal cual.
  if (file.type === "image/gif") return file;
  if (typeof createImageBitmap === "undefined") return sinDatosDeCamara(file);

  try {
    const bitmap = await createImageBitmap(file);
    const { ancho, alto } = calcularDimensionesRedimensionadas(bitmap.width, bitmap.height);

    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return sinDatosDeCamara(file);
    // JPEG no tiene transparencia: sin este fondo blanco, las partes
    // transparentes de una PNG quedarían negras.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(bitmap, 0, 0, ancho, alto);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", CALIDAD_JPEG));
    if (!blob) return sinDatosDeCamara(file);

    const nuevoNombre = file.name.replace(/\.[^./\\]+$/, "") + ".jpg";
    return new File([blob], nuevoNombre, { type: "image/jpeg" });
  } catch {
    // Si algo falla (formato raro, navegador viejo, etc.) se sube la
    // original -- nunca bloquea la publicación por esto --, pero sin los
    // datos de cámara si es una JPEG.
    return sinDatosDeCamara(file);
  }
}

/**
 * Le saca a una JPEG los segmentos APP1 (marcador 0xFFE1: EXIF y XMP, donde
 * viajan la ubicación GPS, el modelo del celular y la fecha) recorriendo los
 * marcadores desde el comienzo (SOI) hasta el inicio de los datos de la imagen
 * (SOS); de ahí en adelante se copia todo tal cual, sin tocar la imagen.
 * Devuelve los bytes sin cambios si no es una JPEG válida o si no tiene APP1,
 * y null si la JPEG está cortada a la mitad de un segmento.
 *
 * Lo único que se conserva es la orientación (si la foto la tenía y no es la
 * normal): en su lugar va un EXIF mínimo con ese solo dato, para que una foto
 * sacada con el celular vertical no se vea acostada.
 */
export function quitarApp1Jpeg(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> | null {
  // SOI (FFD8) seguido de un marcador.
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return bytes;
  const partes: Uint8Array<ArrayBuffer>[] = [bytes.subarray(0, 2)];
  let quitados = 0;
  let orientacionPuesta = false;
  let pos = 2;
  for (;;) {
    if (pos >= bytes.length || bytes[pos] !== 0xff) return null;
    // Puede haber bytes 0xFF de relleno antes del código del marcador.
    let codigo = pos + 1;
    while (codigo < bytes.length && bytes[codigo] === 0xff) codigo++;
    if (codigo >= bytes.length) return null;
    const marcador = bytes[codigo];
    // SOS (inicio de los datos de la imagen) o EOI: lo que sigue va tal cual.
    if (marcador === 0xda || marcador === 0xd9) {
      partes.push(bytes.subarray(pos));
      break;
    }
    // Marcadores sueltos, sin largo (TEM y RST0-7).
    if (marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      partes.push(bytes.subarray(pos, codigo + 1));
      pos = codigo + 1;
      continue;
    }
    if (codigo + 2 >= bytes.length) return null;
    // El largo incluye sus propios 2 bytes.
    const largo = (bytes[codigo + 1] << 8) | bytes[codigo + 2];
    const fin = codigo + 1 + largo;
    if (largo < 2 || fin > bytes.length) return null;
    if (marcador === 0xe1) {
      quitados++;
      const orientacion = orientacionExif(bytes.subarray(codigo + 3, fin));
      if (orientacion !== null && !orientacionPuesta) {
        partes.push(app1SoloOrientacion(orientacion));
        orientacionPuesta = true;
      }
    } else {
      partes.push(bytes.subarray(pos, fin));
    }
    pos = fin;
  }
  if (quitados === 0) return bytes;
  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    salida.set(p, i);
    i += p.length;
  }
  return salida;
}

/**
 * La orientación (etiqueta EXIF 0x0112) del contenido de un APP1, solo si es
 * un EXIF bien formado y la orientación no es la normal (2 a 8). Cualquier
 * cosa rara devuelve null (y entonces el APP1 se saca entero).
 */
function orientacionExif(datos: Uint8Array): number | null {
  // "Exif\0\0" y después un encabezado TIFF.
  const firma = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  if (datos.length < 6 + 8 || firma.some((b, i) => datos[i] !== b)) return null;
  const tiff = datos.subarray(6);
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return null;
  const u16 = (i: number) => (little ? tiff[i] | (tiff[i + 1] << 8) : (tiff[i] << 8) | tiff[i + 1]);
  const u32 = (i: number) => (little ? u16(i) + u16(i + 2) * 65536 : u16(i) * 65536 + u16(i + 2));
  if (u16(2) !== 42) return null;
  const ifd = u32(4);
  if (ifd < 8 || ifd + 2 > tiff.length) return null;
  const entradas = u16(ifd);
  for (let k = 0; k < entradas; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > tiff.length) return null;
    // Etiqueta 0x0112, tipo SHORT (3), un solo valor: va en los primeros 2 bytes del valor.
    if (u16(e) === 0x0112) {
      if (u16(e + 2) !== 3 || u32(e + 4) !== 1) return null;
      const valor = u16(e + 8);
      return valor >= 2 && valor <= 8 ? valor : null;
    }
  }
  return null;
}

/** Un APP1 EXIF mínimo (big-endian) que solo dice la orientación. */
function app1SoloOrientacion(orientacion: number): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    0xff, 0xe1, 0x00, 0x22, // marcador APP1 y largo (34 bytes, incluido el propio largo)
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // TIFF big-endian, primer IFD en 8
    0x00, 0x01, // una sola entrada
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientacion, 0x00, 0x00, // orientación (SHORT)
    0x00, 0x00, 0x00, 0x00, // no hay otro IFD
  ]);
}

/**
 * La foto original, pero si es una JPEG con EXIF/XMP, sin esos datos (ver
 * quitarApp1Jpeg). Cualquier otra cosa (PNG, WebP, un archivo que no es una
 * JPEG válida) se devuelve como está.
 */
async function sinDatosDeCamara(file: File): Promise<File> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const limpios = quitarApp1Jpeg(bytes);
    if (!limpios || limpios === bytes) return file;
    return new File([limpios], file.name, { type: file.type || "image/jpeg", lastModified: file.lastModified });
  } catch {
    return file;
  }
}
