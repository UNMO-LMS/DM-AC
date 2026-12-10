import { describe, expect, it } from "@jest/globals";
import { buildQuotationPdfData } from "../controllers/quotationController";
import { buildSalesOrderPdfData } from "../controllers/salesOrderController";
import {
  distributeMarkupInPdfItems,
  resolvePdfLineRawTotal,
} from "../utils/pdfMarkupDistribution";

describe("resolvePdfLineRawTotal", () => {
  it("strictly calculates total as unitPrice × quantity when unit price and qty are positive", () => {
    expect(resolvePdfLineRawTotal({ price: 96.47, quantity: 3, total: 289.4 })).toBe(289.41);
    expect(resolvePdfLineRawTotal({ price: 62.67, quantity: 15, total: 940.0 })).toBe(940.05);
    expect(resolvePdfLineRawTotal({ price: 83.33, quantity: 1, total: 83.33 })).toBe(83.33);
  });

  it("uses unit×qty when it matches stored total", () => {
    expect(resolvePdfLineRawTotal({ price: 10, quantity: 3, total: 30 })).toBe(30);
  });
});

describe("distributeMarkupInPdfItems", () => {
  it("spreads markup proportionally across eligible lines", () => {
    const items = distributeMarkupInPdfItems(
      [
        { price: 100, quantity: 1, subtotal: 100 },
        { price: 200, quantity: 1, subtotal: 200 },
      ],
      330
    );

    expect(items[0].subtotal).toBe(110);
    expect(items[0].price).toBe(110);
    expect(items[1].subtotal).toBe(220);
    expect(items[1].price).toBe(220);
    expect(items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(330);
  });

  it("SO line 25.73 x 30 @ 50% => subtotal 1157.85, unit 38.60", () => {
    const rawSubtotal = resolvePdfLineRawTotal({ price: 25.73, quantity: 30, total: 771.9 });
    expect(rawSubtotal).toBe(771.9);
    const [line] = distributeMarkupInPdfItems(
      [{ price: 25.73, quantity: 30, subtotal: rawSubtotal, markup_pct: 50 }],
      1157.85
    );
    expect(line.subtotal).toBe(1157.85);
    expect(line.price).toBe(38.6);
  });

  it("skips additional-cost lines", () => {
    const items = distributeMarkupInPdfItems(
      [
        { price: 100, quantity: 1, subtotal: 100, label: "standard" },
        { price: 50, quantity: 1, subtotal: 50, label: "additional" },
      ],
      165,
      {
        shouldSkipMarkup: (item) => item.label === "additional",
      }
    );

    expect(items[0].subtotal).toBe(115);
    expect(items[1].subtotal).toBe(50);
    expect(items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(165);
  });
});

describe("buildQuotationPdfData markup", () => {
  it("embeds markup into line subtotals for PDF output", async () => {
    const data = await buildQuotationPdfData({
      id: 1,
      quotation_number: "Q-100",
      subtotal: 330,
      tax_amount: 0,
      total_amount: 330,
      markup_percent: 10,
      items: [
        {
          item_title: "Widget A",
          price: 100,
          quantity: 1,
          total: 100,
        },
        {
          item_title: "Widget B",
          price: 200,
          quantity: 1,
          total: 200,
        },
      ],
    });

    expect(data.items[0].subtotal).toBe(110);
    expect(data.items[1].subtotal).toBe(220);
    expect(data.items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(330);
    expect(data.subtotal).toBe(330);
  });

  it("uses per-line markup values when provided on quotation items", async () => {
    const data = await buildQuotationPdfData({
      id: 2,
      quotation_number: "Q-101",
      subtotal: 350,
      tax_amount: 0,
      total_amount: 350,
      markup_percent: 0,
      items: [
        {
          item_title: "Widget A",
          price: 100,
          quantity: 1,
          total: 100,
          markup_pct: 10,
        },
        {
          item_title: "Widget B",
          price: 200,
          quantity: 1,
          total: 200,
          markup_pct: 20,
        },
      ],
    });

    expect(data.items[0].subtotal).toBe(110);
    expect(data.items[1].subtotal).toBe(240);
    expect(data.items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(350);
    expect(data.subtotal).toBe(350);
  });

  it("recalculates tax and total from line subtotals instead of stale DB amounts", async () => {
    const data = await buildQuotationPdfData({
      id: 67,
      quotation_number: "SI-QT-00067",
      subtotal: 240_014.57,
      tax_amount: 48_466.41,
      total_amount: 290_798.48,
      include_tax: true,
      markup_percent: 0,
      items: [
        {
          item_title: "Aggregate lines",
          price: 200_012.1425,
          quantity: 1,
          total: 200_012.1425,
          markup_pct: 20,
        },
      ],
    });

    expect(data.subtotal).toBe(240_014.57);
    expect(data.tax).toBe(48_002.91);
    expect(data.total).toBe(288_017.48);
  });
});

describe("buildSalesOrderPdfData markup", () => {
  it("uses per-line markup values when provided on sales order items", async () => {
    const data = await buildSalesOrderPdfData({
      id: 9,
      sales_order_number: "SO-900",
      subtotal: 350,
      tax_amount: 0,
      total_amount: 350,
      customer: {},
      items: [
        {
          itemTitle: "Widget A",
          price: 100,
          quantity: 1,
          total: 100,
          markup_pct: 10,
        },
        {
          itemTitle: "Widget B",
          price: 200,
          quantity: 1,
          total: 200,
          markup_pct: 20,
        },
      ],
    } as any);

    expect(data.items[0].subtotal).toBe(110);
    expect(data.items[1].subtotal).toBe(240);
    expect(data.items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(350);
    expect(data.subtotal).toBe(350);
  });
});
