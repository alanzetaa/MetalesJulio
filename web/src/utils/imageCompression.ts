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
 */
export async function comprimirImagen(original: File): Promise<File> {
  const file = esHeic(original) ? await convertirHeicAJpeg(original) : original;

  // Los GIF animados pierden la animación si se pasan por canvas -- se
  // suben tal cual. Lo mismo si el navegador no soporta createImageBitmap.
  if (file.type === "image/gif" || typeof createImageBitmap === "undefined") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const { ancho, alto } = calcularDimensionesRedimensionadas(bitmap.width, bitmap.height);

    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, ancho, alto);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", CALIDAD_JPEG));
    if (!blob || blob.size >= file.size) return file;

    const nuevoNombre = file.name.replace(/\.[^./\\]+$/, "") + ".jpg";
    return new File([blob], nuevoNombre, { type: "image/jpeg" });
  } catch {
    // Si algo falla (formato raro, navegador viejo, etc.) se sube la
    // original tal cual -- nunca bloquea la publicación por esto.
    return file;
  }
}
