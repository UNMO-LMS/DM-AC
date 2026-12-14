import { describe, expect, it } from "vitest";
import {
  computeQuotationFinancials,
  alignLineTotalFromFullPrecision,
  calculatorAmortizedUnitPrice,
  computeCalculatorLineTotal,
  formatCalculatorItemCalculation,
  lineFieldsFromItemCost,
  roundMoney,
  syncCalculatorLineTotals,
} from "./quotationMath";
import type { QuotationLineItem } from "../types/quotation.types";
import type { ItemCostResponse } from "../types/quotation.types";

describe("alignLineTotalFromFullPrecision", () => {
  it("15.072 × 3 → unit £15.07, total £45.21 (strictly unit × qty)", () => {
    const raw = 15.072 * 3;
    const { total, unitPrice } = alignLineTotalFromFullPrecision(raw, 3);
    expect(unitPrice).toBe(15.07);
    expect(total).toBe(45.21);
    expect(roundMoney(unitPrice * 3)).toBe(total);
  });
});

describe("legacy calculator setup amortization", () => {
  const breakdown = {
    setupCost: 332.5,
    firstOffCost: 0,
    unitRuntimeCost: 6.54,
    unitBomCost: 0.68,
    manualCostPerUnit: 0,
  };

  it("qty 1 unit ≈ 339.72 and total matches setup + per-unit × qty", () => {
    const total = computeCalculatorLineTotal(1, breakdown);
    expect(roundMoney(total)).toBe(339.72);
    expect(roundMoney(calculatorAmortizedUnitPrice(1, breakdown))).toBe(339.72);
  });

  it("does not multiply catalog line when breakdown is missing", () => {
    const line: QuotationLineItem = {
      key: "x",
      item_title: "Part",
      item_subtitle: "",
      itemId: 829,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 20,
      price: 4.35,
      total: 87,
      pricingMode: "calculator",
    };
    const synced = syncCalculatorLineTotals({ ...line, quantity: 25 });
    expect(synced.total).toBe(87);
    expect(synced.price).toBe(4.35);
  });

  it("qty 20 unit drops because setup is fixed (not × qty)", () => {
    const line: QuotationLineItem = {
      key: "x",
      item_title: "Part",
      item_subtitle: "",
      itemId: 1,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 20,
      price: 339.72,
      total: 339.72,
      pricingMode: "calculator",
      ...breakdown,
    };
    const synced = syncCalculatorLineTotals({ ...line, quantity: 20 });
    expect(synced.price).toBe(23.85);
    expect(synced.total).toBe(477);
    expect(roundMoney(synced.price! * 20)).toBe(477);
    expect(roundMoney(Number(synced.price) * 20)).not.toBe(6794.4);
  });
});

describe("lineFieldsFromItemCost", () => {
  it("uses totalCost with full-precision BOM unit", () => {
    const cost: ItemCostResponse = {
      ok: true,
      itemId: 1,
      quantity: 3,
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 15.072,
      totalCost: 45.22,
      bomCost: 45.22,
      routingCost: 0,
      bomComponents: [],
      routingOperations: [],
      hasBom: true,
      hasRouting: false,
    };
    const fields = lineFieldsFromItemCost(cost, 3, 0);
    expect(fields.price).toBe(15.07);
    expect(fields.total).toBe(45.21);
    expect(fields.unitBomCost).toBe(15.072);
  });
});

describe("formatCalculatorItemCalculation", () => {
  it("shows setup + per-unit x qty when routing has setup", () => {
    const line: QuotationLineItem = {
      key: "x",
      item_title: "Part",
      item_subtitle: "",
      itemId: 1,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 20,
      price: 23.85,
      total: 476.9,
      pricingMode: "calculator",
      setupCost: 332.5,
      firstOffCost: 0,
      unitRuntimeCost: 6.54,
      unitBomCost: 0.68,
      manualCostPerUnit: 0,
    };
    const text = formatCalculatorItemCalculation(line, 0);
    expect(text).toContain("332.5");
    expect(text).toContain("x 20");
    expect(text).not.toMatch(/^4\.35 x 20/);
  });

  it("shows distributed total suffix at 0% line markup when display is provided", () => {
    const line: QuotationLineItem = {
      key: "x",
      item_title: "Battery",
      item_subtitle: "",
      itemId: 1,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 10,
      price: 32.98,
      total: 329.81,
      pricingMode: "calculator",
      setupCost: 2.71,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 32.71,
      manualCostPerUnit: 0,
    };
    const text = formatCalculatorItemCalculation(line, 0, {
      lineTotalAfterMarkup: 329.8,
      unitAfterMarkup: 32.98,
    });
    expect(text).toContain("329.81");
    expect(text).toContain("329.8");
    expect(text).toContain("1 qty = £32.98");
  });
});

