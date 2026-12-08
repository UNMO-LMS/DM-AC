/** Mirrors itemManufacturingTravelerPdfGenerator routing section gate. */
export function itemReportIncludesRoutingSection(isMake: boolean, routingOperationCount: number): boolean {
  return isMake && routingOperationCount > 0;
}

describe("item manufacturing traveler sections", () => {
  it("includes routing when make item has routing rows", () => {
    expect(itemReportIncludesRoutingSection(true, 3)).toBe(true);
  });

  it("omits routing when make item has no routing rows", () => {
    expect(itemReportIncludesRoutingSection(true, 0)).toBe(false);
  });

  it("omits routing for non-make items even if routing rows exist in catalog", () => {
    expect(itemReportIncludesRoutingSection(false, 5)).toBe(false);
  });
});
