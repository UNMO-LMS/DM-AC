import type { EntityManager } from "typeorm";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { isSubcontractedJob } from "./jobMaterialAllocationPolicy";
import { resolveMaterialJobIdForAssignment } from "./freeIssueMaterialService";

function isWarehouseReservedJob(job: SalesOrderItemJob): boolean {
  if (job.sourceType === "reserved") return true;
  // Partial reserve still makes the remainder, so it needs its materials allocated.
  if (job.sourceType === "reserved_partial") return false;
  const notes = String(job.job_notes || "").toLowerCase();
  return (
    notes.includes("allocated from warehouse stock") ||
    notes.includes("job completed — reserved from warehouse") ||
    notes.includes("fulfilled using warehouse stock")
  );
}

/**
 * Shop-floor gate: manufacturing jobs with BOM demand must Allocate Resources
 * before setup/labor can start. Reserved FG and pure subcontract skips.
 */
export async function assertResourcesAllocatedForShopFloor(
  manager: EntityManager,
  assignment: JobScheduleAssignment,
  phase: "setup" | "runtime" | "resume" | "complete"
): Promise<void> {
  const block = await getResourcesAllocationBlockForAssignment(manager, assignment);
  if (!block) return;
  throw new Error(`Cannot ${phase === "complete" ? "complete" : `start ${phase}`}: ${block}`);
}

/** Null when OK to run; otherwise a short reason for portal lock / toast. */
export async function getResourcesAllocationBlockForAssignment(
  manager: EntityManager,
  assignment: JobScheduleAssignment
): Promise<string | null> {
  const materialJobId =
    (await resolveMaterialJobIdForAssignment(assignment)) || assignment.job?.id || null;
  if (!materialJobId) return null;

  const jobRepo = manager.getRepository(SalesOrderItemJob);
  let job = await jobRepo.findOne({
    where: { id: materialJobId },
    relations: ["item"],
  });
  if (!job) return null;

  if (isWarehouseReservedJob(job)) return null;

  // Vendor-sourced subcontract (no company material issued) — allocate N/A.
  if (isSubcontractedJob(job) && job.subcontractMaterialProvided !== true) {
    return null;
  }

  if (job.resourcesAllocated) return null;

  // Heal: allocations already cover BOM → flip the flag and allow.
  try {
    const { checkAndAutoScheduleIfFullyAllocated } = await import(
      "./jobSchedulingAutoAssignService"
    );
    const healed = await checkAndAutoScheduleIfFullyAllocated(job.id);
    if (healed) {
      job = (await jobRepo.findOne({ where: { id: job.id }, relations: ["item"] })) || job;
      if (job.resourcesAllocated) return null;
    }
  } catch {
    /* optional */
  }

  // Nothing on the BOM → Allocate Resources is not required.
  try {
    const { BOMExplosionService } = await import("./bomExplosionService");
    const demand = await BOMExplosionService.explodeBOMForJob(job.id);
    if (!demand.length) return null;
  } catch {
    /* if explode fails, still require the flag when unset */
  }

  if (job.resourcesAllocated) return null;

  const label = job.job_number || job.id;
  return `Resources have not been allocated for Job #${label}. Allocate Resources on the job before running operations.`;
}
