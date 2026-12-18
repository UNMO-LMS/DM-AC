import { isPromotedTemporaryLine } from "./promotedTemporaryLine";
import React from "react";
import type { QuotationLineItem } from "../types/quotation.types";

/** Catalog / Manual / Sub Contract / Temporary badge used on summary + Partially Won cards. */
export function QuotationLineItemTypeBadge({
  item,
}: {
  item: Pick<
    QuotationLineItem,
    "is_subcontracted" | "pricingMode" | "item"
  > & {
    isManual?: boolean;
    isTemporary?: boolean;
    temporary_item_id?: number | string | null;
  };
}): React.ReactElement {
  if (item.is_subcontracted || item.pricingMode === "subcon") {
    return <span className="q-line-badge q-line-badge--subcon">Sub Contract</span>;
  }
  if (item.pricingMode === "manual" || item.isManual) {
    return <span className="q-line-badge q-line-badge--manual">Manual Item</span>;
  }
  const catalogActive = String(item.item?.status || "").trim() === "Active";
  if (
    !catalogActive &&
    (item.isTemporary ||
      item.temporary_item_id ||
      item.pricingMode === "temporary" ||
      item.item?.status === "Draft")
  ) {
    return <span className="q-line-badge q-line-badge--temporary">Temporary Item</span>;
  }
  return isPromotedTemporaryLine(item as any) ? (<span className="q-line-badge q-line-badge--catalog">Material</span>) : (<span className="q-line-badge q-line-badge--catalog">Catalog</span>);
}
