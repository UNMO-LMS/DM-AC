import { describe, expect, it } from "vitest";
import {
  canvasLineLikelyMatchesSoRow,
  reconcileCanvasLineKeysWithSoItems,
} from "./salesOrderLineKeys";
import type { QuotationLineItem } from "../types/quotation.types";
import type { SalesOrderItemDto } from "../types/salesOrder.types";

describe("salesOrderLineKeys", () => {
  it("does not reuse a persisted SO line id when canvas row was replaced at the same index", () => {
    const soLines: SalesOrderItemDto[] = [
      {
        id: 99,
        itemTitle: "old breaker",
        quantity: 5,
        price: 1200,
        itemId: 1,
      } as SalesOrderItemDto,
    ];
    const canvasLines: QuotationLineItem[] = [
      {
        key: "abc123",
        item_title: "new manual item",
        quantity: 1,
        price: 1234,
        itemId: null,
      } as QuotationLineItem,
    ];

    expect(canvasLineLikelyMatchesSoRow(canvasLines[0], soLines[0])).toBe(false);

    const reconciled = reconcileCanvasLineKeysWithSoItems(canvasLines, soLines);
    expect(reconciled[0].key).not.toBe("99");
    expect(reconciled[0].key).toBe("abc123");
  });
});