/**
 * Subcontract lines must not require BOM/routing at job creation (vendor-built).
 */
import { JobSnapshotService } from "../services/jobSnapshotService";
import { AppDataSource } from "../config/data-source";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

describe("JobSnapshotService.validateBOMAndRoutingForJobCreation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AppDataSource.getRepository as jest.Mock).mockImplementation((Entity: { name?: string }) => {
      const name = Entity?.name ?? String(Entity);
      if (name.includes("BOM")) {
        return { count: jest.fn().mockResolvedValue(0) };
      }
      if (name.includes("Routing")) {
        return { find: jest.fn().mockResolvedValue([]) };
      }
      return { count: jest.fn().mockResolvedValue(0), find: jest.fn().mockResolvedValue([]) };
    });
  });

  it("allows subcontracted catalog item with no BOM or routing", async () => {
    const result = await JobSnapshotService.validateBOMAndRoutingForJobCreation(
      42,
      true,
      false,
      false
    );
    expect(result.ok).toBe(true);
  });

  it("rejects non-subcontract item with no BOM", async () => {
    const result = await JobSnapshotService.validateBOMAndRoutingForJobCreation(
      42,
      false,
      false,
      false
    );
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/BOM components/);
  });
});
