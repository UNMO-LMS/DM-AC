export type LinePriceTier = {
  minQty: number;
  unitPrice: number;
  leadTime?: string | null;
  unitPriceLocked?: boolean;
  /** True when multiple accepted tiers were merged into one line — keep stored unit/total instead of single-run calculator reprice. */
  acceptedMergedBatch?: boolean;
};

export function parseLinePriceTiers(raw: unknown): LinePriceTier[] {
  if (raw == null || raw === "") return [];
  let value: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "null" || trimmed === "[]") return [];
    try {
      value = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const tiers: LinePriceTier[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as {
      minQty?: unknown;
      min_qty?: unknown;
      unitPrice?: unknown;
      unit_price?: unknown;
      leadTime?: unknown;
      lead_time?: unknown;
      unitPriceLocked?: unknown;
      unit_price_locked?: unknown;
      acceptedMergedBatch?: unknown;
      accepted_merged_batch?: unknown;
    };
    const minQty = Number(rec.minQty ?? rec.min_qty);
    const unitPrice = Number(rec.unitPrice ?? rec.unit_price);
    if (!Number.isFinite(minQty) || minQty < 1) continue;
    const lead = String(rec.leadTime ?? rec.lead_time ?? "").trim();
    const tier: LinePriceTier = {
      minQty: Math.floor(minQty),
      unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0,
    };
    if (lead) tier.leadTime = lead;
    if (rec.unitPriceLocked === true || rec.unit_price_locked === true) {
      tier.unitPriceLocked = true;
    }
    if (rec.acceptedMergedBatch === true || rec.accepted_merged_batch === true) {
      tier.acceptedMergedBatch = true;
    }
    tiers.push(tier);
  }
  return tiers;
}
