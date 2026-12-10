import { describe, it, expect, beforeEach } from "@jest/globals";
import {
  resolveInvoiceTotalsFromSalesOrder,
  resolveInvoiceTotalsForDespatchNote,
  roundInvoiceMoney,
} from "../services/invoice.service";
import { AppDataSource } from "../config/data-source";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import { SalesOrderItem } from "../entity/SalesOrderItem";

describe("Invoice Despatch Charges - Shipping and Certification", () => {
  it("computes shipping cost per line item on every dispatch", () => {
    // Single line item, shipping entered = 100
    // Shipped in dispatch 1: shipping = 100
    // Shipped in dispatch 2: shipping = 100
    // Total after both dispatches = 200
    const so = {
      subtotal: 500,
      include_tax: true,
      discount: 0,
      shipping_cost: 100,
      certifications_charge: 0,
      certifications_title: null,
    } as any;

    const totals1 = resolveInvoiceTotalsFromSalesOrder(so, 250, {
      shippingAmount: 100,
      certificationsAmount: 0,
    });
    expect(totals1.shippingAmount).toBe(100);
    expect(totals1.totalAmount).toBe(roundInvoiceMoney(250 + 100 + (250 + 100) * 0.2));

    const totals2 = resolveInvoiceTotalsFromSalesOrder(so, 250, {
      shippingAmount: 100,
      certificationsAmount: 0,
    });
    expect(totals2.shippingAmount).toBe(100);
  });

  it("calculates halving certification charges and per-line shipping on partial dispatches", async () => {
    // Scenario:
    // Sales order with 1 line item: 12 units ordered.
    // Shipping cost entered = 100
    // Certification charge entered = 100
    // Dispatch 1: 4 units (partial) => cert = 50, shipping = 100
    // Dispatch 2: 4 units (partial) => cert = 25, shipping = 100
    // Dispatch 3: 4 units (complete) => cert = 25, shipping = 100
    // Cumulative cert = 100, cumulative shipping = 300

    const so = {
      id: 999,
      subtotal: 1200,
      include_tax: false,
      discount: 0,
      shipping_cost: 100,
      certifications_charge: 100,
      certifications_title: "Certificate of Conformity",
      items: [
        {
          id: 101,
          quantity: 12,
          price: 100,
          total: 1200,
        },
      ],
    } as any;

    const allLinesMock = [
      { id: 1, salesOrderItemId: 101, quantityShipped: 4, despatchNoteId: 1 },
      { id: 2, salesOrderItemId: 101, quantityShipped: 4, despatchNoteId: 2 },
      { id: 3, salesOrderItemId: 101, quantityShipped: 4, despatchNoteId: 3 },
    ];

    const mockDnLineRepo = {
      find: async ({ where }: any) => {
        const dnId = where.despatchNoteId;
        return allLinesMock.filter((l) => l.despatchNoteId === dnId);
      },
      createQueryBuilder: () => ({
        innerJoin: function () { return this; },
        where: function () { return this; },
        orderBy: function () { return this; },
        addOrderBy: function () { return this; },
        getMany: async () => allLinesMock,
      }),
    };

    const origGetRepository = AppDataSource.getRepository;
    (AppDataSource as any).getRepository = (entity: any) => {
      if (entity === DespatchNoteLine) return mockDnLineRepo as any;
      if (entity === SalesOrderItem) return { find: async () => so.items } as any;
      return origGetRepository.call(AppDataSource, entity);
    };

    try {
      // Dispatch 1: 4 units
      const res1 = await resolveInvoiceTotalsForDespatchNote(so, 1, 400);
      expect(res1.shippingAmount).toBe(100);
      expect(res1.certificationsAmount).toBe(50);
      expect(res1.totalAmount).toBe(400 + 100 + 50);

      // Dispatch 2: 4 units
      const res2 = await resolveInvoiceTotalsForDespatchNote(so, 2, 400);
      expect(res2.shippingAmount).toBe(100);
      expect(res2.certificationsAmount).toBe(25);
      expect(res2.totalAmount).toBe(400 + 100 + 25);

      // Dispatch 3: 4 units (completion)
      const res3 = await resolveInvoiceTotalsForDespatchNote(so, 3, 400);
      expect(res3.shippingAmount).toBe(100);
      expect(res3.certificationsAmount).toBe(25);
      expect(res3.totalAmount).toBe(400 + 100 + 25);

      // Verify totals across all 3 dispatches
      const totalCert = res1.certificationsAmount + res2.certificationsAmount + res3.certificationsAmount;
      expect(totalCert).toBe(100);

      const totalShippingAfter2 = res1.shippingAmount + res2.shippingAmount;
      expect(totalShippingAfter2).toBe(200);

      const totalShippingAfter3 = res1.shippingAmount + res2.shippingAmount + res3.shippingAmount;
      expect(totalShippingAfter3).toBe(300);
    } finally {
      AppDataSource.getRepository = origGetRepository;
    }
  });
});
