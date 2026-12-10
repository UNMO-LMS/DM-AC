import { describe, expect, it } from "vitest";
import {
  buildItemManufacturingTravelerPrintHtml,
  resolvePrintAssetUrl,
} from "./itemManufacturingTravelerPrint";
import type { CatalogItem } from "../types/item.types";

const baseItem: CatalogItem = {
  id: 1329,
  itemId: "HEE-A110920-599",
  itemName: "Locking Pins",
  itemTitle: "Locking Pins",
  itemSubtitle: "Locking Pins",
  item_type: "Make Sell",
  unit_of_measure: "Pieces",
  status: "Active",
  revision: "04.2",
  perUnitPrice: 0,
};

function mockRoutingOps(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    operationSequence: i + 1,
    operationName: `Doosan DNM5700 Operation ${i + 1}`,
    machineType: "Doosan DNM5700 CNC Mill with extra long resource name",
    setupTimeMinutes: 1,
    runtimePerUnitMinutes: 1,
    hourlyCostPerHour: 110,
    isSubcontracted: false,
    notes: "—",
  }));
}

describe("itemManufacturingTravelerPrint", () => {
  it("includes Figma traveler chrome and logo", () => {
    const html = buildItemManufacturingTravelerPrintHtml({
      item: baseItem,
      itemCode: "HEE-A110920-599",
      qrDataUrl: "data:image/png;base64,abc",
      bomComponents: [],
      routingOperations: mockRoutingOps(3),
      vendors: [],
      logoSrc: "https://example.com/CompanylogoItem.svg",
    });

    expect(html).toContain("Manufacturing Traveler");
    expect(html).toContain("https://example.com/CompanylogoItem.svg");
    expect(html).toContain("section-heading-bar");
    expect(html).toContain("Est. Cost (1 unit)");
    expect(html).toContain("table-card");
    expect(html).toContain("print-footer");
    expect(html).toContain("Routing Operations");
    expect(html).toContain("routing-table");
    expect(html).toContain("table-layout: fixed");
  });

  it("uses dense routing layout and fixed columns when many operations", () => {
    const ops = mockRoutingOps(12);
    const html = buildItemManufacturingTravelerPrintHtml({
      item: baseItem,
      itemCode: "HEE-A110920-599",
      qrDataUrl: "",
      bomComponents: [],
      routingOperations: ops,
      vendors: [],
    });

    expect(html).toContain("routing-table-dense");
    expect(html.match(/class="seq-badge"/g)?.length).toBe(12);
    expect(html).toContain("Operation 12");
    expect(html).toContain("Total Operations");
    expect(html).toContain(`<span class="summary-value">${ops.length}</span>`);
  });

  it("resolves relative asset URLs against origin", () => {
    expect(resolvePrintAssetUrl("/assets/logo.svg", "http://localhost:5173")).toBe(
      "http://localhost:5173/assets/logo.svg"
    );
  });
});
