import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  buildAssignmentsByOpJobId,
  classifyAssignmentJobStatusIcon,
  jobStatusIconKeyForParentJob,
} from "../shared/resolveJobStatusIconKey";

function assign(partial: Partial<JobScheduleAssignment> & { id: number; jobId: number }): JobScheduleAssignment {
  return {
    schedulingStatus: "pending",
    firstOffRequired: false,
    firstOffStatus: "not_required",
    notes: null,
    foAttemptCount: 0,
    ...partial,
  } as JobScheduleAssignment;
}

describe("resolveJobStatusIconKey", () => {
  it("prefers running when another assignment on the same op is completed", () => {
    const completed = assign({ id: 1, jobId: 500, schedulingStatus: "completed" });
    const running = assign({ id: 2, jobId: 500, schedulingStatus: "running" });
    expect(classifyAssignmentJobStatusIcon(completed)).toBe("completed");
    expect(classifyAssignmentJobStatusIcon(running)).toBe("running");

    const byOp = buildAssignmentsByOpJobId([completed, running]);
    const parent = { id: 462, status: "Open", ordered_qty: 5, produced_qty: 2 } as SalesOrderItemJob;
    const op = {
      id: 500,
      parentJobId: 462,
      job_type: "Scheduling",
      job_notes: "Operation: Mill",
    } as SalesOrderItemJob;

    const key = jobStatusIconKeyForParentJob(parent, [parent, op], byOp);
    expect(key).toBe("running");
  });
});