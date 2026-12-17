import {
  generateVendorNdaRawToken,
  hashVendorNdaToken,
  timingSafeEqualHex,
} from "../services/vendorNdaToken.service";

describe("vendor NDA token helpers", () => {
  it("generates url-safe tokens with sufficient entropy", () => {
    const a = generateVendorNdaRawToken();
    const b = generateVendorNdaRawToken();
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(a).not.toEqual(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("hashes deterministically and compares in constant time", () => {
    const raw = generateVendorNdaRawToken();
    const h1 = hashVendorNdaToken(raw);
    const h2 = hashVendorNdaToken(raw);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(timingSafeEqualHex(h1, h2)).toBe(true);
    expect(timingSafeEqualHex(h1, hashVendorNdaToken(generateVendorNdaRawToken()))).toBe(false);
  });
});