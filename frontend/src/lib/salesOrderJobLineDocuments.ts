import type { SalesOrderItemDto } from "../types/salesOrder.types";
import { quotationLineHasSupportingDocument } from "./itemDetailUtils";
import { isManualSalesOrderLine, isTemporarySalesOrderLine } from "./manualCatalogItemFlow";

export type SalesOrderJobDocumentLineKind = "temporary" | "manual";

export function salesOrderLineHasSupportingDocument(
  item: SalesOrderItemDto | Record<string, unknown>
): boolean {
  return quotationLineHasSupportingDocument({
    itemId: (item as SalesOrderItemDto).itemId,
    subcontract_document:
      (item as SalesOrderItemDto).subcontract_document ??
      (item as SalesOrderItemDto).subcontractDocument,
    documents: (item as SalesOrderItemDto).documents,
    item: (item as SalesOrderItemDto).item,
    itemImage: (item as SalesOrderItemDto).itemImage,
  });
}

function toMaterializeShape(item: SalesOrderItemDto) {
  return {
    itemId: item.itemId,
    item: item.item,
    pricing_mode: (item as any).pricing_mode ?? item.pricingMode,
    pricingMode: item.pricingMode ?? (item as any).pricing_mode,
    item_subtitle: item.itemSubtitle ?? (item as any).item_subtitle,
    itemSubtitle: item.itemSubtitle,
    is_subcontracted: item.is_subcontracted,
    catalog_item_id: (item as any).catalog_item_id,
  };
}

/** Supporting document required before creating a production job for this line. */
export function salesOrderLineNeedsSupportingDocumentForJob(
  item: SalesOrderItemDto
): { required: boolean; kind: SalesOrderJobDocumentLineKind | null } {
  if (salesOrderLineHasSupportingDocument(item)) {
    return { required: false, kind: null };
  }
  const shape = toMaterializeShape(item);
  if (isTemporarySalesOrderLine(shape)) {
    return { required: true, kind: "temporary" };
  }
  if (isManualSalesOrderLine(shape)) {
    return { required: true, kind: "manual" };
  }
  return { required: false, kind: null };
}

export function salesOrderJobMissingDocumentMessage(
  itemTitle: string,
  kind: SalesOrderJobDocumentLineKind
): string {
  const label = itemTitle.trim() || "this line";
  if (kind === "temporary") {
    return `Please attach a supporting document for this temporary item (“${label}”) before creating its job.`;
  }
  return `Please attach a supporting document for this manual item (“${label}”) before creating its job.`;
}