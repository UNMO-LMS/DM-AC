/** Trailing shipment index on DN-SO-…-1 / DN-SO-…-2 (not the SO token digits). */
export function cocSuffixFromDespatchNumber(despatchNumber: string): string {
  const dn = String(despatchNumber || "").trim();
  if (!/^DN-/i.test(dn)) return "";
  const withoutPrefix = dn.replace(/^DN-/i, "");
  const parts = withoutPrefix.split("-");
  if (parts.length < 3) return "";
  const last = parts[parts.length - 1];
  if (!/^\d+$/.test(last)) return "";
  const seq = Number(last);
  if (!Number.isFinite(seq) || seq < 1) return "";
  return `-${last}`;
}

export function composeCocNumber(prefix: string, suffix: string): string {
  const base = String(prefix || "").trim();
  const suf = String(suffix || "").trim();
  if (!base) return suf;
  if (!suf) return base;
  if (suf.startsWith("-")) return `${base}${suf}`;
  return `${base}-${suf}`;
}

export function splitCocNumber(cocNumber: string, prefix: string): { prefix: string; suffix: string } {
  const p = String(prefix || "").trim();
  const full = String(cocNumber || "").trim();
  if (p && full.startsWith(p)) {
    return { prefix: p, suffix: full.slice(p.length) };
  }
  return { prefix: p || full, suffix: "" };
}
