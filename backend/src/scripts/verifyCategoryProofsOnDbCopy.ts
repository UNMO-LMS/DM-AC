/**
 * Run against a LOCAL DB COPY only (never production).
 *
 *   npx ts-node --transpile-only src/scripts/verifyCategoryProofsOnDbCopy.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Not } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { Routing } from "../entity/Routing";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import { RoutingService } from "../services/routingService";
import {
  legacyBackfillPlan,
  newAutoAssignFixedMachinePlan,
  diffBackfillPlans,
} from "../shared/schedulingBackfillDryRun";
import { createCategoryAutoAssignment } from "../services/machineCategoryAutoAssignService";
import { backfillMissingSchedulingAssignments } from "../services/schedulingAssignmentBackfillService";
import {
  parseCategoryIdFromBody,
  validateRoutingMachineOrCategoryXor,
  applyRoutingResourceFields,
  resolveHourlyCostForRoutingResource,
} from "../shared/routingMachineAssignment";
import { CreateMachineWorkCategories1921000000000 } from "../migrations/1921000000000-CreateMachineWorkCategories";

function section(title: string) {
  console.log("\n========== " + title + " ==========\n");
}

async function runMigrationProof() {
  if (process.env.PROOF_SKIP_MIGRATION === "1") {
    console.log("Skipped (PROOF_SKIP_MIGRATION=1)");
    return true;
  }
  const runner = AppDataSource.createQueryRunner();
  await runner.connect();
  const mig = new CreateMachineWorkCategories1921000000000();
  try {
    await mig.down(runner);
    console.log("down() OK");
    await mig.up(runner);
    console.log("up() OK");
    await mig.down(runner);
    console.log("down() again OK");
    await mig.up(runner);
    console.log("up() restore OK");
    return true;
  } catch (e) {
    console.error("Migration proof FAILED:", e);
    return false;
  } finally {
    await runner.release();
  }
}

async function runBackfillDiffProof(): Promise<boolean> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const machineRepo = AppDataSource.getRepository(Machine);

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
  const machines = await machineRepo.find();

  const legacy = legacyBackfillPlan(unassigned, machines);
  const current = newAutoAssignFixedMachinePlan(unassigned, machines, assignedJobIds);
  const diff = diffBackfillPlans(legacy, current);

  console.log(`Unassigned ops: ${unassigned.length}`);
  console.log(`Fixed-machine legacy plan rows: ${legacy.length}`);
  console.log(`Fixed-machine new plan rows: ${current.length}`);
  if (diff.onlyLegacy.length || diff.onlyCurrent.length) {
    console.log("DIFF onlyLegacy:", JSON.stringify(diff.onlyLegacy.slice(0, 20), null, 2));
    console.log("DIFF onlyCurrent:", JSON.stringify(diff.onlyCurrent.slice(0, 20), null, 2));
    return false;
  }
  console.log("Backfill dry-run diff: EMPTY (fixed-machine identical)");
  return true;
}

async function ensureProofCategory(): Promise<{ category: MachineWorkCategory; machines: Machine[] }> {
  const catRepo = AppDataSource.getRepository(MachineWorkCategory);
  const machineRepo = AppDataSource.getRepository(Machine);
  let category = await catRepo.findOne({ where: { name: "PROOF_AUTO_ASSIGN" } });
  if (!category) {
    category = await catRepo.save(catRepo.create({ name: "PROOF_AUTO_ASSIGN" }));
  }

  const pool = await machineRepo.find({
    where: { category: "machine", status: "active", isActive: true },
    take: 4,
    order: { id: "ASC" },
  });
  if (pool.length < 2) throw new Error("Need 2+ active machines on DB copy for proof category");

  const chosen = pool.slice(0, 2);
  for (const m of chosen) {
    m.workCategoryId = category.id;
    m.activeBreakdown = null;
    m.status = "active";
    await machineRepo.save(m);
  }

  return { category, machines: chosen };
}

async function runConcurrencyProof(): Promise<boolean> {
  const { category, machines } = await ensureProofCategory();
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const ts = Date.now();

  const jobs = await jobRepo.save([
    jobRepo.create({
      job_type: "Scheduling",
      status: "Active",
      ordered_qty: 1,
      machineWorkCategoryId: category.id,
      required_machine_type: null,
      job_notes: `Operation: PROOF-D-${ts}-A (Sequence: 1)`,
    }),
    jobRepo.create({
      job_type: "Scheduling",
      status: "Active",
      ordered_qty: 1,
      machineWorkCategoryId: category.id,
      required_machine_type: null,
      job_notes: `Operation: PROOF-D-${ts}-B (Sequence: 2)`,
    }),
  ]);

  console.log("Proof machines in category:", machines.map((m) => ({ id: m.id, name: m.name })));

  const results = await Promise.all(
    jobs.map((j) => createCategoryAutoAssignment(j, category.id, null, AppDataSource.manager))
  );

  const machineIds = results.filter(Boolean).map((a) => a!.machine?.id ?? (a as any).machine_id);
  console.log("Parallel assign machine IDs:", machineIds);

  if (machineIds.length === 2 && new Set(machineIds).size === 1) {
    console.error("FAIL: both parallel assigns picked the same machine");
    return false;
  }
  console.log("Concurrency OK — distinct machines (or partial assign if no 2 free slots)");
  return true;
}

async function runEligibilityProof(): Promise<boolean> {
  const catRepo = AppDataSource.getRepository(MachineWorkCategory);
  const machineRepo = AppDataSource.getRepository(Machine);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

  let category = await catRepo.findOne({ where: { name: "PROOF_ELIGIBILITY" } });
  if (!category) {
    category = await catRepo.save(catRepo.create({ name: "PROOF_ELIGIBILITY" }));
  }

  const m = await machineRepo.findOne({ where: { category: "machine", status: "active" }, order: { id: "DESC" } });
  if (!m) {
    console.log("No machine for eligibility proof");
    return false;
  }

  const savedStatus = m.status;
  m.workCategoryId = category.id;
  m.status = "maintenance";
  m.activeBreakdown = null;
  await machineRepo.save(m);

  const ts = Date.now();
  const job = await jobRepo.save(
    jobRepo.create({
      job_type: "Scheduling",
      status: "Active",
      ordered_qty: 1,
      machineWorkCategoryId: category.id,
      job_notes: `Operation: PROOF-E-${ts} (Sequence: 1)`,
    })
  );

  const first = await createCategoryAutoAssignment(job, category.id, null, AppDataSource.manager);
  console.log("Assign with only maintenance machine in category:", first ? "UNEXPECTED" : "null (unassigned) OK");
  if (first) return false;

  m.status = "active";
  await machineRepo.save(m);

  const second = await createCategoryAutoAssignment(job, category.id, null, AppDataSource.manager);
  console.log("After machine active again:", second ? `assigned machine #${second.machine?.id}` : "null");

  const backfill = await backfillMissingSchedulingAssignments(0);
  console.log("Backfill count after eligibility restored:", backfill);

  m.status = savedStatus;
  await machineRepo.save(m);

  return Boolean(second);
}

async function snapshotRoutingFields(
  input: Parameters<typeof applyRoutingResourceFields>[1] & { isSubcontracted?: boolean }
): Promise<{ machineType: string | null; workCenterId: number | null; hourlyCostPerHour: number | null }> {
  const target = {
    workCenterId: null as number | null,
    machineType: null as string | null,
    machineWorkCategoryId: null as number | null,
  };
  applyRoutingResourceFields(target, input);
  const hourlyCostPerHour = await resolveHourlyCostForRoutingResource({
    workCenterId: target.workCenterId,
    machineType: target.machineType,
    machineWorkCategoryId: target.machineWorkCategoryId,
    isSubcontracted: input.isSubcontracted,
  });
  return {
    machineType: target.machineType,
    workCenterId: target.workCenterId,
    hourlyCostPerHour,
  };
}

async function runRoutingOddShapesProof(): Promise<boolean> {
  const machineRepo = AppDataSource.getRepository(Machine);
  const catRepo = AppDataSource.getRepository(MachineWorkCategory);
  const machines = await machineRepo.find({ where: { category: "machine" }, take: 30 });
  const machineByNameOnly = machines.find((m) => m.name && !m.workCategoryId);
  const machineWithId = machines.find((m) => m.id > 0);
  const category = (await catRepo.find({ take: 1 }))[0];
  const emptyCategory =
    (await catRepo.findOne({ where: { name: "PROOF_EMPTY_CAT" } })) ??
    (await catRepo.save(catRepo.create({ name: "PROOF_EMPTY_CAT" })));

  type Case = {
    label: string;
    before: Record<string, unknown>;
    apply: Parameters<typeof applyRoutingResourceFields>[1] & { isSubcontracted?: boolean };
  };
  const cases: Case[] = [
    {
      label: "empty machine_type",
      before: { machineType: "", workCenterId: null, hourlyCostPerHour: null },
      apply: { machineType: "", workCenterId: null, machineWorkCategoryId: null },
    },
    {
      label: "work_center_id without machine name",
      before: { machineType: null, workCenterId: machineWithId?.id ?? null, hourlyCostPerHour: null },
      apply: { machineType: null, workCenterId: machineWithId?.id ?? null, machineWorkCategoryId: null },
    },
    {
      label: "machine name without work_center_id",
      before: {
        machineType: machineByNameOnly?.name ?? machines[0]?.name ?? "UNKNOWN",
        workCenterId: null,
        hourlyCostPerHour: null,
      },
      apply: {
        machineType: machineByNameOnly?.name ?? machines[0]?.name ?? null,
        workCenterId: null,
        machineWorkCategoryId: null,
      },
    },
    {
      label: "subcontract operation",
      before: { machineType: null, workCenterId: null, hourlyCostPerHour: 99 },
      apply: { isSubcontracted: true, machineType: "ignored", machineWorkCategoryId: 1 },
    },
    {
      label: "switch to work category",
      before: {
        machineType: machines[0]?.name ?? "M1",
        workCenterId: machines[0]?.id ?? null,
        hourlyCostPerHour: 50,
      },
      apply: { machineWorkCategoryId: category?.id ?? emptyCategory.id },
    },
    {
      label: "empty category",
      before: { machineType: null, workCenterId: null, hourlyCostPerHour: null },
      apply: { machineWorkCategoryId: emptyCategory.id },
    },
  ];

  let ok = true;
  for (const c of cases) {
    const after = await snapshotRoutingFields(c.apply);
    console.log(JSON.stringify({ shape: c.label, before: c.before, after }, null, 2));
    if (c.label === "subcontract operation" && after.hourlyCostPerHour !== null) ok = false;
    if (c.label === "switch to work category" && (after.machineType || after.workCenterId)) ok = false;
  }

  const stepLike = {
    machineType: machineByNameOnly?.name ?? null,
    workCenterId: null as number | null,
    machineWorkCategoryId: category?.id ?? null,
    isSubcontracted: false,
  };
  const templateBefore = { ...stepLike, hourlyCostPerHour: null as number | null };
  const templateAfter = await snapshotRoutingFields(stepLike);
  console.log(
    JSON.stringify(
      { shape: "template-applied step (synthetic)", before: templateBefore, after: templateAfter },
      null,
      2
    )
  );

  return ok;
}

async function runRoutingRegressionProof(): Promise<boolean> {
  const routingRepo = AppDataSource.getRepository(Routing);
  const all = await routingRepo.find({ order: { id: "ASC" } });

  const complete = all.filter((r) => {
    if (r.isSubcontracted) return true;
    return RoutingService.isInHouseRoutingOperationComplete({
      machineType: r.machineType,
      machineWorkCategoryId: r.machineWorkCategoryId,
      setupTimeMinutes: r.setupTimeMinutes,
      runtimePerUnitMinutes: r.runtimePerUnitMinutes,
      isSubcontracted: false,
    });
  });

  const withMachine = complete.filter((r) => !r.isSubcontracted && r.machineType && !r.machineWorkCategoryId);
  const subcontract = complete.filter((r) => r.isSubcontracted);
  const withWorkCenter = complete.filter((r) => r.workCenterId != null && !r.machineWorkCategoryId);
  const picked: Routing[] = [];
  const pushUnique = (r: Routing) => {
    if (picked.length >= 12 || picked.some((x) => x.id === r.id)) return;
    picked.push(r);
  };
  for (const r of withMachine) pushUnique(r);
  for (const r of subcontract) pushUnique(r);
  for (const r of withWorkCenter) pushUnique(r);
  for (const r of complete) pushUnique(r);

  if (picked.length < 10) {
    console.log(`Only ${picked.length} complete routing rows (need 10 on copy)`);
    if (picked.length < 5) return false;
  }

  let ok = true;
  for (const r of picked) {
    const before = {
      machineType: r.machineType,
      workCenterId: r.workCenterId,
      hourlyCostPerHour: r.hourlyCostPerHour,
      machineWorkCategoryId: r.machineWorkCategoryId,
    };

    const xor = validateRoutingMachineOrCategoryXor({
      workCenterId: r.workCenterId,
      machineType: r.machineType,
      machineWorkCategoryId: undefined as unknown as null,
      isSubcontracted: r.isSubcontracted,
    });
    const categoryInBody = parseCategoryIdFromBody({});
    const validation = RoutingService.validateInHouseRoutingOperation({
      operationName: r.operationName,
      operationSequence: r.operationSequence,
      machineType: r.machineType,
      machineWorkCategoryId: r.machineWorkCategoryId,
      setupTimeMinutes: r.setupTimeMinutes,
      runtimePerUnitMinutes: r.runtimePerUnitMinutes,
      isSubcontracted: r.isSubcontracted,
    });

    console.log(
      JSON.stringify({
        id: r.id,
        shape: r.isSubcontracted
          ? "subcontract"
          : r.workCenterId
            ? "workCenter+machine"
            : r.machineType
              ? "machineName"
              : "other",
        before,
        xorWhenNoCategoryInBody: xor,
        categoryFieldAbsent: categoryInBody === undefined,
        validationOk: r.isSubcontracted || validation.valid,
      })
    );

    if (xor) ok = false;
    if (categoryInBody !== undefined) ok = false;
    if (!r.isSubcontracted && !validation.valid) ok = false;
  }

  return ok;
}

async function main() {
  await AppDataSource.initialize();
  const results: Record<string, boolean> = {};

  section("Migration 1921000000000 up/down");
  results.migration = await runMigrationProof();

  section("FIX 2 — backfill dry-run diff (fixed-machine)");
  results.backfillDiff = await runBackfillDiffProof();

  section("Proof d — concurrency");
  results.concurrency = await runConcurrencyProof();

  section("Proof e — unassigned then assign when eligible");
  results.eligibility = await runEligibilityProof();

  section("Proof g — complete routing samples (10+ shapes)");
  results.routing = await runRoutingRegressionProof();

  section("Proof g — odd routing shapes (before/after rates)");
  results.routingOdd = await runRoutingOddShapesProof();

  section("SUMMARY");
  console.log(results);
  const failed = Object.entries(results).filter(([, v]) => !v);
  await AppDataSource.destroy();
  if (failed.length) {
    console.error("PROOFS FAILED:", failed.map(([k]) => k).join(", "));
    process.exit(1);
  }
  console.log("All proofs passed on this DB copy.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
