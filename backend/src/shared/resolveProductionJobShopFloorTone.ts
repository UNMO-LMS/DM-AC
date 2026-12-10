import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { pickPrimaryScheduleAssignment } from "./pickPrimaryScheduleAssignment";

export type ShopFloorTone = "running" | "paused" | "completed";

/** Shop-floor operation rows (Scheduling + "Operation:" in notes), with or without parent_job_id. */
export function isSchedulingOperationJob(job: SalesOrderItemJob): boolean {
  const notes = String(job.job_notes || "");
  return job.job_type === "Scheduling" && notes.includes("Operation:");
}

export function childOperationJobsForParent(
  parent: SalesOrderItemJob,
  allJobs: SalesOrderItemJob[]
): SalesOrderItemJob[] {
  const byParent = allJobs.filter(
    (c) => Number(c.parentJobId) === Number(parent.id) && isSchedulingOperationJob(c)
  );
  if (byParent.length > 0) return byParent;

  const lineId = parent.item?.id;
  if (lineId == null) return [];
  return allJobs.filter(
    (c) => c.id !== parent.id && c.item?.id === lineId && isSchedulingOperationJob(c)
  );
}

/** Icon tone for Associated Jobs: running only when an op is setup_ready or running. */
export function resolveShopFloorToneFromSchedulingStatuses(
  statuses: Iterable<string>,
  jobStatus?: string | null
): ShopFloorTone {
  const jobSt = String(jobStatus || "").toLowerCase();
  if (jobSt.includes("complet") || jobSt.includes("deliver")) return "completed";

  const list = [...statuses].map((s) => String(s || "").toLowerCase()).filter(Boolean);
  if (list.length === 0) return "paused";

  if (list.some((s) => s === "running" || s === "setup_ready")) return "running";
  if (list.some((s) => s === "paused")) return "paused";
  if (list.every((s) => s === "completed" || s === "cancelled")) {
    return jobSt.includes("complet") ? "completed" : "paused";
  }
  return "paused";
}

export function buildSchedulingStatusByOpJobId(
  assignments: JobScheduleAssignment[]
): Map<number, string> {
  const byJobId = new Map<number, JobScheduleAssignment[]>();
  for (const a of assignments) {
    const jid = Number(a.jobId);
    if (!jid) continue;
    const list = byJobId.get(jid) || [];
    list.push(a);
    byJobId.set(jid, list);
  }
  const statusByOp = new Map<number, string>();
  for (const [jid, list] of byJobId) {
    const primary = pickPrimaryScheduleAssignment(list);
    if (primary) statusByOp.set(jid, primary.schedulingStatus);
  }
  return statusByOp;
}

export function shopFloorToneForParentJob(
  parent: SalesOrderItemJob,
  allJobs: SalesOrderItemJob[],
  schedByOpId: Map<number, string>
): ShopFloorTone {
  const ops = childOperationJobsForParent(parent, allJobs);
  const jobIdsToCheck = ops.length > 0 ? ops.map((op) => op.id) : [parent.id];
  const statuses = jobIdsToCheck.map((jid) => schedByOpId.get(jid) || "pending");
  return resolveShopFloorToneFromSchedulingStatuses(statuses, parent.status);
}