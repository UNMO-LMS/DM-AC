import { describe, expect, it } from "vitest";
import { buildInventoryV2DetailTags } from "./inventoryV2DetailTags";
import { RAW_MATERIAL_CATEGORY } from "../types/item.types";

describe("buildInventoryV2DetailTags", () => {
  it("includes category, material form, and item type for raw material", () => {
    const tags = buildInventoryV2DetailTags({
      id: 1,
      inventory_category: RAW_MATERIAL_CATEGORY,
      material_form: "Round Bar",
      item_type: "Buy Only",
    });
    expect(tags.map((t) => t.label)).toEqual(
      expect.arrayContaining(["Raw Material", "Round Bar", "Buy Only"])
    );
    expect(tags[0]?.tone).toBe("category");
  });
});
