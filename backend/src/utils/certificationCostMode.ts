export type CertificationCostMode = "per_item" | "overall";

export function normalizeCertificationCostMode(
  raw?: string | null
): CertificationCostMode {
  return raw === "overall" ? "overall" : "per_item";
}

export function resolveCertificationTotal(
  rate: number,
  lineCount: number,
  mode: CertificationCostMode
): number {
  const r = Math.max(0, Number(rate) || 0);
  if (mode === "overall") return r;
  return r * Math.max(0, lineCount);
}