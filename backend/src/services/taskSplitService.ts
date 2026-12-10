import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  isFoRunPieceRuleEnabled,
  isProcessWorkcenter,
  isRunRulePlanned,
  markNotesRunRulePlanned,
  plannedEstimatedRuntimeMinutes,
  runPerPieceFromStoredTotal,
} from "./operationTimePlan";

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
    const isSub = Boolean(job.is_fully_subcontracted);
    const isProc = isProcessWorkcenter(assignment.machine);
    const marked = isRunRulePlanned(assignment) || Boolean((job as any).runRulePlanned);
    const runtimePerUnit = runPerPieceFromStoredTotal(
      Number(job.estimated_runtime_minutes || assignment.estimatedRuntimeMinutes || 0),
      Number(totalQty),
      { isSubcontracted: isSub, runRulePlanned: marked }
    );

    const originalRuntime = plannedEstimatedRuntimeMinutes({
      qty: producedQty,
      runPerPieceMinutes: runtimePerUnit,
      isSubcontracted: isSub,
      isProcess: isProc,
    });
    const remainderRuntime = plannedEstimatedRuntimeMinutes({
      qty: remainderQty,
      runPerPieceMinutes: runtimePerUnit,
      isSubcontracted: isSub,
      isProcess: isProc,
    });
    const markRule = isFoRunPieceRuleEnabled() && !isSub && !isProc;

    // 1. Update the original job and assignment
    job.ordered_qty = producedQty;
    job.produced_qty = producedQty;
    job.status = "Completed";
    job.estimated_runtime_minutes = originalRuntime;
    if (markRule) (job as any).runRulePlanned = true;

    assignment.schedulingStatus = "completed";
    assignment.isSetupBroken = false;
    assignment.estimatedRuntimeMinutes = originalRuntime;
    if (markRule) {
      assignment.runRulePlanned = true;
      assignment.notes = markNotesRunRulePlanned(assignment.notes);
    }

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
      id: undefined as unknown as number,
      job_number: newJobNumber,
      ordered_qty: remainderQty,
      produced_qty: 0,
      status: "Active",
      estimated_runtime_minutes: remainderRuntime,
      estimated_setup_time_minutes: job.estimated_setup_time_minutes,
      runRulePlanned: markRule ? true : null,
    });

    // 3. Create the new cloned assignment for the remainder
    const newAssignment: JobScheduleAssignment = assignmentRepo.create({
      ...assignment,
      id: undefined as unknown as number,
      job: newJob,
      schedulingStatus: "pending",
      sequenceOrder: assignment.sequenceOrder,
      estimatedRuntimeMinutes: remainderRuntime,
      setupTimeMinutes: assignment.setupTimeMinutes,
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
      setupAttemptCount: 1,
      foAttemptCount: 0,
      runRulePlanned: markRule ? true : null,
      notes: markRule ? markNotesRunRulePlanned(null) : null,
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
