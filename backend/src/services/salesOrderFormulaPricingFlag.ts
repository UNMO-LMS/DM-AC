import { EntityManager } from "typeorm";
import { Quotation } from "../entity/Quotation";
import { defaultUseMaterialFormulaPricing } from "../config/defaultUseMaterialFormulaPricing";

/** When converting a won quotation to a new sales order. */
export function formulaPricingFlagFromQuotation(
  quotation: Pick<Quotation, "use_material_formula_pricing">
): boolean {
  return Boolean(quotation.use_material_formula_pricing);
}

/**
 * New direct SO: explicit body → linked quotation → env default.
 */
export async function resolveSalesOrderFormulaPricingFlag(
  manager: EntityManager,
  explicit: unknown,
  quotationId: number | null
): Promise<boolean> {
  if (explicit === true || explicit === "true") return true;
  if (explicit === false || explicit === "false") return false;
  if (quotationId != null && Number(quotationId) > 0) {
    const q = await manager.getRepository(Quotation).findOne({
      where: { id: Number(quotationId) },
      select: ["id", "use_material_formula_pricing"],
    });
    if (q) return Boolean(q.use_material_formula_pricing);
  }
  return defaultUseMaterialFormulaPricing();
}
