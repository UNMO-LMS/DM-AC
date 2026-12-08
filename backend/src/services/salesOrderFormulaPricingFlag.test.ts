import { EntityManager } from "typeorm";
import { Quotation } from "../entity/Quotation";
import {
  formulaPricingFlagFromQuotation,
  resolveSalesOrderFormulaPricingFlag,
} from "./salesOrderFormulaPricingFlag";

function mockManager(quotation: Pick<Quotation, "id" | "use_material_formula_pricing"> | null) {
  const findOne = jest.fn().mockResolvedValue(quotation);
  const manager = {
    getRepository: jest.fn().mockReturnValue({ findOne }),
  } as unknown as EntityManager;
  return { manager, findOne };
}

describe("formulaPricingFlagFromQuotation", () => {
  it("matches createSalesOrderFromQuotation: copies quotation flag onto new SO", () => {
    expect(formulaPricingFlagFromQuotation({ use_material_formula_pricing: true })).toBe(true);
    expect(formulaPricingFlagFromQuotation({ use_material_formula_pricing: false })).toBe(false);
    expect(formulaPricingFlagFromQuotation({ use_material_formula_pricing: undefined as any })).toBe(
      false
    );
  });
});

describe("resolveSalesOrderFormulaPricingFlag", () => {
  const prev = process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;

  afterEach(() => {
    if (prev === undefined) delete process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;
    else process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = prev;
  });

  it("uses explicit body true before linked quotation and env", async () => {
    process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = "false";
    const { manager, findOne } = mockManager({ id: 9, use_material_formula_pricing: false });
    await expect(resolveSalesOrderFormulaPricingFlag(manager, true, 9)).resolves.toBe(true);
    expect(findOne).not.toHaveBeenCalled();
  });

  it("uses explicit body false before linked quotation and env", async () => {
    process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = "true";
    const { manager, findOne } = mockManager({ id: 9, use_material_formula_pricing: true });
    await expect(resolveSalesOrderFormulaPricingFlag(manager, false, 9)).resolves.toBe(false);
    expect(findOne).not.toHaveBeenCalled();
  });

  it("accepts string 'true' / 'false' from body", async () => {
    const { manager, findOne } = mockManager({ id: 1, use_material_formula_pricing: true });
    await expect(resolveSalesOrderFormulaPricingFlag(manager, "false", 1)).resolves.toBe(false);
    await expect(resolveSalesOrderFormulaPricingFlag(manager, "true", 1)).resolves.toBe(true);
    expect(findOne).not.toHaveBeenCalled();
  });

  it("uses linked quotation when body omits flag", async () => {
    process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = "true";
    const { manager, findOne } = mockManager({ id: 42, use_material_formula_pricing: true });
    await expect(resolveSalesOrderFormulaPricingFlag(manager, undefined, 42)).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledWith({
      where: { id: 42 },
      select: ["id", "use_material_formula_pricing"],
    });

    const linkedFalse = mockManager({ id: 42, use_material_formula_pricing: false });
    await expect(resolveSalesOrderFormulaPricingFlag(linkedFalse.manager, null, 42)).resolves.toBe(
      false
    );
  });

  it("falls back to env when no explicit flag and no usable quotation link", async () => {
    delete process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING;
    const { manager, findOne } = mockManager(null);
    await expect(resolveSalesOrderFormulaPricingFlag(manager, undefined, null)).resolves.toBe(false);

    process.env.DEFAULT_USE_MATERIAL_FORMULA_PRICING = "true";
    await expect(resolveSalesOrderFormulaPricingFlag(manager, undefined, 0)).resolves.toBe(true);
    expect(findOne).not.toHaveBeenCalled();
  });
});
