import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calcularDimensionesRedimensionadas,
  comprimirImagen,
  esHeic,
  quitarApp1Jpeg,
} from "../../src/utils/imageCompression";

describe("calcularDimensionesRedimensionadas", () => {
  it("no agranda una imagen más chica que el máximo", () => {
    expect(calcularDimensionesRedimensionadas(800, 600, 1600, 1600)).toEqual({ ancho: 800, alto: 600 });
  });

  it("achica manteniendo la proporción cuando el ancho excede el máximo", () => {
    expect(calcularDimensionesRedimensionadas(3200, 2400, 1600, 1600)).toEqual({ ancho: 1600, alto: 1200 });
  });

  it("achica según el lado más restrictivo en una foto vertical", () => {
    // 1200x3600 -> el alto manda (3600 > 1200), escala = 1600/3600
    expect(calcularDimensionesRedimensionadas(1200, 3600, 1600, 1600)).toEqual({ ancho: 533, alto: 1600 });
  });

  it("deja igual una imagen exactamente del tamaño máximo", () => {
    expect(calcularDimensionesRedimensionadas(1600, 1600, 1600, 1600)).toEqual({ ancho: 1600, alto: 1600 });
  });
});

describe("esHeic", () => {
  it("detecta HEIC/HEIF por el tipo", () => {
    expect(esHeic({ name: "foto", type: "image/heic" })).toBe(true);
    expect(esHeic({ name: "foto", type: "image/heif" })).toBe(true);
  });

  it("detecta HEIC por la extensión aunque el tipo venga vacío (Windows)", () => {
    expect(esHeic({ name: "IMG_1234.HEIC", type: "" })).toBe(true);
    expect(esHeic({ name: "IMG_1234.heif", type: "" })).toBe(true);
  });

  it("no confunde una JPEG con HEIC", () => {
    expect(esHeic({ name: "heic.jpg", type: "image/jpeg" })).toBe(false);
  });
});

describe("comprimirImagen", () => {
  // jsdom no tiene canvas de verdad: se simula lo justo (createImageBitmap,
  // getContext y toBlob) para probar qué archivo termina subiéndose.
  function simularCanvas(blob: Blob | null) {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 800, height: 600 }));
    const ctx = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (cb: BlobCallback) {
      cb(blob);
    });
    return ctx;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sube la versión vuelta a codificar aunque no sea más liviana (así se borran los datos de ubicación de la foto)", async () => {
    const original = new File([new Uint8Array(100)], "foto.jpg", { type: "image/jpeg" });
    const reCodificada = new Blob([new Uint8Array(500)], { type: "image/jpeg" });
    simularCanvas(reCodificada);
    const resultado = await comprimirImagen(original);
    expect(resultado).not.toBe(original);
    expect(resultado.size).toBe(500);
    expect(resultado.type).toBe("image/jpeg");
    expect(resultado.name).toBe("foto.jpg");
  });

  it("pinta un fondo blanco antes de dibujar (las PNG transparentes no quedan negras)", async () => {
    const original = new File([new Uint8Array(100)], "logo.png", { type: "image/png" });
    const ctx = simularCanvas(new Blob([new Uint8Array(50)], { type: "image/jpeg" }));
    const resultado = await comprimirImagen(original);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(ctx.fillStyle).toBe("#ffffff");
    expect(resultado.name).toBe("logo.jpg");
  });

  it("si el navegador no logra volver a codificarla y no es una JPEG válida, sube la original tal cual", async () => {
    const original = new File([new Uint8Array(100)], "foto.jpg", { type: "image/jpeg" });
    simularCanvas(null);
    expect(await comprimirImagen(original)).toBe(original);
  });

  it("los GIF se suben tal cual (no pierden la animación)", async () => {
    const original = new File([new Uint8Array(100)], "anim.gif", { type: "image/gif" });
    simularCanvas(new Blob([new Uint8Array(10)]));
    expect(await comprimirImagen(original)).toBe(original);
  });
});

// Una JPEG armada a mano, byte por byte: SOI, APP0 (JFIF), APP1 (EXIF con
// "GPS"), DQT, SOS con datos de imagen (que incluyen bytes FF E1 sueltos, que
// NO son un marcador) y EOI.
const SOI = [0xff, 0xd8];
const APP0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
const EXIF = [...new TextEncoder().encode("Exif\0\0GPS -34.6037,-58.3816 iPhone")];
const APP1_EXIF = [0xff, 0xe1, 0x00, EXIF.length + 2, ...EXIF];
const XMP = [...new TextEncoder().encode("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta GPSLatitude/>")];
const APP1_XMP = [0xff, 0xe1, 0x00, XMP.length + 2, ...XMP];
const DQT = [0xff, 0xdb, 0x00, 0x05, 0x00, 0x10, 0x20];
const SOS = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
const DATOS_IMAGEN = [0x12, 0xff, 0x00, 0x34, 0xff, 0xe1, 0x00, 0x04, 0x56, 0x78];
const EOI = [0xff, 0xd9];

function jpeg(...segmentos: number[][]): Uint8Array {
  return Uint8Array.from(segmentos.flat());
}

function contiene(bytes: Uint8Array, texto: string): boolean {
  return new TextDecoder("latin1").decode(bytes).includes(texto);
}

