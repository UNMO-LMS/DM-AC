/**
 * First-off flags are snapshotted onto both the operation job and the schedule
 * assignment. They can drift (e.g. FO turned off on the job while the assignment
 * still says pending). Labor must only be gated when **both** still require FO.
 */
type JobFoSnapshot = {
  first_off_required?: boolean;
  first_off_duration_minutes?: number;
  first_off_cost?: number;
};

export type ResolvedFirstOff = {
  required: boolean;
  durationMinutes: number;
  cost: number;
  status: "not_required" | "pending" | "approved" | "rejected";
};

function asBool(v: unknown): boolean {
  if (v === true || v === 1 || v === "1") return true;
  return false;
}

export function resolveAssignmentFirstOff(input: {
  firstOffRequired?: boolean | number | string | null;
  firstOffDurationMinutes?: number | string | null;
  firstOffCost?: number | string | null;
  firstOffStatus?: string | null;
  schedulingStatus?: string | null;
  job?: JobFoSnapshot | null;
}): ResolvedFirstOff {
  const assignmentReq = asBool(input.firstOffRequired);
  const jobLoaded = input.job != null && typeof input.job === "object";
  const jobReq = jobLoaded ? asBool(input.job?.first_off_required) : null;

  /**
   * When the op job is loaded: FO is required only if assignment AND job agree.
   * - Stale assignment FO + job false → not required (heal)
   * - Assignment false + job true → not required (op was scheduled without FO)
   * When job is not loaded: trust the assignment flag alone.
   */
  const required = jobLoaded ? assignmentReq && Boolean(jobReq) : assignmentReq;

  const durationMinutes = required
    ? Number(input.firstOffDurationMinutes ?? input.job?.first_off_duration_minutes ?? 0)
    : 0;
  const cost = required ? Number(input.firstOffCost ?? input.job?.first_off_cost ?? 0) : 0;
  const isCompleted = String(input.schedulingStatus || "").toLowerCase() === "completed";

  if (!required) {
    return { required: false, durationMinutes: 0, cost: 0, status: "not_required" };
  }

  let status = String(input.firstOffStatus || "not_required").toLowerCase() as ResolvedFirstOff["status"];
  if (status !== "pending" && status !== "approved" && status !== "rejected") {
    status = "pending";
  }

  // Completed jobs must not be retroactively blocked by template changes.
  if (isCompleted && status === "pending") {
    return { required: false, durationMinutes: 0, cost: 0, status: "not_required" };
  }

  return { required, durationMinutes, cost, status };
}

/** Clear stale FO flags on the assignment when FO is not actually required. */
export function applyResolvedFirstOffToAssignment(
  assignment: {
    firstOffRequired?: boolean;
    firstOffStatus?: string | null;
  },
  resolved: ResolvedFirstOff
): boolean {
  let changed = false;
  if (!resolved.required) {
    if (assignment.firstOffRequired) {
      assignment.firstOffRequired = false;
      changed = true;
    }
    if (assignment.firstOffStatus && assignment.firstOffStatus !== "not_required") {
      assignment.firstOffStatus = "not_required";
      changed = true;
    }
  }
  return changed;
}
