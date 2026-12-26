import { finishedUnitsReadyForSalesOrderDispatch } from "../services/jobFinishedGoodsReservation";

describe("finishedUnitsReadyForSalesOrderDispatch", () => {
  it("adds warehouse-reserved qty to subcontract/produced remainder", () => {
    expect(
      finishedUnitsReadyForSalesOrderDispatch({
        produced_qty: 5,
        ordered_qty: 5,
        item: { quantity: 6, reserve_qty: 1, fulfillment_mode: "PARTIAL_STOCK" },
      })
    ).toBe(6);
  });

  it("does not double-count a fully warehouse-reserved line", () => {
    expect(
      finishedUnitsReadyForSalesOrderDispatch({
        produced_qty: 6,
        ordered_qty: 0,
        sourceType: "reserved",
        item: { quantity: 6, reserve_qty: 6, fulfillment_mode: "STOCK_RESERVED" },
      })
    ).toBe(6);
  });

  it("uses produced qty when the line has no warehouse reserve", () => {
    expect(
      finishedUnitsReadyForSalesOrderDispatch({
        produced_qty: 10,
        ordered_qty: 10,
        item: { quantity: 10, reserve_qty: 0, fulfillment_mode: null },
      })
    ).toBe(10);
  });
});
