/**
 * Dry-run by default: lists waiting production parts that would be prepended to machine queue front.
 * Apply writes only with --apply (runs healSwitchedPartQueuePositions).
 *
 *   npx ts-node --transpile-only src/scripts/repair-switched-part-queue-legacy.ts
 *   npx ts-node --transpile-only src/scripts/repair-switched-part-queue-legacy.ts --apply
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { healSwitchedPartQueuePositions } from "../services/productionPartSwitchService";

async function main() {
  const apply = process.argv.includes("--apply");
  await AppDataSource.initialize();

  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const waiting = await partRepo.find({
    where: { status: "waiting" as const },
    select: ["id", "partLabel", "currentAssignmentId", "parentJobId"],
  });

  console.log(`\nWaiting production parts: ${waiting.length}`);
  const wouldChange: Array<{
    partId: number;
    partLabel: string;
    assignmentId: number;
    machineId: number;
    jobNumber: string | null;
    queuePosition: number | null;
    sequenceOrder: number | null;
  }> = [];

  for (const part of waiting) {
    const aid = part.currentAssignmentId;
    if (!aid) continue;
    const row = await aRepo.findOne({ where: { id: aid }, relations: ["machine", "job"] });
    if (!row?.machine?.id) continue;
    if (String(row.schedulingStatus).toLowerCase() === "cancelled") continue;
    wouldChange.push({
      partId: part.id,
      partLabel: part.partLabel,
      assignmentId: row.id,
      machineId: row.machine.id,
      jobNumber: row.job?.job_number ?? null,
      queuePosition: row.queuePosition,
      sequenceOrder: row.sequenceOrder,
    });
  }

  if (wouldChange.length === 0) {
    console.log("No rows would be prepended.");
  } else {
    console.log("\nWould prepend (move to front of machine backlog after pinned jobs):");
    console.table(wouldChange);
  }

  if (!apply) {
    console.log("\nDry run only. Pass --apply to run healSwitchedPartQueuePositions().");
    await AppDataSource.destroy();
    return;
  }

  const healed = await healSwitchedPartQueuePositions();
  console.log(`\nApplied: prepended ${healed} batch(es).`);
  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
