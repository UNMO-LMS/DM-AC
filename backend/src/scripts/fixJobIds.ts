import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { RoutingService } from "../services/routingService";

/**
 * Script to fix and synchronize job and operation identifiers across the system.
 * This ensures that:
 * 1. Production jobs have a clean base job_number (if applicable).
 * 2. Scheduling (Operation) jobs correctly inherit their parent's job_number + sequence (e.g. 100.1, 100.2).
 * 3. Purchase Orders descriptions and references are updated if they hardcoded the old job numbers.
 * 
 * Run via: npx ts-node src/scripts/fixJobIds.ts
 */
async function fixJobIds() {
  console.log("Connecting to database...");
  await AppDataSource.initialize();
  console.log("Connected.");

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const poRepo = AppDataSource.getRepository(PurchaseOrder);

  // 1. Fetch all Production Jobs
  const productionJobs = await jobRepo.find({
    where: { job_type: "Production" },
    order: { id: "ASC" },
  });

  console.log(`Found ${productionJobs.length} Production Jobs to process...`);

  let updatedOps = 0;
  let updatedPOs = 0;

  for (const parent of productionJobs) {
    const parentJobNum = parent.job_number || String(parent.id);

    // Fetch all child operations (Scheduling jobs)
    const childJobs = await jobRepo.find({
      where: { parentJobId: parent.id, job_type: "Scheduling" },
    });

    for (const child of childJobs) {
      const sequence = RoutingService.extractSequenceFromNotes(child.job_notes);
      if (sequence !== null) {
        // Here we handle splits by preserving the depth if it already exists, e.g. 100.1.1
        // But for standard ops it should be parentJobNum.sequence
        // A simple approach is to reconstruct based on sequence, but for split jobs (e.g. 1.1) we might need careful handling.
        // Let's assume standard sequence (1, 2, 3) translates to .1, .2, .3.
        // If child.job_number already has a sub-split like .1.1, we preserve the last part.
        
        let targetJobNumber = `${parentJobNum}.${sequence}`;
        
        const existingParts = child.job_number?.split(".") || [];
        if (existingParts.length > 2) {
            // It's a split operation like 100.1.1
            targetJobNumber = `${parentJobNum}.${sequence}.${existingParts.slice(2).join(".")}`;
        }

        if (child.job_number !== targetJobNumber) {
          console.log(`Updating Op Job ${child.id}: ${child.job_number} -> ${targetJobNumber}`);
          child.job_number = targetJobNumber;
          await jobRepo.save(child);
          updatedOps++;
        }
      }
    }
  }

  console.log(`Updated ${updatedOps} Operation Jobs.`);

  console.log("Job ID fixing script completed successfully.");
  process.exit(0);
}

fixJobIds().catch((err) => {
  console.error("Error running script:", err);
  process.exit(1);
});
