import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import { ItemTag } from "../entity/ItemTag";
import { ItemVendor } from "../entity/ItemVendor";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { Routing } from "../entity/Routing";
import { getItemCostForQuotation } from "../controllers/quotationItemCostController";
import { computeQuotationItemCost } from "../services/quotationItemCostService";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

const TBATTERY_PARENT_ID = 9001;

function tbatteryFixture() {
  const compA = {
    id: 101,
    itemName: "BOM A",
    default_unit_price: 10,
    perUnitPrice: 10,
    item_type: "Buy Only",
  };
  const compB = {
    id: 102,
    itemName: "BOM B",
    default_unit_price: 10,
    perUnitPrice: 10,
    item_type: "Buy Only",
  };
  const bomEntries = [
    {
      id: 1,
      parentItemId: TBATTERY_PARENT_ID,
      componentItemId: compA.id,
      componentItem: compA,
      quantityPerUnit: 1,
      includeCostInBom: true,
      unitPrice: null,
      createdAt: new Date("2020-01-01"),
    },
    {
      id: 2,
      parentItemId: TBATTERY_PARENT_ID,
      componentItemId: compB.id,
      componentItem: compB,
      quantityPerUnit: 100,
      includeCostInBom: true,
      unitPrice: null,
      createdAt: new Date("2020-01-02"),
    },
  ];
  const routings = [
    {
      id: 1,
      itemId: TBATTERY_PARENT_ID,
      operationSequence: 1,
      operationName: "Machine",
      setupTimeMinutes: 1,
      runtimePerUnitMinutes: 1,
      hourlyCostPerHour: 45,
      firstOffRequired: false,
      firstOffDurationMinutes: 0,
      firstOffCost: 0,
      isSubcontracted: false,
      machineType: null,
    },
  ];
  return { bomEntries, routings, compA, compB };
}

function installTbatteryRepos() {
  const { bomEntries, routings } = tbatteryFixture();
  const mockedGetRepository = AppDataSource.getRepository as unknown as jest.Mock;
  const { compA, compB } = tbatteryFixture();
  mockedGetRepository.mockImplementation((entity: unknown) => {
    if (entity === BOM) {
      return { find: async () => bomEntries };
    }
    if (entity === Routing) {
      return { find: async () => routings };
    }
    if (entity === ItemVendor) {
      return { find: async () => [] };
    }
    if (entity === ItemTag) {
      return { find: async () => [] };
    }
    if (entity === Item) {
      return {
        find: async () => [compA, compB],
        findOne: async () => null,
      };
    }
    if (entity === Machine || entity === MachineCostVariable) {
      return { find: async () => [], findOne: async () => null };
    }
    return { find: async () => [], findOne: async () => null };
  });
}

describe("tbattery-style calculator item (BOM non-Material × qty_per_unit)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installTbatteryRepos();
  });

  const cases = [
    { qty: 1, total: 1011.5 },
    { qty: 10, total: 10108.25 },
    { qty: 100, total: 101075.75 },
  ];

  it.each(cases)(
    "computeQuotationItemCost qty $qty → £$total",
    async ({ qty, total }) => {
      const result = await computeQuotationItemCost(TBATTERY_PARENT_ID, qty, {
        debugCost: qty === 1,
      });
      expect(result.totalCost).toBe(total);
      expect(result.bomCost).toBe(1010 * qty);
    }
  );

  it.each(cases)(
    "GET item-cost endpoint qty $qty → £$total",
    async ({ qty, total }) => {
      const json = jest.fn();
      const req = {
        params: { itemId: String(TBATTERY_PARENT_ID) },
        query: { quantity: String(qty) },
        body: {},
      } as any;
      await getItemCostForQuotation(req, { json } as any);
      const payload = json.mock.calls[0][0] as {
        ok: boolean;
        totalCost: number;
        price: number;
      };
      expect(payload.ok).toBe(true);
      expect(payload.totalCost).toBe(total);
      expect(payload.price).toBe(total / qty);
    }
  );

  it("uses lowest vendor price when no primary vendor is set", async () => {
    const { bomEntries, routings, compA, compB } = tbatteryFixture();
    const mockedGetRepository = AppDataSource.getRepository as unknown as jest.Mock;
    mockedGetRepository.mockImplementation((entity: unknown) => {
      if (entity === BOM) return { find: async () => bomEntries };
      if (entity === Routing) return { find: async () => routings };
      if (entity === ItemVendor) {
        return {
          find: async (opts: { where?: { isPrimary?: boolean } }) => {
            if (opts?.where?.isPrimary) return [];
            return [
              { itemId: compA.id, unitPrice: 10, isPrimary: false },
              { itemId: compB.id, unitPrice: 10, isPrimary: false },
            ];
          },
        };
      }
      if (entity === ItemTag) return { find: async () => [] };
      if (entity === Item) {
        return { find: async () => [compA, compB], findOne: async () => null };
      }
      if (entity === Machine || entity === MachineCostVariable) {
        return { find: async () => [], findOne: async () => null };
      }
      return { find: async () => [], findOne: async () => null };
    });
    const result = await computeQuotationItemCost(TBATTERY_PARENT_ID, 1);
    expect(result.totalCost).toBe(1011.5);
  });

  it("debugCost explains prior BOM £0 (non-Material used unit price once)", async () => {
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    await computeQuotationItemCost(TBATTERY_PARENT_ID, 1, { debugCost: true, traceId: "TBATTERY" });
    const joined = logSpy.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(joined).toMatch(/bomVariableTotal=1010/);
    expect(joined).toMatch(/bomCost=1010/);
    logSpy.mockRestore();
  });
});
