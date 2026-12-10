import { isLineSubcontracted } from "../utils/subcontractFlags";

describe("quotation subcontract BOM/routing policy", () => {
  it("treats pricing_mode subcon as subcontracted even when flag is false", () => {
    expect(
      isLineSubcontracted({
        is_subcontracted: false,
        pricing_mode: "subcon",
      })
    ).toBe(true);
  });

  it("treats is_subcontracted as subcontracted", () => {
    expect(
      isLineSubcontracted({
        is_subcontracted: true,
        pricing_mode: "manual",
      })
    ).toBe(true);
  });
});
