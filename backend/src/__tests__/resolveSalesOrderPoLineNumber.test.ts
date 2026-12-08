import { resolveSalesOrderPoLineNumber } from "../services/salesOrderShipmentService";
import type { SalesOrder } from "../entity/SalesOrder";

describe("resolveSalesOrderPoLineNumber", () => {
  const order = {
    items: [
      { id: 300, itemTitle: "A" },
      { id: 303, itemTitle: "B" },
      { id: 461, itemTitle: "C" },
    ],
  } as SalesOrder;

  it("returns 1-based index by sales_order_items.id", () => {
    expect(resolveSalesOrderPoLineNumber(order, 461)).toBe(3);
    expect(resolveSalesOrderPoLineNumber(order, 300)).toBe(1);
  });

  it("coerces string sales order item ids", () => {
    expect(resolveSalesOrderPoLineNumber(order, "461")).toBe(3);
  });
});
