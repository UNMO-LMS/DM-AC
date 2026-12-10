import {
  deriveOperationJobStatusFromAssignments,
  isStrictManufacturingJobComplete,
} from "../services/jobStatusSyncService";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";

type AssignmentStatusSlice = Pick<
  JobScheduleAssignment,
  "schedulingStatus" | "actualStartTime" | "actualSetupStartTime"
>;

function assign(
  schedulingStatus: string,
  times?: { actualStartTime?: Date | null; actualSetupStartTime?: Date | null }
): AssignmentStatusSlice {
  return {
    schedulingStatus,
    actualStartTime: times?.actualStartTime ?? null,
    actualSetupStartTime: times?.actualSetupStartTime ?? null,
  };
}

describe("isStrictManufacturingJobComplete", () => {
  it("does not treat Partially Completed as done", () => {
    expect(isStrictManufacturingJobComplete("Partially Completed", { ordered_qty: 10, produced_qty: 1 })).toBe(
      false
    );
    expect(isStrictManufacturingJobComplete("Completed", { ordered_qty: 10, produced_qty: 1 })).toBe(false);
    expect(isStrictManufacturingJobComplete("Completed", { ordered_qty: 10, produced_qty: 10 })).toBe(true);
  });
});

describe("deriveOperationJobStatusFromAssignments", () => {
  it("stays active when one card completed but another is still in progress", () => {
    expect(
      deriveOperationJobStatusFromAssignments([
        assign("completed"),
        assign("paused"),
      ])
    ).toBe("On Hold");
    expect(
      deriveOperationJobStatusFromAssignments([
        assign("completed"),
        assign("running"),
      ])
    ).toBe("Active");
    expect(
      deriveOperationJobStatusFromAssignments([
        assign("completed"),
        assign("pending"),
      ])
    ).toBe("Completed");
    expect(
      deriveOperationJobStatusFromAssignments([
        assign("completed"),
        assign("pending", { actualSetupStartTime: new Date() }),
      ])
    ).toBe("Active");
  });

  it("marks completed only when every card is terminal", () => {
    expect(
      deriveOperationJobStatusFromAssignments([
        assign("completed"),
        assign("cancelled"),
      ])
    ).toBe("Completed");
  });
});
