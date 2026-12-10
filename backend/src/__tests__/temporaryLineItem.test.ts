import { customerFacingLineNotes, isTemporaryCustomerLineRow } from "../utils/temporaryLineItem";

describe("temporaryLineItem", () => {
  it("treats manual and unlinked lines as temporary", () => {
    expect(isTemporaryCustomerLineRow({ pricing_mode: "manual", itemId: 5 })).toBe(true);
    expect(isTemporaryCustomerLineRow({ itemId: null })).toBe(true);
    expect(isTemporaryCustomerLineRow({ itemId: 3, item: { status: "Draft" } })).toBe(true);
  });

  it("shows user notes on temporary lines (no auto disclaimer)", () => {
    expect(
      customerFacingLineNotes({ pricing_mode: "manual", itemId: 1 }, "TRMPORARY ITEM NOTES")
    ).toBe("TRMPORARY ITEM NOTES");
    expect(
      customerFacingLineNotes({ itemId: 10, item: { status: "Active" } }, "Customer note")
    ).toBe("Customer note");
  });
});
