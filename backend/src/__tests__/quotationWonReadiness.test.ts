import { describe, expect, it } from "@jest/globals";
import {
  assertQuotationExpiryForSalesOrder,
  assertQuotationReadyForWonStatus,
  listSubconLinesMissingVendor,
} from "../services/quotationWonReadinessService";
import { QuotationItem } from "../entity/QuotationItem";

function line(partial: Partial<QuotationItem> & { item_title: string }): QuotationItem {
  return partial as QuotationItem;
}

describe("quotationWonReadinessService", () => {
  it("blocks won when sub-contract line has no vendor", () => {
    const items = [
      line({
        item_title: "tbp456",
        pricing_mode: "subcon",
        is_subcontracted: true,
        vendor_id: null,
        isWon: true,
      }),
    ];
    expect(listSubconLinesMissingVendor(items)).toHaveLength(1);
    const result = assertQuotationReadyForWonStatus(items, "won");
    expect(result.ok).toBe(false);
  });

  it("allows partially won when only pending subcon lines lack vendor", () => {
    const items = [
      line({
        item_title: "Won subcon",
        pricing_mode: "subcon",
        vendor_id: 5,
        isWon: true,
      }),
      line({
        item_title: "Pending subcon",
        pricing_mode: "subcon",
        vendor_id: null,
        isWon: false,
      }),
    ];
    expect(listSubconLinesMissingVendor(items, { onlyWonLines: true })).toHaveLength(0);
    expect(assertQuotationReadyForWonStatus(items, "partially won").ok).toBe(true);
  });

  it("requires expiry date before won / sales order when quotation is provided", () => {
    const items = [line({ item_title: "Part", pricing_mode: "standard", isWon: true })];
    expect(assertQuotationExpiryForSalesOrder({ expiration_date: null }).ok).toBe(false);
    expect(
      assertQuotationReadyForWonStatus(items, "won", { expiration_date: null }).ok
    ).toBe(false);
    expect(
      assertQuotationReadyForWonStatus(items, "won", { expiration_date: "2026-12-31" }).ok
    ).toBe(true);
  });
});
