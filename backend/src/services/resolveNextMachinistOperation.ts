import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

export type NextMachinistOperation = {
  assignment_id: number | null;
  job_id: number;
  operation_name: string | null;
  operation_sequence: number | null;
  machine_name: string | null;
  machine_id: number | null;
  is_subcontracted: boolean;
  scheduling_status: string | null;
};

function opSequenceFromNotes(notes: string | null | undefined): number | null {
  if (!notes) return null;
  const m = notes.match(/Sequence:\s*(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function opNameFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const m = notes.match(/Operation:\s*(.+?)\s*\(/);
  return m ? m[1].trim() : null;
}

function statusKey(status: string | null | undefined): string {
  return String(status || "").toLowerCase();
}

function isTerminalAssignment(a: { schedulingStatus?: string | null }): boolean {
  const s = statusKey(a.schedulingStatus);
  return s === "completed" || s === "cancelled";
}

/**
 * Choose which next-op assignment to open after finishing the current card.
 * Prefers active/open cards over completed/cancelled cards.
 * If a card was consolidated into a switched batch, follows the target card.
 */
export function pickNextOperationAssignment<
  T extends {
    id: number;
    productionPartId?: number | null;
    schedulingStatus?: string | null;
    notes?: string | null;
  }
>(
  candidates: T[],
  currentProductionPartId: number | null | undefined
): T | null {
  if (!candidates.length) return null;

  // If any candidate was cancelled and merged into an active switched card, resolve to that target card
  const resolvedCandidates = candidates.map((c) => {
    if (statusKey(c.schedulingStatus) === "cancelled" && c.notes) {
      try {
        const meta = typeof c.notes === "string" ? JSON.parse(c.notes) : c.notes;
        const targetId = meta?._mergedIntoSwitchedPartAssignmentId;
        if (targetId) {
          const target = candidates.find((x) => x.id === targetId);
          if (target && !isTerminalAssignment(target)) {
            return target;
          }
        }
      } catch {}
    }
    return c;
  });

  const open = resolvedCandidates.filter((a) => !isTerminalAssignment(a as any));
  const currentPartId =
    currentProductionPartId != null && Number(currentProductionPartId) > 0
      ? Number(currentProductionPartId)
      : null;

  if (currentPartId != null) {
    // 1. Prefer matching the exact same production part batch on next op
    const matchOpen = open.find((a) => Number(a.productionPartId) === currentPartId);
    if (matchOpen) return matchOpen;

    // 2. Fallback: if not found by exact part ID (e.g. part was split/merged or landed on template),
    // prefer an open template card or any open card on the next operation
    const nonPartOpen = open.find((a) => a.productionPartId == null);
    if (nonPartOpen) return nonPartOpen;
    if (open.length > 0) return open[0];

    // 3. Fallback to terminal candidates only if no open cards exist
    const matchAny = resolvedCandidates.find((a) => Number(a.productionPartId) === currentPartId);
    if (matchAny) return matchAny;
    return resolvedCandidates[0] || null;
  }

  // Main / remaining path (currentProductionPartId == null):
  // 1. Prefer an open non-part template card
  const nonPartOpen = open.find((a) => a.productionPartId == null);
  if (nonPartOpen) return nonPartOpen;

  // 2. If the template was consolidated into a switched batch (or only switched cards exist), pick the open switched card!
  if (open.length > 0) return open[0];

  // 3. Only if no open cards exist at all on the next op, fall back to terminal candidates
  const nonPartAny = resolvedCandidates.find((a) => a.productionPartId == null);
  if (nonPartAny) return nonPartAny;
  return resolvedCandidates[0] || null;
}

/** Parent production job number stem from op job_number like "256.2" → "256". */
export function parentStemFromOpJobNumber(jobNumber: string | null | undefined): string | null {
  if (!jobNumber) return null;
  const m = String(jobNumber).trim().match(/^(.+)\.(\d+)$/);
  return m ? m[1] : null;
}

/**
 * Resolve sibling operation jobs for the SAME production parent only.
 * Never fall back to all Scheduling jobs for the SO line/item — that opens
 * another job's Op3 after completing Op2 (e.g. job 256 → unrelated job).
 */
export async function resolveSiblingOperationJobs(
  job: SalesOrderItemJob
): Promise<{ parentJobId: number | null; opJobs: SalesOrderItemJob[] }> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  let parentJobId = job.parentJobId != null ? Number(job.parentJobId) : null;

  if (!parentJobId || parentJobId <= 0) {
    const stem = parentStemFromOpJobNumber(job.job_number);
    if (stem) {
      const parentByNumber = await jobRepo.findOne({
        where: { job_number: stem, job_type: "Production" as any },
      });
      if (parentByNumber?.id) {
        parentJobId = parentByNumber.id;
      }
    }
  }

  if ((!parentJobId || parentJobId <= 0) && job.item?.id) {
    // Only safe when a single Production parent exists for this sales-order line.
    const parents = await jobRepo.find({
      where: { item: { id: job.item.id }, job_type: "Production" as any },
      order: { id: "ASC" },
    });
    if (parents.length === 1) {
      parentJobId = parents[0].id;
    } else if (parents.length > 1 && job.job_number) {
      const stem = parentStemFromOpJobNumber(job.job_number);
      const match = stem
        ? parents.find((p) => String(p.job_number || "") === stem)
        : undefined;
      if (match) parentJobId = match.id;
    }
  }

  if (!parentJobId || parentJobId <= 0) {
    return { parentJobId: null, opJobs: [] };
  }

  const opJobs = await jobRepo.find({
    where: { parentJobId },
    relations: ["item"],
  });
  return { parentJobId, opJobs };
}

/**
 * Next operation on the same production job (by sequence), if any remain.
 * Used by machinist UI after completing an op — show "Next Operation" vs "Back to Dashboard".
 */
export async function resolveNextMachinistOperation(
  assignment: JobScheduleAssignment
): Promise<NextMachinistOperation | null> {
  const job = assignment.job;
  if (!job) return null;

  const currentSeq =
    opSequenceFromNotes(job.job_notes) ??
    (typeof (assignment as any).operation_sequence === "number"
      ? Number((assignment as any).operation_sequence)
      : null);

  const { opJobs } = await resolveSiblingOperationJobs(job);
  if (!opJobs.length) return null;

  const sequenced = opJobs
    .map((j) => ({
      job: j,
      sequence: opSequenceFromNotes(j.job_notes) ?? Number.MAX_SAFE_INTEGER,
      name: opNameFromNotes(j.job_notes) || j.required_machine_type || null,
    }))
    .sort((a, b) => a.sequence - b.sequence || a.job.id - b.job.id);

  const currentJobId = job.id;
  let currentIdx = sequenced.findIndex((x) => x.job.id === currentJobId);
  // Sequence fallback is safe only inside one parent family (siblings above).
  if (currentIdx < 0 && currentSeq != null) {
    currentIdx = sequenced.findIndex((x) => x.sequence === currentSeq);
  }
  if (currentIdx < 0 || currentIdx >= sequenced.length - 1) return null;

  const next = sequenced[currentIdx + 1];
  const candidates = await AppDataSource.getRepository(JobScheduleAssignment).find({
    where: { job: { id: next.job.id } },
    relations: ["machine"],
    order: { id: "ASC" },
  });

  const nextAssignment = pickNextOperationAssignment(
    candidates,
    assignment.productionPartId
  );

  const isSubcontracted =
    Boolean(next.job.is_fully_subcontracted) ||
    next.job.sourceType === "subcontract_full" ||
    /subcontract/i.test(next.job.status || "");

  return {
    assignment_id: nextAssignment?.id ?? null,
    job_id: next.job.id,
    operation_name: next.name,
    operation_sequence: next.sequence < Number.MAX_SAFE_INTEGER ? next.sequence : null,
    machine_name: nextAssignment?.machine?.name ?? next.job.required_machine_type ?? null,
    machine_id: nextAssignment?.machine?.id ?? null,
    is_subcontracted: isSubcontracted,
    scheduling_status: nextAssignment?.schedulingStatus ?? next.job.status ?? null,
  };
}