async function bytesDe(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

describe("quitarApp1Jpeg", () => {
  it("saca el APP1 (EXIF) y deja todo lo demás byte por byte igual, incluidos los datos de la imagen", () => {
    const original = jpeg(SOI, APP0, APP1_EXIF, DQT, SOS, DATOS_IMAGEN, EOI);
    expect(contiene(original, "GPS")).toBe(true);
    const limpia = quitarApp1Jpeg(original);
    expect(limpia).toEqual(jpeg(SOI, APP0, DQT, SOS, DATOS_IMAGEN, EOI));
    expect(contiene(limpia as Uint8Array, "GPS")).toBe(false);
  });

  it("saca todos los APP1 (EXIF y XMP), también con bytes FF de relleno antes del marcador", () => {
    const conRelleno = [0xff, ...APP1_XMP];
    const limpia = quitarApp1Jpeg(jpeg(SOI, APP1_EXIF, APP0, conRelleno, DQT, SOS, DATOS_IMAGEN, EOI));
    expect(limpia).toEqual(jpeg(SOI, APP0, DQT, SOS, DATOS_IMAGEN, EOI));
  });

  it("una JPEG sin APP1 vuelve sin cambios (el mismo arreglo)", () => {
    const sinExif = jpeg(SOI, APP0, DQT, SOS, DATOS_IMAGEN, EOI);
    expect(quitarApp1Jpeg(sinExif)).toBe(sinExif);
  });

  it("lo que no es una JPEG vuelve como está", () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    expect(quitarApp1Jpeg(png)).toBe(png);
    const vacio = new Uint8Array(0);
    expect(quitarApp1Jpeg(vacio)).toBe(vacio);
  });

  it("una JPEG cortada a la mitad de un segmento no es válida (null)", () => {
    expect(quitarApp1Jpeg(jpeg(SOI, APP0, APP1_EXIF.slice(0, 10)))).toBeNull();
    expect(quitarApp1Jpeg(jpeg(SOI, APP0, [0x00, 0x00]))).toBeNull();
  });

  // Un EXIF de verdad: encabezado TIFF, la orientación y un puntero a los
  // datos de GPS (que van después, con las coordenadas).
  function app1ExifConOrientacion(orientacion: number, little: boolean): number[] {
    const u16 = (n: number) => (little ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff]);
    const u32 = (n: number) => (little ? [...u16(n & 0xffff), ...u16(n >>> 16)] : [...u16(n >>> 16), ...u16(n & 0xffff)]);
    const gps = [...new TextEncoder().encode("GPS -34.6037,-58.3816")];
    const tiff = [
      ...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8),
      ...u16(2),
      ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientacion), 0, 0,
      ...u16(0x8825), ...u16(4), ...u32(1), ...u32(8 + 2 + 24 + 4),
      ...u32(0),
      ...gps,
    ];
    const datos = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
    return [0xff, 0xe1, (datos.length + 2) >> 8, (datos.length + 2) & 0xff, ...datos];
  }
  function app1Minimo(orientacion: number): number[] {
    return [
      0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
      0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientacion, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];
  }

  it("conserva solo la orientación (para que la foto vertical no se vea acostada) y saca el GPS", () => {
    const original = jpeg(SOI, APP0, app1ExifConOrientacion(6, false), DQT, SOS, DATOS_IMAGEN, EOI);
    expect(contiene(original, "GPS")).toBe(true);
    const limpia = quitarApp1Jpeg(original) as Uint8Array;
    expect(limpia).toEqual(jpeg(SOI, APP0, app1Minimo(6), DQT, SOS, DATOS_IMAGEN, EOI));
    expect(contiene(limpia, "GPS")).toBe(false);
  });

  it("lee la orientación también en EXIF little-endian (Android) y pone un solo EXIF mínimo aunque haya XMP", () => {
    const original = jpeg(SOI, app1ExifConOrientacion(8, true), APP1_XMP, APP0, DQT, SOS, DATOS_IMAGEN, EOI);
    expect(quitarApp1Jpeg(original)).toEqual(jpeg(SOI, app1Minimo(8), APP0, DQT, SOS, DATOS_IMAGEN, EOI));
  });

  it("con la orientación normal (1) no deja ningún EXIF", () => {
    const original = jpeg(SOI, APP0, app1ExifConOrientacion(1, false), DQT, SOS, DATOS_IMAGEN, EOI);
    expect(quitarApp1Jpeg(original)).toEqual(jpeg(SOI, APP0, DQT, SOS, DATOS_IMAGEN, EOI));
  });
});

describe("comprimirImagen: cuando no se puede volver a codificar, nunca sube los datos de cámara de una JPEG", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const conExif = () =>
    new File([jpeg(SOI, APP0, APP1_EXIF, APP1_XMP, DQT, SOS, DATOS_IMAGEN, EOI)], "IMG_0001.jpg", {
      type: "image/jpeg",
    });
  const esperado = jpeg(SOI, APP0, DQT, SOS, DATOS_IMAGEN, EOI);

  it("si el navegador no tiene createImageBitmap", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const resultado = await comprimirImagen(conExif());
    expect(await bytesDe(resultado)).toEqual(esperado);
    expect(resultado.name).toBe("IMG_0001.jpg");
    expect(resultado.type).toBe("image/jpeg");
  });

  it("si falla la decodificación", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("no se pudo")));
    expect(await bytesDe(await comprimirImagen(conExif()))).toEqual(esperado);
  });

  it("si toBlob devuelve null", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 800, height: 600 }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (cb: BlobCallback) {
      cb(null);
    });
    expect(await bytesDe(await comprimirImagen(conExif()))).toEqual(esperado);
  });

  it("si no hay contexto 2d", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 800, height: 600 }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(await bytesDe(await comprimirImagen(conExif()))).toEqual(esperado);
  });

  it("una JPEG sin datos de cámara se sube tal cual, y un GIF también", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const limpia = new File([esperado], "foto.jpg", { type: "image/jpeg" });
    expect(await comprimirImagen(limpia)).toBe(limpia);
    const gif = new File([Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])], "anim.gif", { type: "image/gif" });
    expect(await comprimirImagen(gif)).toBe(gif);
  });
});
