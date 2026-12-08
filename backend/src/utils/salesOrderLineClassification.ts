import type { SalesOrderItem } from "../entity/SalesOrderItem";

export function isTemporarySalesOrderItem(item: SalesOrderItem): boolean {
  if (String(item.pricing_mode || "").toLowerCase() === "manual") return false;
  const subtitle = item.itemSubtitle;
  if (subtitle === "__ADDITIONAL_COST__") return false;
  const mode = String(item.pricing_mode || "").toLowerCase();
  if (!item.itemId) {
    return (
      mode === "manual" ||
      mode === "calculator" ||
      mode === "subcon" ||
      mode === "temporary" ||
      mode === ""
    );
  }
  const catalogStatus = String((item as any).item?.status || "").trim();
  if (catalogStatus === "Active") return false;
  if (catalogStatus === "Draft") return true;
  // Without a loaded catalog status, sticky temporary mode still counts.
  return mode === "temporary";
}

/** Clear sticky temporary pricing once the linked catalog item is Active. */
export async function healStickyTemporaryPricingMode(
  item: SalesOrderItem,
  catalogStatus?: string | null
): Promise<boolean> {
  if (String(item.pricing_mode || "").toLowerCase() !== "temporary") return false;
  if (!item.itemId) return false;
  const status = String(catalogStatus || (item as any).item?.status || "").trim();
  if (status !== "Active") return false;
  (item as any).pricing_mode = "calculator";
  return true;
}

export function isManualSalesOrderItemForJobDoc(item: SalesOrderItem): boolean {
  if (item.is_subcontracted) return false;
  if (isTemporarySalesOrderItem(item)) return false;
  const mode = String(item.pricing_mode || "").toLowerCase();
  const catalogId = (item as any).catalog_item_id;
  return mode === "manual" || (!item.itemId && !catalogId);
}

export type JobDocLineKind = "temporary" | "manual";

export function jobCreationMissingDocumentMessage(itemTitle: string, kind: JobDocLineKind): string {
  const label = (itemTitle || "").trim() || "this line";
  if (kind === "temporary") {
    return `Please attach a supporting document for this temporary item (“${label}”) before creating a job.`;
  }
  return `Please attach a supporting document for this manual item (“${label}”) before creating a job.`;
}