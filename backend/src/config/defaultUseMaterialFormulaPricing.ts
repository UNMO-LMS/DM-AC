/** Env default for new quotations / direct sales orders (formula BOM pricing gate). */
export function defaultUseMaterialFormulaPricing(): boolean {
  const raw = process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;
  if (raw == null || String(raw).trim() === "") return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}
