import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { In } from "typeorm";
import { isSwitchedProductionPartAssignment } from "./productionPartSwitchService";

export function extractOperationSequence(
  notes: string | null,
  jobNumber?: string | null
): number {
  if (notes) {
    const mSeq = notes.match(/Sequence:\s*(\d+)/i);
    if (mSeq) return parseInt(mSeq[1], 10);
    const mOp = notes.match(/OP\s*(\d+)/i);
    if (mOp) return parseInt(mOp[1], 10);
  }
  const dotted = String(jobNumber || "").trim().match(/^\d+\.([\d.]+)$/);
  if (dotted) return parseInt(dotted[1], 10);
  return 0;
}

export function extractOperationName(notes: string | null): string | null {
  if (!notes) return null;
  const m = notes.match(/Operation:\s*(.+?)\s*\(/i);
  if (m) return m[1].trim();
  const mSimple = notes.match(/Operation:\s*([^;,\n]+)/i);
  if (mSimple) return mSimple[1].trim();
  return null;
}

/** Lock when a prior routing operation on the same item is incomplete. */
export async function computeRoutingLockedStatus(
  assignments: JobScheduleAssignment[]
): Promise<Map<number, { is_locked: boolean; locked_reason: string | null }>> {
  const result = new Map<number, { is_locked: boolean; locked_reason: string | null }>();
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

  const itemIds = Array.from(
    new Set(
      assignments
        .filter((a) => a.job?.job_notes?.includes("Operation:") && a.job?.item?.id)
        .map((a) => a.job!.item!.id)
    )
  );

  if (itemIds.length === 0) {
    for (const a of assignments) {
      result.set(a.id, { is_locked: false, locked_reason: null });
    }
    return result;
  }

  // 1. Fetch all opJobs in one batch query
  const allOpJobs = await jobRepo.find({
    where: { item: { id: In(itemIds) }, job_type: "Scheduling" as any },
    relations: ["item"],
  });
  const opJobsByItem = new Map<number, SalesOrderItemJob[]>();
  for (const job of allOpJobs) {
    if (job.item?.id) {
      const arr = opJobsByItem.get(job.item.id) || [];
      arr.push(job);
      opJobsByItem.set(job.item.id, arr);
    }
  }

  // 2. Fetch all assignments for all opJobs in one batch query
  const allOpJobIds = allOpJobs.map((j) => j.id);
  const allPrevAssignments =
    allOpJobIds.length > 0
      ? await assignmentRepo.find({
          where: { job: { id: In(allOpJobIds) } },
          relations: ["job"],
        })
      : [];
  const assignmentsByJobId = new Map<number, JobScheduleAssignment[]>();
  for (const pa of allPrevAssignments) {
    if (pa.job?.id) {
      const arr = assignmentsByJobId.get(pa.job.id) || [];
      arr.push(pa);
      assignmentsByJobId.set(pa.job.id, arr);
    }
  }

  for (const a of assignments) {
    if (isSwitchedProductionPartAssignment(a)) {
      result.set(a.id, { is_locked: false, locked_reason: null });
      continue;
    }
    if (!a.job?.job_notes?.includes("Operation:") || !a.job?.item?.id) {
      result.set(a.id, { is_locked: false, locked_reason: null });
      continue;
    }
    const seq = extractOperationSequence(a.job.job_notes, a.job.job_number);
    const itemId = a.job.item.id;
    const opJobs = opJobsByItem.get(itemId) || [];
    const opJobsWithSeq = opJobs
      .filter((j) => j.job_notes?.includes("Operation:"))
      .sort(
        (x, y) =>
          extractOperationSequence(x.job_notes, x.job_number) -
          extractOperationSequence(y.job_notes, y.job_number)
      );
    const prevOps = opJobsWithSeq.filter(
      (j) => extractOperationSequence(j.job_notes, j.job_number) < seq
    );

    if (prevOps.length === 0) {
      result.set(a.id, { is_locked: false, locked_reason: null });
      continue;
    }

    const blockingOp = prevOps.find((prevJob) => {
      const status = String(prevJob.status || "").toLowerCase();
      // Job-level completion (incl. subcontract after PO receive) unlocks the next op
      if (status.includes("complet") || status.includes("cancel")) return false;

      const pas = assignmentsByJobId.get(prevJob.id) || [];
      if (pas.length === 0) {
        // No machine assignment: subcontract ops stay blocked until job status is Completed
        return true;
      }
      // One finished switched batch must not unlock the units still running on this op.
      return pas.some((pa) => {
        const st = String(pa.schedulingStatus || "").toLowerCase();
        return st !== "completed" && st !== "cancelled";
      });
    });

    if (!blockingOp) {
      result.set(a.id, { is_locked: false, locked_reason: null });
      continue;
    }

    const blockingName =
      extractOperationName(blockingOp.job_notes) ||
      `Operation ${extractOperationSequence(blockingOp.job_notes, blockingOp.job_number)}`;
    result.set(a.id, {
      is_locked: true,
      locked_reason: `Locked – Waiting for ${blockingName} to complete.`,
    });
  }
  return result;
}

/** Validate operation actual start and end timestamps against prior operations in sequence. */
export async function validateOperationTimestamps(
  assignment: JobScheduleAssignment,
  newStart?: Date | null,
  newEnd?: Date | null
): Promise<void> {
  if (newStart && newEnd && newEnd.getTime() < newStart.getTime()) {
    throw new Error("Actual end time cannot be earlier than actual start time.");
  }

  // Switched production batches may start on the next op before the prior op finishes remaining qty.
  // Same exemption as computeRoutingLockedStatus — do not enforce full prior-op end before this start.
  if (isSwitchedProductionPartAssignment(assignment)) {
    return;
  }

  if (!assignment.job?.item?.id) return;

  const seq = extractOperationSequence(assignment.job.job_notes, assignment.job.job_number);
  if (seq <= 1) return;

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

  const itemId = assignment.job.item.id;
  const opJobs = await jobRepo.find({
    where: { item: { id: itemId }, job_type: "Scheduling" as any },
    relations: ["item"],
  });

  const prevOps = opJobs
    .filter((j) => extractOperationSequence(j.job_notes, j.job_number) < seq)
    .sort(
      (x, y) =>
        extractOperationSequence(x.job_notes, x.job_number) -
        extractOperationSequence(y.job_notes, y.job_number)
    );

  if (prevOps.length === 0) return;

  const prevJobIds = prevOps.map((j) => j.id);
  const prevAssignments = await assignmentRepo.find({
    where: { job: { id: In(prevJobIds) } },
    relations: ["job"],
  });

  for (const prevJob of prevOps) {
    const pa = prevAssignments.find((x) => x.job?.id === prevJob.id);
    const prevStart = pa?.actualStartTime || pa?.actualSetupStartTime || pa?.startedAt;
    const prevEnd = pa?.actualEndTime || pa?.completedAt;

    if (newStart) {
      if (prevEnd && newStart.getTime() < prevEnd.getTime()) {
        const prevSeq = extractOperationSequence(prevJob.job_notes, prevJob.job_number);
        throw new Error(
          `Actual start time (${newStart.toLocaleString()}) cannot be earlier than OP${prevSeq} actual end time (${prevEnd.toLocaleString()}).`
        );
      }
      if (prevStart && newStart.getTime() < prevStart.getTime()) {
        const prevSeq = extractOperationSequence(prevJob.job_notes, prevJob.job_number);
        throw new Error(
          `Actual start time (${newStart.toLocaleString()}) cannot be earlier than OP${prevSeq} actual start time (${prevStart.toLocaleString()}).`
        );
      }
    }

    if (newEnd) {
      if (prevEnd && newEnd.getTime() < prevEnd.getTime()) {
        const prevSeq = extractOperationSequence(prevJob.job_notes, prevJob.job_number);
        throw new Error(
          `Actual end time (${newEnd.toLocaleString()}) cannot be earlier than OP${prevSeq} actual end time (${prevEnd.toLocaleString()}).`
        );
      }
    }
  }
}