describe("syncCalculatorLineTotals — formula gate", () => {
  it("materialFormulaPricing: BOM-only qty 5 → unit £6.03, total £30.15", () => {
    const line: QuotationLineItem = {
      key: "a",
      item_title: "x",
      item_subtitle: "",
      itemId: null,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 5,
      price: 6.03,
      total: 30.15,
      pricingMode: "calculator",
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 6.0288,
    };
    const synced = syncCalculatorLineTotals(line, { materialFormulaPricing: true });
    expect(synced.price).toBe(6.03);
    expect(synced.total).toBe(30.15);
  });

  it("legacy calculator sync uses unit-first (6.03 x 5 = 30.15)", () => {
    const line: QuotationLineItem = {
      key: "a",
      item_title: "x",
      item_subtitle: "",
      itemId: null,
      is_subcontracted: false,
      vendor_id: null,
      quantity: 5,
      price: 6.03,
      total: 30.15,
      pricingMode: "calculator",
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 6.0288,
    };
    const synced = syncCalculatorLineTotals(line);
    expect(synced.price).toBe(6.03);
    expect(synced.total).toBe(30.15);
  });
});

describe("computeQuotationFinancials per-item shipping and certification (all scenarios)", () => {
  const createMockLine = (key: string, total: number): QuotationLineItem => ({
    key,
    item_title: "Part " + key,
    item_subtitle: "",
    itemId: 1,
    is_subcontracted: false,
    vendor_id: null,
    quantity: 1,
    price: total,
    total,
    pricingMode: "manual",
  });

  it("Scenario 1: Single line item with shipping £50 and cert £100 (tax inclusive)", () => {
    const items = [createMockLine("1", 200)];
    const fin = computeQuotationFinancials(items, [], 0, true, {
      shippingCost: 50,
      certificationCharge: 100,
    });

    expect(fin.itemsSubtotal).toBe(200);
    expect(fin.totalShipping).toBe(50); // 50 * 1
    expect(fin.totalCertification).toBe(100); // 100 * 1
    // Taxable base = 200 + 50 + 100 = 350
    expect(fin.taxableBase).toBe(350);
    // Tax (20%) = 70
    expect(fin.tax).toBe(70);
    // Final total = 200 + 70 + 50 + 100 = 420
    expect(fin.finalTotal).toBe(420);
  });

  it("Scenario 2: 5 line items with shipping £50 and cert £100 (50*5 = 250, 100*5 = 500)", () => {
    const items = [
      createMockLine("1", 100),
      createMockLine("2", 100),
      createMockLine("3", 100),
      createMockLine("4", 100),
      createMockLine("5", 100),
    ];
    const fin = computeQuotationFinancials(items, [], 0, true, {
      shippingCost: 50,
      certificationCharge: 100,
    });

    expect(fin.itemsSubtotal).toBe(500);
    expect(fin.totalShipping).toBe(250); // 50 * 5 = 250
    expect(fin.totalCertification).toBe(500); // 100 * 5 = 500
    // Taxable base = 500 + 250 + 500 = 1250
    expect(fin.taxableBase).toBe(1250);
    // Tax (20%) = 250
    expect(fin.tax).toBe(250);
    // Final total = 500 + 250 + 250 + 500 = 1500
    expect(fin.finalTotal).toBe(1500);
  });

  it("Scenario 3: 5 line items with tax disabled (includeTax = false)", () => {
    const items = [
      createMockLine("1", 100),
      createMockLine("2", 100),
      createMockLine("3", 100),
      createMockLine("4", 100),
      createMockLine("5", 100),
    ];
    const fin = computeQuotationFinancials(items, [], 0, false, {
      shippingCost: 50,
      certificationCharge: 100,
    });

    expect(fin.tax).toBe(0);
    expect(fin.totalShipping).toBe(250);
    expect(fin.totalCertification).toBe(500);
    // Final total = 500 + 0 + 250 + 500 = 1250
    expect(fin.finalTotal).toBe(1250);
  });

  it("Scenario 4: 5 line items with discount, markup, shipping and certification", () => {
    const items = [
      createMockLine("1", 100),
      createMockLine("2", 100),
      createMockLine("3", 100),
    ]; // 3 items, subtotal = 300
    // Markup = 10% -> subtotalWithMarkup = 330
    // Discount = 30
    // Shipping = 40 * 3 = 120
    // Cert = 60 * 3 = 180
    // Taxable base = 330 + 120 + 180 - 30 = 600
    // Tax (20%) = 120
    // Final total = 330 + 120 + 120 + 180 - 30 = 720
    const fin = computeQuotationFinancials(items, [], 10, true, {
      shippingCost: 40,
      certificationCharge: 60,
      discountAmount: 30,
    });

    expect(fin.subtotalWithMarkup).toBe(330);
    expect(fin.totalShipping).toBe(120);
    expect(fin.totalCertification).toBe(180);
    expect(fin.taxableBase).toBe(600);
    expect(fin.tax).toBe(120);
    expect(fin.finalTotal).toBe(720);
  });

  it("Scenario 5: Zero shipping and zero certification", () => {
    const items = [createMockLine("1", 100)];
    const fin = computeQuotationFinancials(items, [], 0, true, {
      shippingCost: 0,
      certificationCharge: 0,
    });

    expect(fin.totalShipping).toBe(0);
    expect(fin.totalCertification).toBe(0);
    expect(fin.taxableBase).toBe(100);
    expect(fin.tax).toBe(20);
    expect(fin.finalTotal).toBe(120);
  });

  it("Scenario 6: Shipping only, no certification", () => {
    const items = [createMockLine("1", 100), createMockLine("2", 100)];
    const fin = computeQuotationFinancials(items, [], 0, true, {
      shippingCost: 50,
      certificationCharge: 0,
    });

    expect(fin.totalShipping).toBe(100); // 50 * 2
    expect(fin.totalCertification).toBe(0);
    expect(fin.taxableBase).toBe(300);
    expect(fin.tax).toBe(60);
    expect(fin.finalTotal).toBe(360);
  });

  it("Scenario 7: Certification only, no shipping", () => {
    const items = [createMockLine("1", 100), createMockLine("2", 100)];
    const fin = computeQuotationFinancials(items, [], 0, true, {
      shippingCost: 0,
      certificationCharge: 75,
    });

    expect(fin.totalShipping).toBe(0);
    expect(fin.totalCertification).toBe(150); // 75 * 2
    expect(fin.taxableBase).toBe(350);
    expect(fin.tax).toBe(70);
    expect(fin.finalTotal).toBe(420);
  });

  it("Bug #85: single-item markup stays isolated when header markupPct is 0", () => {
    const tempWithMarkup = { ...createMockLine("1", 100), markup_pct: 25 };
    const plainCatalog = createMockLine("2", 200);
    const fin = computeQuotationFinancials([tempWithMarkup, plainCatalog], [], 0, false);

    expect(fin.markupAmount).toBe(25);
    expect(fin.subtotalWithMarkup).toBe(325);
  });

  it("Bug #85: explicit 0% line markup is respected even when header markupPct > 0", () => {
    const exemptLine = { ...createMockLine("1", 100), markup_pct: 0 };
    const inheritLine = { ...createMockLine("2", 100), markup_pct: null };
    const fin = computeQuotationFinancials([exemptLine, inheritLine], [], 15, false);

    expect(fin.markupAmount).toBe(15);
    expect(fin.subtotalWithMarkup).toBe(215);
  });
});
