import type { QuotationLineItem } from "../types/quotation.types";

/** Won / locked quote lines keep stored BOM, routing, unit price, and markup. */
export function quotationLineCatalogCostFrozen(
  quotationStatus: string | null | undefined,
  line: Pick<QuotationLineItem, "isWon">
): boolean {
  const st = String(quotationStatus || "")
    .toLowerCase()
    .trim();
  if (["won", "completed", "lost", "rejected"].includes(st)) return true;
  if (st === "partially won") return line.isWon === true;
  return false;
}

/** Open quotations follow live catalog BOM/routing (Draft, Pending, Sent, Partially Won pending lines, etc.). */
export function quotationUsesLiveCatalogCosts(quotationStatus: string | null | undefined): boolean {
  const st = String(quotationStatus || "")
    .toLowerCase()
    .trim();
  return !["won", "completed", "lost", "rejected"].includes(st);
}