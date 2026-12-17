import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("../config/loadEnv", () => ({ loadEnv: jest.fn() }));

const mockFindOne = jest.fn();

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(() => ({
      findOne: (...args: unknown[]) => mockFindOne(...args),
    })),
  },
}));

describe("assertVendorEligibleForPurchase", () => {
  const env = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...env };
    delete process.env.VENDOR_NDA_REQUIRED;
  });

  afterEach(() => {
    process.env = { ...env };
  });

  function load() {
    return require("../services/vendorNdaEligibility.service") as typeof import("../services/vendorNdaEligibility.service");
  }

  it("no-op when flag OFF", async () => {
    const { assertVendorEligibleForPurchase } = load();
    await assertVendorEligibleForPurchase(99);
    expect(mockFindOne).not.toHaveBeenCalled();
  });

  it("throws 422 when flag ON and vendor not approved", async () => {
    process.env.VENDOR_NDA_REQUIRED = "1";
    mockFindOne.mockResolvedValue({
      id: 5,
      vendorName: "Acme",
      ndaGrandfathered: false,
      ndaStatus: "draft",
    } as never);
    const { assertVendorEligibleForPurchase, VendorNdaNotApprovedError } = load();
    await expect(assertVendorEligibleForPurchase(5)).rejects.toBeInstanceOf(VendorNdaNotApprovedError);
  });

  it("passes when grandfathered", async () => {
    process.env.VENDOR_NDA_REQUIRED = "true";
    mockFindOne.mockResolvedValue({
      id: 5,
      vendorName: "Legacy Co",
      ndaGrandfathered: true,
      ndaStatus: null,
    } as never);
    const { assertVendorEligibleForPurchase } = load();
    await expect(assertVendorEligibleForPurchase(5)).resolves.toBeUndefined();
  });
});