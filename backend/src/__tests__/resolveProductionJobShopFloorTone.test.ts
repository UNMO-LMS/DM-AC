import {
  resolveShopFloorToneFromSchedulingStatuses,
} from "../shared/resolveProductionJobShopFloorTone";

describe("resolveShopFloorToneFromSchedulingStatuses", () => {
  it("defaults to paused when no schedule rows", () => {
    expect(resolveShopFloorToneFromSchedulingStatuses([], "Active")).toBe("paused");
  });

  it("shows running only for setup_ready or running", () => {
    expect(resolveShopFloorToneFromSchedulingStatuses(["pending"], "Active")).toBe("paused");
    expect(resolveShopFloorToneFromSchedulingStatuses(["setup_ready"], "Active")).toBe("running");
    expect(resolveShopFloorToneFromSchedulingStatuses(["running"], "In Progress")).toBe("running");
    expect(resolveShopFloorToneFromSchedulingStatuses(["Running"], "Active")).toBe("running");
  });

  it("shows paused when any op is paused", () => {
    expect(resolveShopFloorToneFromSchedulingStatuses(["paused"], "In Progress")).toBe("paused");
    expect(resolveShopFloorToneFromSchedulingStatuses(["running", "paused"], "In Progress")).toBe("running");
  });

  it("respects completed job status", () => {
    expect(resolveShopFloorToneFromSchedulingStatuses(["completed"], "Completed")).toBe("completed");
  });
});