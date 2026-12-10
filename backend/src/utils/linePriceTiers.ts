export type LinePriceTier = {
  minQty: number;
  unitPrice: number;
  leadTime?: string | null;
  unitPriceLocked?: boolean;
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

export function canonicalLinePriceTiers(raw: unknown): string | null {
  const tiers = parseLinePriceTiers(raw);
  return tiers.length ? JSON.stringify(tiers) : null;
}

/** Validates raw tier payload before save (qty and unit price must both be > 0). */
export function priceTiersPayloadValidationMessage(
  raw: unknown,
  itemTitle: string
): string | null {
  if (raw == null || raw === "") return null;
  let value: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "null" || trimmed === "[]") return null;
    try {
      value = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value) || value.length === 0) return null;
  const label = String(itemTitle || "Untitled item").trim() || "Untitled item";
  for (let i = 0; i < value.length; i++) {
    const entry = value[i];
    if (!entry || typeof entry !== "object") {
      return `"${label}": price break ${i + 1} is invalid.`;
    }
    const rec = entry as { minQty?: unknown; min_qty?: unknown; unitPrice?: unknown; unit_price?: unknown };
    const minQty = Number(rec.minQty ?? rec.min_qty);
    const unitPrice = Number(rec.unitPrice ?? rec.unit_price);
    if (!Number.isFinite(minQty) || minQty <= 0) {
      return `"${label}": price break ${i + 1} quantity must be greater than zero.`;
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return `"${label}": price break ${i + 1} unit price must be greater than zero.`;
    }
  }
  return null;
}
