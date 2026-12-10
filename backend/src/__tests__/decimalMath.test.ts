import {
  bilateralMinMax,
  formatTrimmedDecimal,
  symmetricMinMax,
} from "../services/dimensionalInspection/extraction/decimalMath";

describe("decimalMath", () => {
  it("symmetricMinMax: 99.0 ±0.1 => 98.9 .. 99.1", () => {
    const band = symmetricMinMax("99.0", "0.1");
    expect(band).not.toBeNull();
    expect(band!.min).toBe("98.9");
    expect(band!.max).toBe("99.1");
    expect(band!.nominal).toBe("99.0");
  });

  it("avoids float artifacts on decimal addition", () => {
    const band = symmetricMinMax("0.1", "0.2");
    expect(band!.max).toBe("0.3");
    const down = symmetricMinMax("99.0", "0.1");
    expect(down!.min).toBe("98.9");
  });

  it("formatTrimmedDecimal trims trailing zeros", () => {
    expect(formatTrimmedDecimal("0.745000")).toBe("0.745");
    expect(formatTrimmedDecimal("20.00")).toBe("20");
  });

  it("bilateralMinMax: Ø25.000 +0.000/-0.013", () => {
    const band = bilateralMinMax("25.000", "0.000", "0.013");
    expect(band!.min).toBe("24.987");
    expect(band!.max).toBe("25.000");
    expect(band!.formatRule).toBe("unilateral");
  });

  it("bilateralMinMax: 60.00 +0.03/-0.00", () => {
    const band = bilateralMinMax("60.00", "0.03", "0.00");
    expect(band!.min).toBe("60.00");
    expect(band!.max).toBe("60.03");
    expect(band!.formatRule).toBe("unilateral");
  });

  it("symmetric band display follows nominal precision Ø32.00", () => {
    const band = symmetricMinMax("32.00", "0.02");
    expect(band!.min).toBe("31.98");
    expect(band!.max).toBe("32.02");
  });
});
