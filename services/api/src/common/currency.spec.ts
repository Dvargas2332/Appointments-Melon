import { DEFAULT_CURRENCY, normalizeCurrency, resolveCurrency } from "./currency";

describe("resolveCurrency", () => {
  it("maps Spanish country names", () => {
    expect(resolveCurrency("Costa Rica")).toBe("CRC");
    expect(resolveCurrency("Japón")).toBe("JPY");
    expect(resolveCurrency("México")).toBe("MXN");
    expect(resolveCurrency("España")).toBe("EUR");
  });

  it("maps ISO country codes and English names", () => {
    expect(resolveCurrency("JP")).toBe("JPY");
    expect(resolveCurrency("cr")).toBe("CRC");
    expect(resolveCurrency("United States")).toBe("USD");
  });

  it("ignores accents and casing", () => {
    expect(resolveCurrency("  PERÚ ")).toBe("PEN");
  });

  it("returns the fallback for unknown countries", () => {
    expect(resolveCurrency("Atlantis")).toBe(DEFAULT_CURRENCY);
    expect(resolveCurrency(undefined, "USD")).toBe("USD");
  });
});

describe("normalizeCurrency", () => {
  it("accepts a three letter code and returns it uppercase", () => {
    expect(normalizeCurrency("crc")).toBe("CRC");
  });

  it("rejects anything that is not a currency code", () => {
    expect(normalizeCurrency("colones")).toBeUndefined();
    expect(normalizeCurrency("12")).toBeUndefined();
    expect(normalizeCurrency(null)).toBeUndefined();
  });
});
