import { describe, expect, it } from "vitest";
import type { ScheduleAssignment } from "../types/scheduling.types";
import {
  classifyOpJobStatusIcon,
  resolveJobStatusIcon,
  resolveSalesOrderJobStatusIcon,
} from "./jobStatusIcon";

function op(partial: Partial<ScheduleAssignment> & { id: number; job_id: number }): ScheduleAssignment {
  return {
    machine_id: 1,
    machine_name: "M1",
    scheduling_status: "pending",
    ...partial,
  } as ScheduleAssignment;
}

describe("jobStatusIcon", () => {
  it("prefers running over pending when another op on the same job is pending", () => {
    const anchor = op({ id: 1, job_id: 100, parent_job_id: 100, scheduling_status: "running" });
    const other = op({ id: 2, job_id: 101, parent_job_id: 100, scheduling_status: "pending" });
    const r = resolveJobStatusIcon([anchor, other], anchor);
    expect(r.key).toBe("running");
  });

  it("classifies paused ops", () => {
    const a = op({ id: 3, job_id: 100, scheduling_status: "paused" });
    expect(classifyOpJobStatusIcon(a)).toBe("pause");
  });

  it('does not treat "Partially Completed" as completed for sales order rows', () => {
    const r = resolveSalesOrderJobStatusIcon({
      status: "Partially Completed",
      produced_qty: 3,
      ordered_qty: 10,
      shop_floor_tone: "paused",
    });
    expect(r.key).not.toBe("completed");
    expect(r.key).toBe("pending");
  });

  it("uses job_status_icon from API when present", () => {
    const r = resolveSalesOrderJobStatusIcon({
      status: "Partially Completed",
      job_status_icon: "running",
    });
    expect(r.key).toBe("running");
  });
});