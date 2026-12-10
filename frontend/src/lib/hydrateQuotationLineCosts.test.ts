import { describe, expect, it, vi, beforeEach } from "vitest";
import { roundMoney } from "./quotationMath";
import { computeBilletFormula } from "../features/bom/utils/materialFormulaCost";
import type { QuotationLineItem } from "../types/quotation.types";

const { getItemCostMock } = vi.hoisted(() => ({
  getItemCostMock: vi.fn(),
}));

vi.mock("../api/quotationService", () => ({
  quotationService: {
    getItemCost: getItemCostMock,
  },
}));

import { hydrateQuotationLineCosts } from "./hydrateQuotationLineCosts";

const billetBase = {
  xMm: 320,
  yMm: 60,
  zMm: 50,
  finishedLengthMm: 100,
  cleanupAllowanceMm: 3,
  densityGcm3: 7.85,
  price: 2,
  priceBasis: "per_kg" as const,
  blockMode: "cut" as const,
};

function calculatorLine(overrides: Partial<QuotationLineItem> = {}): QuotationLineItem {
  return {
    key: "line-1",
    item_title: "TEMP ITEM 7",
    item_subtitle: "",
    itemId: 7001,
    quantity: 5,
    price: 6.0288,
    total: 30.14,
    pricingMode: "calculator",
    setupCost: 0,
    firstOffCost: 0,
    unitRuntimeCost: 0,
    unitBomCost: 6.0288,
    is_subcontracted: false,
    vendor_id: null,
    ...overrides,
  } as QuotationLineItem;
}

describe("hydrateQuotationLineCosts — sales order formula gate", () => {
  beforeEach(() => {
    getItemCostMock.mockReset();
  });

  it("flag true: keeps £30.14 total after hydrate (no repricing)", async () => {
    getItemCostMock.mockResolvedValue({
      ok: true,
      itemId: 7001,
      quantity: 5,
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 15,
      totalCost: 75.35,
      bomCost: 75,
      routingCost: 0,
      bomComponents: [],
      routingOperations: [],
      hasBom: true,
      hasRouting: false,
    });

    const line = calculatorLine();
    const { lines, repriced } = await hydrateQuotationLineCosts([line], {
      useMaterialFormulaPricing: true,
    });

    expect(repriced).toBe(false);
    expect(lines[0].total).toBe(30.14);
    expect(getItemCostMock).toHaveBeenCalledWith(7001, 5, {
      useMaterialFormulaPricing: true,
    });
  });

  it("flag true: stock refresh hydrate still keeps snapshot", async () => {
    getItemCostMock.mockResolvedValue({
      ok: true,
      itemId: 7001,
      quantity: 5,
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 15,
      totalCost: 75.35,
      bomCost: 75,
      routingCost: 0,
      bomComponents: [],
      routingOperations: [],
      hasBom: true,
      hasRouting: false,
    });

    const { lines } = await hydrateQuotationLineCosts([calculatorLine()], {
      useMaterialFormulaPricing: true,
    });
    expect(lines[0].total).toBe(30.14);
  });

  it("legacy catalog line without pricing_mode gets breakdown and reprices", async () => {
    getItemCostMock.mockResolvedValue({
      ok: true,
      itemId: 42,
      quantity: 10,
      setupCost: 100,
      firstOffCost: 0,
      unitRuntimeCost: 2,
      unitBomCost: 1,
      totalCost: 130,
      bomCost: 10,
      routingCost: 120,
      bomComponents: [],
      routingOperations: [],
      hasBom: true,
      hasRouting: true,
    });

    const line = calculatorLine({
      itemId: 42,
      quantity: 10,
      price: 13,
      total: 130,
      pricingMode: undefined,
      setupCost: undefined,
      unitRuntimeCost: undefined,
      unitBomCost: undefined,
    });

    const { lines } = await hydrateQuotationLineCosts([line], {
      useMaterialFormulaPricing: false,
    });

    expect(lines[0].setupCost).toBe(100);
    expect(lines[0].unitRuntimeCost).toBe(2);
    expect(lines[0].unitBomCost).toBe(1);
    expect(lines[0].total).toBe(130);
    expect(roundMoney(lines[0].price!)).toBe(13);
  });

  it("flag false: reprices from legacy item-cost", async () => {
    getItemCostMock.mockResolvedValue({
      ok: true,
      itemId: 7001,
      quantity: 5,
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      unitBomCost: 15.07,
      totalCost: 75.35,
      bomCost: 75.35,
      routingCost: 0,
      bomComponents: [],
      routingOperations: [],
      hasBom: true,
      hasRouting: false,
    });

    const { lines } = await hydrateQuotationLineCosts([calculatorLine({ total: 30.14, price: 6.03 })], {
      useMaterialFormulaPricing: false,
    });

    expect(lines[0].total).toBe(75.35);
    expect(lines[0].unitBomCost).toBe(15.07);
    expect(getItemCostMock).toHaveBeenCalledWith(7001, 5, expect.any(Object));
    expect(getItemCostMock).not.toHaveBeenCalledWith(
      7001,
      5,
      expect.objectContaining({ useMaterialFormulaPricing: true })
    );
  });

  it("billet formula qty 5 BOM-only → £30.14 line total", () => {
    const r = computeBilletFormula({ ...billetBase, qty: 5 });
    expect(r.lineCost).toBeCloseTo(30.144, 6);
    const total = Math.round(r.lineCost * 100) / 100;
    expect(total).toBe(30.14);
  });
});
