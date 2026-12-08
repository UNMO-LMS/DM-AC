import { describe, expect, it } from "vitest";

/** Mirrors ItemRowMenuV2 goView URL rules. */
function itemRowMenuV2ViewUrl(
  mode: "items" | "inventory" | "inventory-v2",
  itemId: number,
  tab?: string
): string {
  const from = mode === "inventory-v2" ? "inventory-v2" : mode === "inventory" ? "inventory" : "items";
  const viewBase =
    mode === "inventory-v2"
      ? `/inventory-v2/view/${itemId}`
      : `/items/view/${itemId}?from=${from}`;
  if (!tab) return viewBase;
  if (mode === "inventory-v2") return `/inventory-v2/view/${itemId}?tab=${tab}`;
  return `${viewBase}&tab=${tab}`;
}

describe("ItemRowMenuV2 view URLs", () => {
  it("uses query string for inventory-v2 tab links", () => {
    expect(itemRowMenuV2ViewUrl("inventory-v2", 42, "bom")).toBe("/inventory-v2/view/42?tab=bom");
    expect(itemRowMenuV2ViewUrl("inventory-v2", 42)).toBe("/inventory-v2/view/42");
  });

  it("keeps v1 inventory tab links on items/view", () => {
    expect(itemRowMenuV2ViewUrl("inventory", 5, "inventory")).toBe(
      "/items/view/5?from=inventory&tab=inventory"
    );
  });
});
