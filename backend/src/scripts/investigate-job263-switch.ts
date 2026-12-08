/**
 * One-off: AZ-400 assignments + job 263 production parts / switched batches.
 * Run: npx ts-node --transpile-only src/scripts/investigate-job263-switch.ts
 */
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { Like, In } from "typeorm";

async function main() {
  await AppDataSource.initialize();

  const machines = await AppDataSource.getRepository(Machine).find({
    where: [{ name: Like("%AZ-400%") }, { code: Like("%AZ400%") }],
  });
  console.log("\n=== Machines matching AZ-400 ===");
  console.table(machines.map((m) => ({ id: m.id, name: m.name, code: m.code })));

  const machineIds = machines.map((m) => m.id);

  const jobs263 = await AppDataSource.getRepository(SalesOrderItemJob).find({
    where: [{ id: 263 }, { parentJobId: 263 }, { job_number: Like("%263%") }],
    take: 30,
  });
  console.log("\n=== Jobs id/parent 263 or job_number like %263% ===");
  console.table(
    jobs263.map((j) => ({
      id: j.id,
      job_number: j.job_number,
      job_type: j.job_type,
      parent_job_id: j.parentJobId,
      status: j.status,
      ordered_qty: j.ordered_qty,
    }))
  );

  const relatedJobIds = new Set<number>([263, ...jobs263.map((j) => j.id)]);
  for (const j of jobs263) {
    if (j.parentJobId) relatedJobIds.add(j.parentJobId);
  }

  if (machineIds.length) {
    const onAz = await AppDataSource.getRepository(JobScheduleAssignment).find({
      where: { machine: { id: In(machineIds) } },
      relations: ["job", "machine"],
      order: { id: "DESC" },
    });
    console.log(`\n=== All assignments on AZ-400 machine(s) (${onAz.length}) ===`);
    console.table(
      onAz.map((a) => ({
        assignment_id: a.id,
        job_id: a.job?.id,
        job_number: a.job?.job_number,
        status: a.schedulingStatus,
        qty: a.assignedQuantity,
        production_part_id: a.productionPartId,
        machine: a.machine?.name,
      }))
    );
  }

  const assignmentsFor263 = await AppDataSource.getRepository(JobScheduleAssignment).find({
    where: { job: { id: In([...relatedJobIds]) } },
    relations: ["job", "machine"],
    order: { id: "DESC" },
  });
  console.log("\n=== Assignments for job family 263 ===");
  console.table(
    assignmentsFor263.map((a) => ({
      assignment_id: a.id,
      job_id: a.job?.id,
      machine_id: a.machine?.id,
      machine: a.machine?.name,
      status: a.schedulingStatus,
      qty: a.assignedQuantity,
      production_part_id: a.productionPartId,
      notes_snip: (a.notes || "").slice(0, 80),
    }))
  );

  const parts = await AppDataSource.getRepository(JobProductionPart).find({
    where: { parentJobId: In([...relatedJobIds]) },
    order: { id: "DESC" },
  });
  console.log("\n=== job_production_parts for parent in family ===");
  console.table(
    parts.map((p) => ({
      id: p.id,
      parent_job_id: p.parentJobId,
      label: p.partLabel,
      qty: p.quantity,
      status: p.status,
      current_assignment_id: p.currentAssignmentId,
      current_op_job_id: p.currentOperationJobId,
    }))
  );

  const cancelledSwitched = await AppDataSource.query(
    `SELECT a.id, a.job_id, a.machine_id, m.name AS machine_name, a.scheduling_status, a.assigned_quantity, a.production_part_id
     FROM job_schedule_assignments a
     LEFT JOIN machines m ON m.id = a.machine_id
     WHERE a.production_part_id IS NOT NULL
       AND (a.job_id IN (?) OR a.production_part_id IN (?))
     ORDER BY a.id DESC`,
    [[...relatedJobIds], parts.map((p) => p.id).length ? parts.map((p) => p.id) : [0]]
  );
  console.log("\n=== Assignments with production_part_id (family) ===");
  console.table(cancelledSwitched);

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
