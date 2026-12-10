import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

export class TaskSplitService {
  /**
   * Splits an operation based on produced qty.
   * Modifies the original operation to mark it as completed with the produced quantity.
   * Creates a new pending operation for the remainder quantity with a fresh setup and scaled runtime.
   */
  static async splitOperation(
    assignment: JobScheduleAssignment,
    producedQty: number,
    scrappedQty: number
  ): Promise<JobScheduleAssignment | null> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    if (!assignment.job) {
      throw new Error("Cannot split assignment without a job");
    }

    const job = assignment.job;
    const totalQty = job.ordered_qty;

    if (producedQty <= 0) {
      // If no good parts produced, we don't split. We just double the setup and put it back to pending.
      return null;
    }

    if (producedQty >= totalQty) {
      throw new Error("Produced quantity equals or exceeds total. Should complete, not split.");
    }

    const remainderQty = totalQty - producedQty;

    // 1. Update the original job and assignment
    job.ordered_qty = producedQty;
    job.produced_qty = producedQty;
    job.status = "Completed";
    
    assignment.schedulingStatus = "completed";
    assignment.isSetupBroken = false; 

    // Calculate proportional runtime for the remainder
    const runtimePerUnit = (job.estimated_runtime_minutes || 0) / totalQty;
    const remainderRuntime = runtimePerUnit * remainderQty;
    const originalRuntime = runtimePerUnit * producedQty;
    
    job.estimated_runtime_minutes = originalRuntime;
    assignment.estimatedRuntimeMinutes = originalRuntime;

    // Generate new split job number
    let newJobNumber = null;
    if (job.job_number) {
      const parts = job.job_number.split(".");
      if (parts.length === 2) {
        // e.g. 100.1 -> 100.1.1
        newJobNumber = `${job.job_number}.1`;
      } else if (parts.length > 2) {
        // e.g. 100.1.1 -> 100.1.2
        const last = parseInt(parts[parts.length - 1], 10);
        newJobNumber = `${parts.slice(0, parts.length - 1).join(".")}.${last + 1}`;
      } else {
        newJobNumber = `${job.job_number}.1`;
      }
    }

    // 2. Create the new cloned job for the remainder
    const newJob = jobRepo.create({
      ...job,
      id: undefined, // New ID
      job_number: newJobNumber,
      ordered_qty: remainderQty,
      produced_qty: 0,
      status: "Active",
      estimated_runtime_minutes: remainderRuntime,
      // Fresh setup
      estimated_setup_time_minutes: job.estimated_setup_time_minutes,
      created_at: undefined,
      updated_at: undefined,
    });

    // 3. Create the new cloned assignment for the remainder
    const newAssignment = assignmentRepo.create({
      ...assignment,
      id: undefined,
      job: newJob,
      schedulingStatus: "pending",
      sequenceOrder: assignment.sequenceOrder, 
      estimatedRuntimeMinutes: remainderRuntime,
      setupTimeMinutes: assignment.setupTimeMinutes, // Full setup time again
      actualSetupStartTime: null,
      actualOperationStartTime: null,
      actualEndTime: null,
      actualRuntimeMinutes: null,
      isSetupBroken: false,
      firstOffStatus: assignment.firstOffRequired ? "pending" : "not_required",
      firstOffApprovedByUserId: null,
      firstOffApprovedByName: null,
      firstOffApprovedAt: null,
      firstOffRejectedByUserId: null,
      firstOffRejectedByName: null,
      firstOffRejectedAt: null,
    });

    await AppDataSource.transaction(async (manager) => {
      await manager.save(job);
      await manager.save(assignment);
      await manager.save(newJob);
      await manager.save(newAssignment);
    });

    return newAssignment;
  }
}
