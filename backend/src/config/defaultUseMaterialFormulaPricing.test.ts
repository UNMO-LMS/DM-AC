import { defaultUseMaterialFormulaPricing } from "./defaultUseMaterialFormulaPricing";

describe("defaultUseMaterialFormulaPricing", () => {
  const prev = process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;

  afterEach(() => {
    if (prev === undefined) delete process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;
    else process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = prev;
  });

  it("defaults true when unset", () => {
    delete process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;
    expect(defaultUseMaterialFormulaPricing()).toBe(false);
  });

  it("reads true from env", () => {
    process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = "true";
    expect(defaultUseMaterialFormulaPricing()).toBe(true);
  });
});
