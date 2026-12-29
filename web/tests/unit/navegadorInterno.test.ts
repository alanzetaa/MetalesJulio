import { describe, expect, it } from "vitest";
import { navegadorInterno } from "../../src/utils/navegadorInterno";

describe("navegadorInterno", () => {
  it("reconoce el navegador de adentro de Instagram (Android e iPhone)", () => {
    expect(
      navegadorInterno(
        "Mozilla/5.0 (Linux; Android 13; SM-A135M Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.32.112 Android"
      )
    ).toBe("Instagram");
    expect(
      navegadorInterno(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.24.110"
      )
    ).toBe("Instagram");
  });

  it("reconoce el de Facebook", () => {
    expect(
      navegadorInterno(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0.0.33.116]"
      )
    ).toBe("Facebook");
  });

  it("un navegador común no es interno", () => {
    expect(
      navegadorInterno(
        "Mozilla/5.0 (Linux; Android 13; SM-A135M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
      )
    ).toBeNull();
    expect(
      navegadorInterno(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1"
      )
    ).toBeNull();
  });
});
