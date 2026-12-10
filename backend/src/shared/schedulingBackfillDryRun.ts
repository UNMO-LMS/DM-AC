import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";

export type BackfillDryRunRow = {
  jobId: number;
  machineId: number;
  machineName: string;
  requiredMachineType: string | null;
};

/** Legacy backfill matching (pre step-5 delegate) — fixed-machine ops only. */
export function legacyBackfillPlan(
  unassigned: SalesOrderItemJob[],
  machines: Machine[]
): BackfillDryRunRow[] {
  const rows: BackfillDryRunRow[] = [];

  for (const op of unassigned) {
    if (op.machineWorkCategoryId != null && Number(op.machineWorkCategoryId) > 0) continue;

    const reqType = (op.required_machine_type || "").trim().toLowerCase();
    const notesReq = (op.job_notes || "").toLowerCase();

    const match = machines.find(
      (m) =>
        (reqType &&
          (m.name.toLowerCase() === reqType ||
            m.machineType?.toLowerCase() === reqType ||
            m.name.toLowerCase().includes(reqType))) ||
        (notesReq && notesReq.includes(m.name.toLowerCase()))
    );

    if (match) {
      rows.push({
        jobId: op.id,
        machineId: match.id,
        machineName: match.name,
        requiredMachineType: op.required_machine_type,
      });
    }
  }

  rows.sort((a, b) => a.jobId - b.jobId || a.machineId - b.machineId);
  return rows;
}

/** Fixed-machine slice of autoAssignOperationsToMatchingMachines (no DB writes). */
export function newAutoAssignFixedMachinePlan(
  unassigned: SalesOrderItemJob[],
  machines: Machine[],
  existingByJobId: Set<number>
): BackfillDryRunRow[] {
  const machineList = machines.map((m) => ({
    name: (m.name || "").trim().toLowerCase(),
    type: (m.machineType || "").trim().toLowerCase(),
    original: m,
  }));

  const rows: BackfillDryRunRow[] = [];

  for (const opJob of unassigned) {
    if (existingByJobId.has(opJob.id)) continue;

    if (opJob.machineWorkCategoryId != null && Number(opJob.machineWorkCategoryId) > 0) continue;

    const required = opJob.required_machine_type?.trim().toLowerCase();
    if (!required || required === "not assigned") continue;

    let match = machineList.find((m) => m.name === required || m.type === required);
    if (!match) {
      try {
        const regex = new RegExp(`\\b${required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        match = machineList.find((m) => regex.test(m.name) || regex.test(m.type));
      } catch {
        /* ignore */
      }
    }
    if (!match) {
      match = machineList.find((m) => m.name.includes(required) || required.includes(m.name));
    }
    if (!match) continue;

    rows.push({
      jobId: opJob.id,
      machineId: match.original.id,
      machineName: match.original.name,
      requiredMachineType: opJob.required_machine_type,
    });
  }

  rows.sort((a, b) => a.jobId - b.jobId || a.machineId - b.machineId);
  return rows;
}

export function diffBackfillPlans(
  legacy: BackfillDryRunRow[],
  current: BackfillDryRunRow[]
): { onlyLegacy: BackfillDryRunRow[]; onlyCurrent: BackfillDryRunRow[] } {
  const key = (r: BackfillDryRunRow) => `${r.jobId}:${r.machineId}`;
  const legacySet = new Set(legacy.map(key));
  const currentSet = new Set(current.map(key));

  return {
    onlyLegacy: legacy.filter((r) => !currentSet.has(key(r))),
    onlyCurrent: current.filter((r) => !legacySet.has(key(r))),
  };
}
