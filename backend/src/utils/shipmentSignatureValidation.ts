export const DRAWN_SIGNATURE_MAX_BYTES = 300 * 1024;
export const TYPED_SIGNATURE_MAX_LENGTH = 120;

export type ShipmentSignatureKind = "drawn" | "typed";

export type ParsedShipmentSignature = {
  kind: ShipmentSignatureKind;
  payload: string;
  displayName: string;
};

const DRAWN_PREFIX = "data:image/png;base64,";

export function validateDrawnSignatureDataUri(raw: string): string | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed.startsWith(DRAWN_PREFIX)) {
    return "Drawn signature must be a PNG image (data:image/png;base64,...).";
  }
  const b64 = trimmed.slice(DRAWN_PREFIX.length).replace(/\s/g, "");
  if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) {
    return "Invalid drawn signature encoding.";
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(b64, "base64");
  } catch {
    return "Invalid drawn signature encoding.";
  }
  if (bytes.length === 0) {
    return "Drawn signature is empty.";
  }
  if (bytes.length > DRAWN_SIGNATURE_MAX_BYTES) {
    return `Drawn signature is too large (max ${Math.round(DRAWN_SIGNATURE_MAX_BYTES / 1024)} KB).`;
  }
  return null;
}

export function validateTypedSignatureName(raw: string): string | null {
  const name = String(raw || "").trim();
  if (!name) return "Enter your name to sign.";
  if (name.length > TYPED_SIGNATURE_MAX_LENGTH) {
    return `Name must be ${TYPED_SIGNATURE_MAX_LENGTH} characters or fewer.`;
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(name)) {
    return "Name contains invalid characters.";
  }
  return null;
}

export function parseShipmentSignatureBody(
  body: unknown
): { ok: true; signature: ParsedShipmentSignature } | { ok: false; message: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, message: "A signature is required before creating this dispatch note." };
  }
  const sig = body as Record<string, unknown>;
  const kind = String(sig.kind || "").trim().toLowerCase();
  if (kind !== "drawn" && kind !== "typed") {
    return { ok: false, message: "A signature is required (draw or type your name)." };
  }

  if (kind === "drawn") {
    const payload = String(sig.payload || "").trim();
    const err = validateDrawnSignatureDataUri(payload);
    if (err) return { ok: false, message: err };
    const displayName = String(sig.displayName || sig.display_name || "").trim() || "Signed";
    return { ok: true, signature: { kind: "drawn", payload, displayName } };
  }

  const name = String(sig.payload || sig.displayName || sig.display_name || "").trim();
  const err = validateTypedSignatureName(name);
  if (err) return { ok: false, message: err };
  return { ok: true, signature: { kind: "typed", payload: name, displayName: name } };
}
