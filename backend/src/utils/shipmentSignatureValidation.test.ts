import {
  DRAWN_SIGNATURE_MAX_BYTES,
  parseShipmentSignatureBody,
  validateDrawnSignatureDataUri,
  validateTypedSignatureName,
} from "./shipmentSignatureValidation";

describe("shipmentSignatureValidation", () => {
  it("rejects non-png data uris", () => {
    expect(validateDrawnSignatureDataUri("data:image/jpeg;base64,abc")).toMatch(/PNG/);
  });

  it("accepts small png data uri", () => {
    const tiny =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    expect(validateDrawnSignatureDataUri(tiny)).toBeNull();
  });

  it("rejects oversized drawn signature", () => {
    const bytes = Buffer.alloc(DRAWN_SIGNATURE_MAX_BYTES + 1, 1);
    const big = "data:image/png;base64," + bytes.toString("base64");
    expect(validateDrawnSignatureDataUri(big)).toMatch(/too large/);
  });

  it("parses typed signature", () => {
    const r = parseShipmentSignatureBody({ kind: "typed", payload: "Jane Doe" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.signature.kind).toBe("typed");
      expect(r.signature.payload).toBe("Jane Doe");
    }
  });

  it("requires signature", () => {
    expect(parseShipmentSignatureBody(null).ok).toBe(false);
  });

  it("validates typed name", () => {
    expect(validateTypedSignatureName("")).toMatch(/Enter your name/);
    expect(validateTypedSignatureName("Valid Name")).toBeNull();
  });
});
