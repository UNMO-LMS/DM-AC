import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { isFoRunPieceRuleEnabled } from "../config/foRunPieceRule";
import { isStrictManufacturingJobComplete } from "../services/jobStatusSyncService";
import {
  getActiveToolBreakageBlock,
  isSetupAwaitingLabor,
  isSetupCompleteOnAssignment,
} from "../services/schedulingAssignmentMeta";
import { pickPrimaryScheduleAssignment } from "./pickPrimaryScheduleAssignment";
import { childOperationJobsForParent } from "./resolveProductionJobShopFloorTone";

export type JobStatusIconKey = "pending" | "ready" | "running" | "pause" | "completed" | "firstoff";

const AGGREGATE_PRIORITY: JobStatusIconKey[] = [
  "pause",
  "running",
  "firstoff",
  "ready",
  "pending",
  "completed",
];

function isFoReworkAwaitingSetup(assignment: JobScheduleAssignment): boolean {
  if (!isFoRunPieceRuleEnabled()) return false;
  const attempts = Math.max(0, Number(assignment.foAttemptCount) || 0);
  if (attempts <= 0) return false;
  const st = String(assignment.schedulingStatus || "").toLowerCase();
  if (st !== "setup_pending") return false;
  return Boolean(assignment.firstOffRequired);
}

function isToolBlockedAssignment(a: JobScheduleAssignment): boolean {
  const block = getActiveToolBreakageBlock(a.notes);
  return Boolean(block?.isBlocked);
}

function isSetupDoneForFirstOff(a: JobScheduleAssignment): boolean {
  const displayStatusStr = String(a.schedulingStatus || "").toLowerCase();
  return Boolean(
    isSetupCompleteOnAssignment(a) ||
      displayStatusStr === "setup_ready" ||
      isSetupAwaitingLabor(a) ||
      ["setup_ready", "running", "paused", "completed"].includes(displayStatusStr)
  );
}

function isFirstOffPendingOnOp(a: JobScheduleAssignment): boolean {
  if (!a.firstOffRequired) return false;
  const fo = String(a.firstOffStatus || "pending").toLowerCase();
  if (fo === "approved" || fo === "not_required") return false;
  if (isFoReworkAwaitingSetup(a)) return false;
  return isSetupDoneForFirstOff(a);
}

/** Map one schedule assignment to a job status icon bucket (matches scheduling board). */
export function classifyAssignmentJobStatusIcon(a: JobScheduleAssignment): JobStatusIconKey | null {
  const status = String(a.schedulingStatus || "").toLowerCase();
  if (status === "cancelled") return null;

  if (isToolBlockedAssignment(a) || status === "paused") return "pause";
  if (status === "running") return "running";
  if (isFirstOffPendingOnOp(a)) return "firstoff";
  if (status === "setup_ready") return "ready";
  if (status === "completed") return "completed";
  if (["pending", "scheduled", "setup_pending"].includes(status)) return "pending";

  return "pending";
}

export function buildAssignmentsByOpJobId(
  assignments: JobScheduleAssignment[]
): Map<number, JobScheduleAssignment[]> {
  const byJobId = new Map<number, JobScheduleAssignment[]>();
  for (const a of assignments) {
    const jid = Number(a.jobId);
    if (!jid) continue;
    const list = byJobId.get(jid) || [];
    list.push(a);
    byJobId.set(jid, list);
  }
  return byJobId;
}

/** @deprecated Icon/status aggregation uses all rows per op — not primary only. */
export function buildPrimaryAssignmentByOpJobId(
  assignments: JobScheduleAssignment[]
): Map<number, JobScheduleAssignment> {
  const primaryByOp = new Map<number, JobScheduleAssignment>();
  for (const [jid, list] of buildAssignmentsByOpJobId(assignments)) {
    const primary = pickPrimaryScheduleAssignment(list);
    if (primary) primaryByOp.set(jid, primary);
  }
  return primaryByOp;
}

function aggregateIconKeys(keys: (JobStatusIconKey | null)[]): JobStatusIconKey {
  const present = new Set<JobStatusIconKey>();
  for (const k of keys) {
    if (k) present.add(k);
  }
  if (present.size === 0) return "pending";

  if (
    present.size === 1 &&
    present.has("completed") &&
    keys.every((k) => k === "completed" || k === null)
  ) {
    return "completed";
  }

  for (const p of AGGREGATE_PRIORITY) {
    if (present.has(p)) return p;
  }
  return "pending";
}

export function jobStatusIconKeyForParentJob(
  parent: SalesOrderItemJob,
  allJobs: SalesOrderItemJob[],
  assignmentsByOpId: Map<number, JobScheduleAssignment[]>
): JobStatusIconKey {
  const ops = childOperationJobsForParent(parent, allJobs);
  const jobIdsToCheck = ops.length > 0 ? ops.map((op) => op.id) : [parent.id];

  /** Any active row on an op counts (same rule as scheduling `resolveJobStatusIcon`). */
  const keys: (JobStatusIconKey | null)[] = [];
  for (const jid of jobIdsToCheck) {
    const rows = assignmentsByOpId.get(jid) || [];
    if (rows.length === 0) {
      keys.push("pending");
      continue;
    }
    for (const a of rows) {
      keys.push(classifyAssignmentJobStatusIcon(a));
    }
  }

  const fromOps = aggregateIconKeys(keys);

  if (ops.length > 0) {
    return fromOps;
  }

  if (
    isStrictManufacturingJobComplete(parent.status, {
      ordered_qty: parent.ordered_qty,
      produced_qty: parent.produced_qty,
    })
  ) {
    return "completed";
  }

  const onParent = assignmentsByOpId.get(parent.id) || [];
  if (onParent.length > 0) {
    const parentKeys = onParent.map((a) => classifyAssignmentJobStatusIcon(a));
    return aggregateIconKeys(parentKeys);
  }

  return fromOps;
}