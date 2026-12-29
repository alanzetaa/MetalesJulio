import { describe, expect, it } from "vitest";
import { urlParaMedicion } from "../../src/utils/urlParaMedicion";

const SITIO = "https://www.comunidadmetalesjulio.com.ar";

describe("urlParaMedicion (lo que se manda a Vercel Analytics)", () => {
  it("saca el token con que vuelve el ingreso con Google", () => {
    expect(urlParaMedicion(`${SITIO}/#access_token=eyJabc&refresh_token=r&type=bearer`)).toBe(`${SITIO}/`);
  });

  it("saca el código del link para darse de baja", () => {
    expect(urlParaMedicion(`${SITIO}/baja?t=9f8e7d6c5b4a`)).toBe(`${SITIO}/baja`);
  });

  it("reemplaza el id del perfil por :id", () => {
    expect(urlParaMedicion(`${SITIO}/perfil/3f2a1b4c-5d6e-4f70-8a9b-000000000001`)).toBe(`${SITIO}/perfil/:id`);
    expect(urlParaMedicion(`${SITIO}/perfil/3f2a1b4c-5d6e-4f70-8a9b-000000000001/`)).toBe(`${SITIO}/perfil/:id`);
  });

  it("conserva solo las marcas utm de campaña", () => {
    expect(urlParaMedicion(`${SITIO}/buscar?utm_source=instagram&utm_campaign=reel5&otra=x`)).toBe(
      `${SITIO}/buscar?utm_source=instagram&utm_campaign=reel5`
    );
  });

  it("deja igual una página común", () => {
    expect(urlParaMedicion(`${SITIO}/buscar`)).toBe(`${SITIO}/buscar`);
  });
});
