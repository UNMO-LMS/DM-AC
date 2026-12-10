import {
  CATALOG_SURFACES_EXCLUDING_GROUP_PARENTS,
  excludeGroupParentItems,
  isInventoryGroupParent,
  legacyGroupFieldsInBody,
  sqlExcludeGroupParents,
  sqlExcludeV2SizeChildren,
  sqlInventoryV2ListRow,
  sqlItemsV2ListRow,
  sqlLegacyCatalogListRow,
  sqlLegacyItemsListRow,
} from "./itemGroupCatalog";

describe("itemGroupCatalog", () => {
  it("builds SQL exclude predicate for table alias", () => {
    expect(sqlExcludeGroupParents("item")).toBe("COALESCE(item.is_group, 0) = 0");
    expect(sqlExcludeGroupParents("i")).toBe("COALESCE(i.is_group, 0) = 0");
  });

  it("detects group parent rows", () => {
    expect(isInventoryGroupParent({ isGroup: true })).toBe(true);
    expect(isInventoryGroupParent({ is_group: 1 })).toBe(true);
    expect(isInventoryGroupParent({ isGroup: false })).toBe(false);
  });

  it("builds SQL to hide v2 size children from legacy inventory", () => {
    expect(sqlExcludeV2SizeChildren("item")).toBe("item.parent_item_id IS NULL");
    expect(sqlLegacyCatalogListRow("item")).toContain("is_group");
    expect(sqlLegacyCatalogListRow("item")).toContain("parent_item_id IS NULL");
    expect(sqlInventoryV2ListRow("item")).toContain("group_key");
    expect(sqlInventoryV2ListRow("item")).toContain("inventory_v2_listed");
    expect(sqlItemsV2ListRow("item")).toContain("items_v2_listed");
    expect(sqlItemsV2ListRow("item")).toContain("inventory_v2_listed");
    expect(sqlItemsV2ListRow("item")).toContain("Assemblies Component");
    expect(sqlItemsV2ListRow("item")).toContain("Buy Only");
    expect(sqlLegacyItemsListRow("item")).toContain("Buy Only");
    expect(sqlLegacyItemsListRow("item")).toContain("Make Only");
  });

  it("filters group parents from in-memory catalog rows (canary seed simulation)", () => {
    const rows = [
      { id: 1, itemName: "EN8", isGroup: false },
      { id: 2, itemName: "EN8 Round Bar", isGroup: true, groupKey: "RM|EN8|ROUND" },
      { id: 3, itemName: "EN8", isGroup: false, parentItemId: 2, sizeLabel: "OD25 L3000" },
    ];
    const visible = excludeGroupParentItems(rows);
    expect(visible.map((r) => r.id)).toEqual([1, 3]);
  });

  it("rejects legacy group field writes on standard item APIs", () => {
    expect(legacyGroupFieldsInBody({ itemName: "x" })).toBe(false);
    expect(legacyGroupFieldsInBody({ is_group: true })).toBe(true);
    expect(legacyGroupFieldsInBody({ parentItemId: 5 })).toBe(true);
    expect(legacyGroupFieldsInBody({ size_key: "k" })).toBe(true);
  });

  it("documents catalog surfaces that hide group parents", () => {
    expect(CATALOG_SURFACES_EXCLUDING_GROUP_PARENTS.length).toBeGreaterThanOrEqual(8);
    expect(CATALOG_SURFACES_EXCLUDING_GROUP_PARENTS).toContain("GET /api/items");
  });
});
