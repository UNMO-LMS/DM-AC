import { describe, expect, it } from "vitest";
import { resolveHeaderModule } from "./Header";

describe("resolveHeaderModule inventory routes", () => {
  it("Items 2 add opens v2 create modal on items-v2 list", () => {
    expect(resolveHeaderModule("/items-v2").addPath).toBe("/items-v2?create=1");
    expect(resolveHeaderModule("/items-v2/view/99").addPath).toBe("/items-v2?create=1");
  });

  it("uses Inventory 2 add path for /inventory-v2", () => {
    expect(resolveHeaderModule("/inventory-v2").addPath).toBe("/inventory-v2?create=1");
    expect(resolveHeaderModule("/inventory-v2/view/12").addPath).toBe("/inventory-v2?create=1");
  });

  it("uses Inventory 1 add path for /inventory only", () => {
    expect(resolveHeaderModule("/inventory").addPath).toBe("/inventory?create=1");
    expect(resolveHeaderModule("/inventory/adjust").addPath).toBe("/inventory?create=1");
  });
});
