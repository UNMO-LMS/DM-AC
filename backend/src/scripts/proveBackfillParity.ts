/**
 * Creates temporary unassigned fixed-machine ops and compares legacy vs new backfill plans.
 * LOCAL DB COPY ONLY.
 *
 *   npx ts-node --transpile-only src/scripts/proveBackfillParity.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Not } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import {
  legacyBackfillPlan,
  newAutoAssignFixedMachinePlan,
  diffBackfillPlans,
} from "../shared/schedulingBackfillDryRun";

const PROOF_PREFIX = "PROOF-BACKFILL-";

async function main() {
  await AppDataSource.initialize();
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const machineRepo = AppDataSource.getRepository(Machine);

  const machines = await machineRepo.find({ where: { category: "machine", status: "active" }, take: 20 });
  if (machines.length < 2) {
    console.error("Need active machines on DB copy");
    process.exit(1);
  }

  const createdJobs: SalesOrderItemJob[] = [];
  const ts = Date.now();
  for (let i = 0; i < 5; i++) {
    const m = machines[i % machines.length];
    createdJobs.push(
      await jobRepo.save(
        jobRepo.create({
          job_type: "Scheduling",
          status: "Active",
          ordered_qty: 1,
          required_machine_type: m.name,
          machineWorkCategoryId: null,
          estimated_setup_time_minutes: 10,
          estimated_runtime_minutes: 60,
          job_notes: `Operation: ${PROOF_PREFIX}${ts}-${i + 1} (Sequence: ${i + 1})`,
        })
      )
    );
  }

  console.log("Created proof operation jobs (no assignments):");
  console.log(createdJobs.map((j) => ({ id: j.id, required: j.required_machine_type })));

  const opJobs = await jobRepo.find({ where: { job_type: "Scheduling" }, relations: ["item"] });
  const operationJobs = opJobs.filter((op) => op.job_notes?.includes("Operation:"));
  const existingAssignments = await assignRepo.find({
    where: { schedulingStatus: Not("cancelled") },
    relations: ["job"],
  });
  const assignedJobIds = new Set(
    existingAssignments
      .map((a) => a.job?.id)
      .filter((id): id is number => id != null && id > 0)
  );
  const unassigned = operationJobs.filter((op) => !assignedJobIds.has(op.id));
  const allMachines = await machineRepo.find();

  const legacy = legacyBackfillPlan(unassigned, allMachines);
  const current = newAutoAssignFixedMachinePlan(unassigned, allMachines, assignedJobIds);
  const diff = diffBackfillPlans(legacy, current);

  const proofLegacy = legacy.filter((r) => createdJobs.some((j) => j.id === r.jobId));
  const proofCurrent = current.filter((r) => createdJobs.some((j) => j.id === r.jobId));

  console.log("\n--- Legacy plan (proof jobs only) ---");
  console.log(JSON.stringify(proofLegacy, null, 2));
  console.log("\n--- New auto-assign plan (proof jobs only) ---");
  console.log(JSON.stringify(proofCurrent, null, 2));
  console.log("\n--- Full diff (all unassigned fixed-machine) ---");
  console.log("onlyLegacy:", diff.onlyLegacy.length, diff.onlyLegacy.slice(0, 10));
  console.log("onlyCurrent:", diff.onlyCurrent.length, diff.onlyCurrent.slice(0, 10));

  const proofDiff = diffBackfillPlans(proofLegacy, proofCurrent);
  const ok = proofLegacy.length >= 5 && proofDiff.onlyLegacy.length === 0 && proofDiff.onlyCurrent.length === 0;

  for (const j of createdJobs) {
    await jobRepo.delete(j.id);
  }
  console.log("\nCleaned up proof jobs.");

  await AppDataSource.destroy();
  if (!ok) {
    console.error("FAIL: proof backfill parity");
    process.exit(1);
  }
  console.log("PASS: legacy and new plans match for 5 synthetic fixed-machine ops.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
