import { beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("assertResourcesAllocatedForShopFloor", () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it("blocks standard manufacture when resourcesAllocated is false and BOM has demand", async () => {
    jest.doMock("../services/freeIssueMaterialService", () => ({
      resolveMaterialJobIdForAssignment: jest.fn(async () => 661),
    }));
    jest.doMock("../services/jobSchedulingAutoAssignService", () => ({
      checkAndAutoScheduleIfFullyAllocated: jest.fn(async () => false),
    }));
    jest.doMock("../services/bomExplosionService", () => ({
      BOMExplosionService: {
        explodeBOMForJob: jest.fn(async () => [{ componentItemId: 1, totalDemand: 1 }]),
      },
    }));

    const job = {
      id: 661,
      job_number: null,
      resourcesAllocated: false,
      sourceType: "standard_manufacture",
      is_fully_subcontracted: false,
      job_notes: null,
      item: { free_issue: false, itemId: 1451 },
    };

    const manager = {
      getRepository: () => ({
        findOne: jest.fn(async () => job),
      }),
    };

    const { getResourcesAllocationBlockForAssignment, assertResourcesAllocatedForShopFloor } =
      require("../services/assertResourcesAllocatedForShopFloor");

    const block = await getResourcesAllocationBlockForAssignment(manager as any, {
      job: { id: 663, parentJobId: 661 },
    } as any);
    expect(block).toMatch(/Resources have not been allocated for Job #661/);

    await expect(
      assertResourcesAllocatedForShopFloor(manager as any, { job: { id: 663 } } as any, "setup")
    ).rejects.toThrow(/Allocate Resources/);
  });

  it("allows when resourcesAllocated is true", async () => {
    jest.doMock("../services/freeIssueMaterialService", () => ({
      resolveMaterialJobIdForAssignment: jest.fn(async () => 661),
    }));

    const manager = {
      getRepository: () => ({
        findOne: jest.fn(async () => ({
          id: 661,
          resourcesAllocated: true,
          sourceType: "standard_manufacture",
          item: {},
        })),
      }),
    };

    const { getResourcesAllocationBlockForAssignment } = require("../services/assertResourcesAllocatedForShopFloor");
    const block = await getResourcesAllocationBlockForAssignment(manager as any, {
      job: { id: 663 },
    } as any);
    expect(block).toBeNull();
  });

  it("skips reserved warehouse jobs", async () => {
    jest.doMock("../services/freeIssueMaterialService", () => ({
      resolveMaterialJobIdForAssignment: jest.fn(async () => 10),
    }));

    const manager = {
      getRepository: () => ({
        findOne: jest.fn(async () => ({
          id: 10,
          resourcesAllocated: false,
          sourceType: "reserved",
          item: {},
        })),
      }),
    };

    const { getResourcesAllocationBlockForAssignment } = require("../services/assertResourcesAllocatedForShopFloor");
    expect(
      await getResourcesAllocationBlockForAssignment(manager as any, { job: { id: 10 } } as any)
    ).toBeNull();
  });
});
