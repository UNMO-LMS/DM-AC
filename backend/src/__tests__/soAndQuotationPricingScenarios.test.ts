import { describe, it, expect } from "@jest/globals";
import { AppDataSource } from "../config/data-source";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import {
  resolveInvoiceTotalsFromSalesOrder,
  resolveInvoiceTotalsForDespatchNote,
  roundInvoiceMoney,
} from "../services/invoice.service";
import { buildSalesOrderPdfData } from "../controllers/salesOrderController";

describe("Quotation & Sales Order Pricing Scenarios (All Scenarios)", () => {
  describe("Quotation Stored Totals & Calculations", () => {
    // Math function matching quotationController.computeQuotationStoredTotals
    function computeQuotationTotals(input: {
      subtotal: number;
      includeTax: boolean;
      discount: number;
      shippingCost: number;
      certificationsCharge: number;
      lineCount?: number;
    }) {
      const lineCount = input.lineCount != null && input.lineCount >= 0 ? input.lineCount : 1;
      const subtotal = roundInvoiceMoney(input.subtotal);
      const discount = Math.max(0, input.discount);
      const totalShipping = Math.max(0, input.shippingCost) * lineCount;
      const totalCert = Math.max(0, input.certificationsCharge) * lineCount;
      const taxableBase = Math.max(0, subtotal - discount + totalShipping + totalCert);
      const taxAmount = input.includeTax ? roundInvoiceMoney(taxableBase * 0.2) : 0;
      const totalAmount = roundInvoiceMoney(subtotal - discount + taxAmount + totalShipping + totalCert);
      return { totalShipping, totalCert, taxableBase, taxAmount, totalAmount };
    }

    it("Q1: Single line item with shipping £50 and cert £100 (tax inclusive)", () => {
      const res = computeQuotationTotals({
        subtotal: 200,
        includeTax: true,
        discount: 0,
        shippingCost: 50,
        certificationsCharge: 100,
        lineCount: 1,
      });

      expect(res.totalShipping).toBe(50); // 50 * 1
      expect(res.totalCert).toBe(100); // 100 * 1
      expect(res.taxableBase).toBe(350); // 200 + 50 + 100
      expect(res.taxAmount).toBe(70);
      expect(res.totalAmount).toBe(420);
    });

    it("Q2: 5 line items with shipping £50 and cert £100 (50*5 = 250, 100*5 = 500)", () => {
      const res = computeQuotationTotals({
        subtotal: 500,
        includeTax: true,
        discount: 0,
        shippingCost: 50,
        certificationsCharge: 100,
        lineCount: 5,
      });

      expect(res.totalShipping).toBe(250); // 50 * 5 = 250
      expect(res.totalCert).toBe(500); // 100 * 5 = 500
      expect(res.taxableBase).toBe(1250); // 500 + 250 + 500
      expect(res.taxAmount).toBe(250);
      expect(res.totalAmount).toBe(1500);
    });

    it("Q3: 5 line items with tax disabled (tax off)", () => {
      const res = computeQuotationTotals({
        subtotal: 500,
        includeTax: false,
        discount: 0,
        shippingCost: 50,
        certificationsCharge: 100,
        lineCount: 5,
      });

      expect(res.totalShipping).toBe(250);
      expect(res.totalCert).toBe(500);
      expect(res.taxAmount).toBe(0);
      expect(res.totalAmount).toBe(1250);
    });

    it("Q4: 3 line items with discount, shipping, cert and tax", () => {
      const res = computeQuotationTotals({
        subtotal: 300,
        includeTax: true,
        discount: 30,
        shippingCost: 40,
        certificationsCharge: 60,
        lineCount: 3,
      });

      expect(res.totalShipping).toBe(120); // 40 * 3
      expect(res.totalCert).toBe(180); // 60 * 3
      expect(res.taxableBase).toBe(300 - 30 + 120 + 180); // 570
      expect(res.taxAmount).toBe(114); // 570 * 0.2
      expect(res.totalAmount).toBe(300 - 30 + 114 + 120 + 180); // 684
    });
  });

  describe("Sales Order Math Validation & PDF Data", () => {
    function validateSalesOrderMath(input: {
      subtotal: number;
      tax_amount: number;
      shipping_cost: number;
      certifications_charge: number;
      discount: number;
      total_amount: number;
      lineCount: number;
    }): boolean {
      const sub = Number(input.subtotal) || 0;
      const tax = Number(input.tax_amount) || 0;
      const shipRate = Number(input.shipping_cost) || 0;
      const certRate = Number(input.certifications_charge) || 0;
      const disc = Number(input.discount) || 0;
      const total = Number(input.total_amount) || 0;
      const totalShipping = shipRate * input.lineCount;
      const totalCert = certRate * input.lineCount;
      return Math.abs((sub + tax + totalShipping + totalCert - disc) - total) <= 0.05;
    }

    it("S1: Single line item SO validates successfully", () => {
      const valid = validateSalesOrderMath({
        subtotal: 200,
        tax_amount: 70,
        shipping_cost: 50,
        certifications_charge: 100,
        discount: 0,
        total_amount: 420,
        lineCount: 1,
      });
      expect(valid).toBe(true);
    });

    it("S2: 5 line items SO validates successfully with per-item shipping & cert", () => {
      // 5 lines, shipping = 50, cert = 100
      // total shipping = 250, total cert = 500
      // subtotal = 500, tax = 250 -> total = 1500
      const valid = validateSalesOrderMath({
        subtotal: 500,
        tax_amount: 250,
        shipping_cost: 50,
        certifications_charge: 100,
        discount: 0,
        total_amount: 1500,
        lineCount: 5,
      });
      expect(valid).toBe(true);
    });

    it("S3: Fails validation if total does not multiply shipping and cert by line count", () => {
      // Unmultiplied total would be 500 + 250 + 50 + 100 = 900
      const invalid = validateSalesOrderMath({
        subtotal: 500,
        tax_amount: 250,
        shipping_cost: 50,
        certifications_charge: 100,
        discount: 0,
        total_amount: 900,
        lineCount: 5,
      });
      expect(invalid).toBe(false);
    });

    it("S4: buildSalesOrderPdfData outputs total shipping and cert multiplied by line count", async () => {
      const mockOrder = {
        id: 777,
        sales_order_number: "SO-777",
        subtotal: 300,
        tax_amount: 120,
        total_amount: 720,
        include_tax: true,
        discount: 0,
        shipping_cost: 50,
        certifications_charge: 50,
        items: [
          { id: 1, itemTitle: "Part 1", price: 100, quantity: 1, total: 100 },
          { id: 2, itemTitle: "Part 2", price: 100, quantity: 1, total: 100 },
          { id: 3, itemTitle: "Part 3", price: 100, quantity: 1, total: 100 },
        ],
        customer: { customerName: "Test Customer" },
      } as any;

      const pdfData = await buildSalesOrderPdfData(mockOrder);
      // 3 items:
      // shippingCost in PDF should be 50 * 3 = 150
      // certificationsCharge in PDF should be 50 * 3 = 150
      expect(pdfData.shippingCost).toBe(150);
      expect(pdfData.certificationsCharge).toBe(150);
      expect(pdfData.total).toBe(300 + 120 + 150 + 150);
    });
  });

  describe("Dispatch & Invoice Charge Resolution", () => {
    it("D1: User Scenario - 12 units single line, 3 partial dispatches (4, 4, 4)", async () => {
      // Shipping cost entered: 100 (applied afresh on every dispatch)
      // Cert cost entered: 100 (halved on partial: 50 -> 25 -> 25)
      const so = {
        id: 888,
        subtotal: 1200,
        include_tax: false,
        discount: 0,
        shipping_cost: 100,
        certifications_charge: 100,
        certifications_title: "Certificate of Conformity",
        items: [{ id: 501, quantity: 12, price: 100, total: 1200 }],
      } as any;

      const linesMock = [
        { id: 1, salesOrderItemId: 501, quantityShipped: 4, despatchNoteId: 10 },
        { id: 2, salesOrderItemId: 501, quantityShipped: 4, despatchNoteId: 20 },
        { id: 3, salesOrderItemId: 501, quantityShipped: 4, despatchNoteId: 30 },
      ];

      const mockDnLineRepo = {
        find: async ({ where }: any) => {
          return linesMock.filter((l) => l.despatchNoteId === where.despatchNoteId);
        },
        createQueryBuilder: () => ({
          innerJoin: function () { return this; },
          where: function () { return this; },
          orderBy: function () { return this; },
          addOrderBy: function () { return this; },
          getMany: async () => linesMock,
        }),
      };

      const origGetRepository = AppDataSource.getRepository;
      (AppDataSource as any).getRepository = (entity: any) => {
        if (entity === DespatchNoteLine) return mockDnLineRepo as any;
        if (entity === SalesOrderItem) return { find: async () => so.items } as any;
        return origGetRepository.call(AppDataSource, entity);
      };

      try {
        // Dispatch 1: 4 units (partial)
        const d1 = await resolveInvoiceTotalsForDespatchNote(so, 10, 400);
        expect(d1.shippingAmount).toBe(100);
        expect(d1.certificationsAmount).toBe(50);
        expect(d1.totalAmount).toBe(400 + 100 + 50);

        // Dispatch 2: 4 units (partial)
        const d2 = await resolveInvoiceTotalsForDespatchNote(so, 20, 400);
        expect(d2.shippingAmount).toBe(100);
        expect(d2.certificationsAmount).toBe(25);
        expect(d2.totalAmount).toBe(400 + 100 + 25);

        // Cumulative after 2 dispatches
        expect(d1.shippingAmount + d2.shippingAmount).toBe(200);

        // Dispatch 3: 4 units (completion)
        const d3 = await resolveInvoiceTotalsForDespatchNote(so, 30, 400);
        expect(d3.shippingAmount).toBe(100);
        expect(d3.certificationsAmount).toBe(25);
        expect(d3.totalAmount).toBe(400 + 100 + 25);

        // Total certification across all 3 dispatches equals the original £100
        expect(d1.certificationsAmount + d2.certificationsAmount + d3.certificationsAmount).toBe(100);

        // Total shipping across all 3 dispatches equals £300
        expect(d1.shippingAmount + d2.shippingAmount + d3.shippingAmount).toBe(300);
      } finally {
        AppDataSource.getRepository = origGetRepository;
      }
    });

    it("D2: Multi-line dispatches: 2 lines shipped in Dispatch 1, 1 line in Dispatch 2", async () => {
      // Line A: 10 units (ordered)
      // Line B: 5 units (ordered)
      // Shipping rate = 50, Cert rate = 100
      const so = {
        id: 889,
        subtotal: 1500,
        include_tax: false,
        discount: 0,
        shipping_cost: 50,
        certifications_charge: 100,
        items: [
          { id: 601, quantity: 10, price: 100, total: 1000 },
          { id: 602, quantity: 5, price: 100, total: 500 },
        ],
      } as any;

      // Dispatch 101: 5 of Line A, 5 of Line B (2 lines: A is partial, B is complete)
      // Dispatch 102: remaining 5 of Line A (1 line: A is complete)
      const linesMock = [
        { id: 1, salesOrderItemId: 601, quantityShipped: 5, despatchNoteId: 101 },
        { id: 2, salesOrderItemId: 602, quantityShipped: 5, despatchNoteId: 101 },
        { id: 3, salesOrderItemId: 601, quantityShipped: 5, despatchNoteId: 102 },
      ];

      const mockDnLineRepo = {
        find: async ({ where }: any) => {
          return linesMock.filter((l) => l.despatchNoteId === where.despatchNoteId);
        },
        createQueryBuilder: () => ({
          innerJoin: function () { return this; },
          where: function () { return this; },
          orderBy: function () { return this; },
          addOrderBy: function () { return this; },
          getMany: async () => linesMock,
        }),
      };

      const origGetRepository = AppDataSource.getRepository;
      (AppDataSource as any).getRepository = (entity: any) => {
        if (entity === DespatchNoteLine) return mockDnLineRepo as any;
        if (entity === SalesOrderItem) return { find: async () => so.items } as any;
        return origGetRepository.call(AppDataSource, entity);
      };

      try {
        // Dispatch 101:
        // 2 lines shipped -> shipping = 2 * 50 = 100
        // Line A: 5/10 partial -> 50
        // Line B: 5/5 complete -> 100
        // Total cert = 150
        const res1 = await resolveInvoiceTotalsForDespatchNote(so, 101, 1000);
        expect(res1.shippingAmount).toBe(100);
        expect(res1.certificationsAmount).toBe(150);

        // Dispatch 102:
        // 1 line shipped -> shipping = 1 * 50 = 50
        // Line A: remaining 5/10 complete -> 50
        // Total cert = 50
        const res2 = await resolveInvoiceTotalsForDespatchNote(so, 102, 500);
        expect(res2.shippingAmount).toBe(50);
        expect(res2.certificationsAmount).toBe(50);

        // Order total cert = 150 + 50 = 200 (which is 2 lines * 100)
        expect(res1.certificationsAmount + res2.certificationsAmount).toBe(200);

        // Order total shipping across both dispatches = 100 + 50 = 150
        expect(res1.shippingAmount + res2.shippingAmount).toBe(150);
      } finally {
        AppDataSource.getRepository = origGetRepository;
      }
    });
  });
});
