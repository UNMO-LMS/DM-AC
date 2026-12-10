import { describe, it, expect } from "@jest/globals";
import { buildSalesOrderPdfData } from "../controllers/salesOrderController";

describe("buildSalesOrderPdfData pricing & fields alignment", () => {
  it("embeds per-line markups and renders line lead times", async () => {
    const data = await buildSalesOrderPdfData({
      id: 50,
      sales_order_number: "SO-500",
      subtotal: 1230,
      tax_amount: 0,
      total_amount: 1230,
      customer: { customerName: "Acme Ltd" },
      items: [
        {
          id: 1,
          itemTitle: "Orifice Plate",
          lead_time: "5-7 days",
          price: 150,
          quantity: 4,
          total: 600,
          markup_pct: null,
        },
        {
          id: 2,
          itemTitle: "Orifice Plate",
          lead_time: "10-12 days",
          price: 150,
          quantity: 4,
          total: 630,
          markup_pct: 5,
        },
      ],
    } as any);

    expect(data.items[0].subtotal).toBe(600);
    expect(data.items[0].price).toBe(150);
    expect(data.items[0].leadTime).toBe("5-7 days");

    expect(data.items[1].subtotal).toBe(630);
    expect(data.items[1].price).toBe(157.5);
    expect(data.items[1].leadTime).toBe("10-12 days");

    expect(data.subtotal).toBe(1230);
  });

  it("fetches shipping_cost, certifications_charge, and discount from linked quotation when missing on SO", async () => {
    const data = await buildSalesOrderPdfData({
      id: 51,
      sales_order_number: "SO-501",
      subtotal: 1000,
      include_tax: true,
      tax_amount: 210,
      total_amount: 1260,
      customer: {},
      items: [
        {
          itemTitle: "Component X",
          price: 500,
          quantity: 2,
          total: 1000,
        },
      ],
      quotation: {
        shipping_cost: 50,
        certifications_charge: 100,
        certifications_title: "Certificate of Conformity",
        discount: 100,
        discount_type: "amount",
        discount_value: 100,
        markup_percent: 0,
      },
    } as any);

    expect(data.shippingCost).toBe(50);
    expect(data.certificationsCharge).toBe(100);
    expect(data.certificationsTitle).toBe("Certificate of Conformity");
    expect(data.discount).toBe(100);
    expect(data.subtotal).toBe(1000);
    expect(data.tax).toBe(210); // 20% on (1000 - 100 + 50 + 100) = 210
    expect(data.total).toBe(1260); // 1000 - 100 + 210 + 50 + 100 = 1260
  });
});
