import { describe, expect, it } from "vitest";
import { aggregateInventoryV2CatalogByGrade } from "./inventoryV2GradeCatalog";
import type { CatalogItem } from "../types/item.types";

const rawParent = (overrides: Partial<CatalogItem>): CatalogItem =>
  ({
    id: 1,
    itemName: "EN8 Round Bar",
    item_type: "Buy Only",
    inventory_category: "Raw Material",
    material_grade: "EN8",
    material_form: "Round Bar",
    is_group: true,
    ...overrides,
  }) as CatalogItem;

describe("aggregateInventoryV2CatalogByGrade", () => {
  it("merges multiple material forms for the same grade into one list row", () => {
    const rows = aggregateInventoryV2CatalogByGrade([
      rawParent({ id: 10, material_form: "Round Bar", inventory: { quantityOnHand: 5, quantityAvailable: 5 } }),
      rawParent({
        id: 20,
        material_form: "Hollow Bar",
        itemName: "EN8 Hollow Bar",
        itemImage: "/uploads/en8-cover.jpg",
        inventory: { quantityOnHand: 3, quantityAvailable: 2 },
      }),
      { id: 99, itemName: "Bolt M8", inventory_category: "Consumables & Hardware" } as CatalogItem,
    ]);

    const en8 = rows.find((r) => r.v2GradeHub?.materialGrade === "EN8");
    expect(en8).toBeTruthy();
    expect(en8?.itemName).toBe("EN8");
    expect(en8?.itemSubtitle).toContain("Round Bar");
    expect(en8?.itemSubtitle).toContain("Hollow Bar");
    expect(en8?.inventory?.quantityOnHand).toBe(8);
    expect(en8?.itemImage).toBe("/uploads/en8-cover.jpg");
    expect(en8?.v2GradeHub?.gradeCoverImage).toBe("/uploads/en8-cover.jpg");
    expect(rows.some((r) => r.id === 99)).toBe(true);
    expect(rows.filter((r) => r.material_grade === "EN8").length).toBe(1);
  });
});
