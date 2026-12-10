import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { In, EntityManager } from "typeorm";
import { isSetupAwaitingLabor } from "./schedulingAssignmentMeta";

/**
 * Task Queue Service
 * Manages task queues per machine with hybrid ordering (sequence_order first, then priority/due date)
 */
export class TaskQueueService {
  /**
   * Build machine queue with proper ordering
   * Order: sequence_order ASC (nulls last), then scheduled_start_time ASC, then priority/due_date
   */
  static async buildMachineQueue(machineId: number, date?: Date, entityManager?: EntityManager): Promise<JobScheduleAssignment[]> {
    const repo = entityManager ? entityManager.getRepository(JobScheduleAssignment) : AppDataSource.getRepository(JobScheduleAssignment);

    const queryBuilder = repo
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.job", "job")
      .leftJoinAndSelect("job.parentJob", "parentJob")
      .leftJoinAndSelect("assignment.machine", "machine")
      .leftJoinAndSelect("job.item", "item")
      .leftJoinAndSelect("item.salesOrder", "order")
      .where("assignment.machine_id = :machineId", { machineId })
      .andWhere("assignment.scheduling_status NOT IN (:...excludedStatuses)", {
        excludedStatuses: ["completed", "cancelled"],
      })
      .andWhere("LOWER(COALESCE(job.status, '')) NOT IN ('completed', 'cancelled', 'canceled')")
      .andWhere("(parentJob.id IS NULL OR LOWER(COALESCE(parentJob.status, '')) NOT IN ('completed', 'cancelled', 'canceled'))");

    // Clear queue_position for completed/cancelled assignments on this machine so stale positions aren't saved
    await repo
      .createQueryBuilder()
      .update(JobScheduleAssignment)
      .set({ queuePosition: null })
      .where("machine_id = :machineId", { machineId })
      .andWhere("scheduling_status IN (:...terminalStatuses)", {
        terminalStatuses: ["completed", "cancelled"],
      })
      .andWhere("queue_position IS NOT NULL")
      .execute();

    // Heal: job or parent job was completed — mark assignment completed and clear queue position
    await repo.query(
      `UPDATE job_schedule_assignments a
       INNER JOIN sales_order_item_jobs j ON j.id = a.job_id
       LEFT JOIN sales_order_item_jobs p ON p.id = j.parent_job_id
       SET a.scheduling_status = 'completed', a.queue_position = NULL
       WHERE a.machine_id = ?
         AND a.scheduling_status NOT IN ('completed', 'cancelled')
         AND (LOWER(COALESCE(j.status, '')) = 'completed' OR LOWER(COALESCE(p.status, '')) = 'completed')`,
      [machineId]
    );

    // Heal: job or parent job was cancelled (e.g. SO subcontract) but assignment left pending — drop from machine queue
    await repo.query(
      `UPDATE job_schedule_assignments a
       INNER JOIN sales_order_item_jobs j ON j.id = a.job_id
       LEFT JOIN sales_order_item_jobs p ON p.id = j.parent_job_id
       SET a.scheduling_status = 'cancelled', a.queue_position = NULL
       WHERE a.machine_id = ?
         AND a.scheduling_status NOT IN ('completed', 'cancelled')
         AND (LOWER(COALESCE(j.status, '')) IN ('cancelled', 'canceled') OR LOWER(COALESCE(p.status, '')) IN ('cancelled', 'canceled'))`,
      [machineId]
    );

    // Filter by date if provided
    if (date) {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      queryBuilder.andWhere(
        "(assignment.scheduled_start_time BETWEEN :startOfDay AND :endOfDay OR assignment.scheduled_start_time IS NULL)",
        { startOfDay, endOfDay }
      );
    }

    // Execution tier: running & setup_ready first (0), paused second (1), pending/scheduled third (2)
    // Within each tier: sequence_order ASC (nulls last), then scheduled_start_time ASC, then due_date ASC
    queryBuilder
      .orderBy(
        `CASE 
          WHEN LOWER(assignment.scheduling_status) IN ('running', 'setup_ready') THEN 0 
          WHEN LOWER(assignment.scheduling_status) = 'paused' THEN 1 
          ELSE 2 
        END`,
        "ASC"
      )
      .addOrderBy("CASE WHEN assignment.sequence_order IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("assignment.sequence_order", "ASC")
      .addOrderBy("CASE WHEN assignment.scheduled_start_time IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("assignment.scheduled_start_time", "ASC")
      .addOrderBy("CASE WHEN job.due_date IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("job.due_date", "ASC")
      .addOrderBy("CASE WHEN job.priority IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("job.priority", "DESC");

    const assignments = await queryBuilder.getMany();

    // Stale broken rows are healed when opening the machinist assignment (not here — queue build runs on every start/pause).

    // Calculate and update queue positions in a single batch
    const toUpdate: JobScheduleAssignment[] = [];
    for (let i = 0; i < assignments.length; i++) {
      const assignment = assignments[i];
      const newPosition = i + 1;

      if (assignment.queuePosition !== newPosition) {
        assignment.queuePosition = newPosition;
        toUpdate.push(assignment);
      }
    }

    if (toUpdate.length > 0) {
      await repo.save(toUpdate);
    }

    return assignments;
  }

  /**
   * Heal all orphaned assignments across all machines whose job or parent job is completed or cancelled.
   */
  static async healAllCompletedJobAssignments(): Promise<number> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const result1 = await repo.query(`
      UPDATE job_schedule_assignments a
      INNER JOIN sales_order_item_jobs j ON j.id = a.job_id
      LEFT JOIN sales_order_item_jobs p ON p.id = j.parent_job_id
      SET a.scheduling_status = 'completed', a.queue_position = NULL
      WHERE a.scheduling_status NOT IN ('completed', 'cancelled')
        AND (a.notes IS NULL OR a.notes NOT LIKE '%"_restoredMissingWip":true%')
        AND (LOWER(COALESCE(p.status, '')) NOT IN ('partially completed', 'partially_completed'))
        AND (LOWER(COALESCE(j.status, '')) = 'completed' OR LOWER(COALESCE(p.status, '')) = 'completed')
    `);
    const result2 = await repo.query(`
      UPDATE job_schedule_assignments a
      INNER JOIN sales_order_item_jobs j ON j.id = a.job_id
      LEFT JOIN sales_order_item_jobs p ON p.id = j.parent_job_id
      SET a.scheduling_status = 'cancelled', a.queue_position = NULL
      WHERE a.scheduling_status NOT IN ('completed', 'cancelled')
        AND (LOWER(COALESCE(j.status, '')) IN ('cancelled', 'canceled') OR LOWER(COALESCE(p.status, '')) IN ('cancelled', 'canceled'))
    `);
    return (result1?.affectedRows || 0) + (result2?.affectedRows || 0);
  }

  /**
   * Move a row to the front of the pending backlog on this machine (after any in-progress/paused work).
   * Used when a switched production batch lands on the next operation.
   */
  static async prependAssignmentToMachineQueue(
    machineId: number,
    assignmentId: number
  ): Promise<void> {
    const queue = await this.buildMachineQueue(machineId);
    const terminal = new Set(["completed", "cancelled"]);
    const reorderable = queue.filter(
      (a) => !terminal.has(String(a.schedulingStatus || "").toLowerCase())
    );
    const tier = (status: string) => {
      const s = status.toLowerCase();
      if (s === "running" || s === "setup_ready") return 0;
      if (s === "paused") return 1;
      return 2;
    };
    const sorted = [...reorderable].sort((a, b) => {
      const ta = tier(String(a.schedulingStatus || "pending"));
      const tb = tier(String(b.schedulingStatus || "pending"));
      if (ta !== tb) return ta - tb;
      if (a.queuePosition && b.queuePosition) return a.queuePosition - b.queuePosition;
      if (a.queuePosition) return -1;
      if (b.queuePosition) return 1;
      return (a.sequenceOrder || 0) - (b.sequenceOrder || 0);
    });
    const pinned = sorted.filter((a) => tier(String(a.schedulingStatus || "")) < 2);
    const backlog = sorted.filter(
      (a) => tier(String(a.schedulingStatus || "")) >= 2 && a.id !== assignmentId
    );
    const ids = [...pinned.map((a) => a.id), assignmentId, ...backlog.map((a) => a.id)];
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    for (let i = 0; i < ids.length; i++) {
      await repo.update({ id: ids[i] }, { sequenceOrder: i + 1 });
    }
    await this.buildMachineQueue(machineId);
  }

  /**
   * Active setup or production run pins the front of the queue.
   * Setup-complete awaiting labor is not pinned — those can be reordered freely.
   */
  private static isPinnedAssignment(assignment: JobScheduleAssignment): boolean {
    if (assignment.isSetupBroken) return false;
    const s = String(assignment.schedulingStatus || "").toLowerCase();
    if (s === "pending" || s === "scheduled" || s === "setup_pending") return false;
    if (s === "running") return true;
    if (s === "setup_ready") return !isSetupAwaitingLabor(assignment);
    return false;
  }

  /** Jobs that must be broken before a pending job can sit ahead of them. */
  private static needsBreakBeforePending(assignment: JobScheduleAssignment): boolean {
    if (assignment.isSetupBroken) return false;
    const status = String(assignment.schedulingStatus || "").toLowerCase();
    if (status === "paused") return true;
    // Setup finished but labor not started — still occupies the machine head until broken.
    if (status === "setup_ready" && isSetupAwaitingLabor(assignment)) return true;
    return this.isPinnedAssignment(assignment);
  }

  /**
   * @deprecated Hard-block removed — placing ahead of in-progress/paused now prompts Break Job via validateQueueBreakSetup.
   * Kept for callers that still reference it; no-ops.
   */
  static validateQueueOrder(
    _assignments: JobScheduleAssignment[],
    _assignmentIds: number[]
  ): void {
    return;
  }

  /**
   * Validates if moving assignments will put a pending job ahead of a paused or in-progress job.
   * Soft-warns with needs_break_setup so scheduling can confirm Break Job (same as machinist).
   */
  static validateQueueBreakSetup(
    assignments: JobScheduleAssignment[],
    assignmentIds: number[],
    overrideBreakSetup?: boolean
  ): { needsBreakSetup: boolean; pausedJobIds: number[] } {
    const byId = new Map(assignments.map((a) => [a.id, a]));
    const pausedJobIds: number[] = [];

    let seenPending = false;
    for (let i = 0; i < assignmentIds.length; i++) {
      const row = byId.get(assignmentIds[i]);
      if (!row) continue;

      const status = String(row.schedulingStatus || "").toLowerCase();
      if (["pending", "scheduled", "setup_pending"].includes(status)) {
        seenPending = true;
      } else if (seenPending && this.needsBreakBeforePending(row)) {
        pausedJobIds.push(row.id);
      }
    }

    if (pausedJobIds.length > 0 && !overrideBreakSetup) {
      const hasInProgress = pausedJobIds.some((id) => {
        const row = byId.get(id);
        if (!row) return false;
        if (this.isPinnedAssignment(row)) return true;
        return (
          String(row.schedulingStatus || "").toLowerCase() === "setup_ready" &&
          isSetupAwaitingLabor(row)
        );
      });
      const message = hasInProgress
        ? "This will break the in-progress / setup-complete job so another can run above it (same as Break Job on the machinist portal). Setup and runtime costs may double. Continue?"
        : "This will break the setup for the paused job, doubling its setup and runtime costs. Continue?";
      const error: any = new Error(message);
      error.isWarning = true;
      error.data = {
        warning: true,
        message: error.message,
        allow_override: true,
        needs_break_setup: true,
      };
      throw error;
    }

    return { needsBreakSetup: pausedJobIds.length > 0, pausedJobIds };
  }

  static buildOrderedIds(
    queue: JobScheduleAssignment[],
    draggedId: number,
    beforeId?: number | null
  ): number[] {
    const reorderable = queue.filter(
      (a) => !["completed", "cancelled"].includes(String(a.schedulingStatus || "").toLowerCase())
    );

    const sorted = [...reorderable].sort((a, b) => {
      if (a.queuePosition && b.queuePosition) return a.queuePosition - b.queuePosition;
      if (a.queuePosition) return -1;
      if (b.queuePosition) return 1;
      return (a.sequenceOrder || 0) - (b.sequenceOrder || 0);
    });

    const dragged = sorted.find((a) => a.id === draggedId);
    if (dragged && this.isPinnedAssignment(dragged)) {
      return sorted.map((a) => a.id);
    }

    const ids = sorted.map((a) => a.id).filter((id) => id !== draggedId);
    let insertIdx =
      beforeId == null ? ids.length : ids.indexOf(Number(beforeId));
    if (insertIdx < 0) insertIdx = ids.length;
    // Allow insert above in-progress; reorderQueue soft-prompts Break Job when needed.
    ids.splice(insertIdx, 0, draggedId);
    return ids;
  }

  /**
   * Reorder queue for a machine by updating sequence_order
   */
  static async reorderQueue(machineId: number, assignmentIds: number[], overrideBreakSetup?: boolean, onBreakSetup?: (brokenJob: JobScheduleAssignment) => Promise<void>, producedQty: number = 0, scrappedQty: number = 0): Promise<void> {
    const current = await this.buildMachineQueue(machineId);
    const breakSetupRes = this.validateQueueBreakSetup(current, assignmentIds, overrideBreakSetup);

    // Break before the queue transaction. Doing it inside that transaction deadlocks:
    // the sequence update locks the row, then break tries to write it on another connection.
    if (breakSetupRes.needsBreakSetup && overrideBreakSetup) {
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const { TaskCompletionService } = await import("./taskCompletionService");
      const toBreak: JobScheduleAssignment[] = [];

      for (const breakId of breakSetupRes.pausedJobIds) {
        const activeJob = await assignmentRepo.findOne({ where: { id: breakId }, relations: ["job", "machine"] });
        if (!activeJob || activeJob.isSetupBroken) continue;

        const rawQty = Number(activeJob.assignedQuantity ?? activeJob.job?.ordered_qty ?? 1);
        const assignedQty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
        if (producedQty >= assignedQty) {
          throw new Error(
            "Produced quantity cannot be equal or greater than the quantity for this operation. Please mark as completed instead."
          );
        }
        toBreak.push(activeJob);
      }

      for (const activeJob of toBreak) {
        await TaskCompletionService.breakOperationForQueue(activeJob.id, producedQty, scrappedQty);
        if (onBreakSetup) {
          const broken = await assignmentRepo.findOne({ where: { id: activeJob.id }, relations: ["job", "machine"] });
          if (broken) await onBreakSetup(broken);
        }
      }
    }

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);

      for (let i = 0; i < assignmentIds.length; i++) {
        await assignmentRepo.update(
          { id: assignmentIds[i] },
          { sequenceOrder: i + 1 }
        );
      }

      // Any remaining active assignments on this machine not passed in assignmentIds should have their sequenceOrder pushed back
      if (assignmentIds.length > 0) {
        const otherAssignments = await assignmentRepo.createQueryBuilder("a")
          .innerJoin("a.job", "j")
          .leftJoin("j.parentJob", "p")
          .where("a.machine_id = :machineId", { machineId })
          .andWhere("a.scheduling_status NOT IN ('completed', 'cancelled')")
          .andWhere("LOWER(COALESCE(j.status, '')) NOT IN ('completed', 'cancelled', 'canceled')")
          .andWhere("(p.id IS NULL OR LOWER(COALESCE(p.status, '')) NOT IN ('completed', 'cancelled', 'canceled'))")
          .andWhere("a.id NOT IN (:...assignmentIds)", { assignmentIds })
          .orderBy("CASE WHEN a.sequence_order IS NULL THEN 1 ELSE 0 END", "ASC")
          .addOrderBy("a.sequence_order", "ASC")
          .addOrderBy("a.id", "ASC")
          .getMany();

        let nextSeq = assignmentIds.length + 1;
        for (const other of otherAssignments) {
          await assignmentRepo.update({ id: other.id }, { sequenceOrder: nextSeq++ });
        }
      }

      await this.buildMachineQueue(machineId, undefined, transactionalEntityManager);
    });
  }

  /**
   * Get the next task in queue (first pending/scheduled task, not running/completed)
   */
  static async getNextTaskInQueue(machineId: number): Promise<JobScheduleAssignment | null> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);

    // First, get all pending/scheduled tasks for debugging
    const allPending = await repo.find({
      where: {
        machine: { id: machineId },
        schedulingStatus: In(["pending", "scheduled", "setup_pending"]),
      },
      relations: ["job", "machine"],
    });
    
    console.log(`[TaskQueue] Machine ${machineId}: Found ${allPending.length} pending/scheduled tasks`);
    allPending.forEach(task => {
      console.log(`[TaskQueue]   - Task ${task.id}: status=${task.schedulingStatus}, setup=${task.setupTimeMinutes}min, runtime=${task.estimatedRuntimeMinutes}min, seq=${task.sequenceOrder || 'null'}, scheduled_start=${task.scheduledStartTime || 'null'}`);
    });

    const nextTask = await repo
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.job", "job")
      .leftJoinAndSelect("job.parentJob", "parentJob")
      .leftJoinAndSelect("assignment.machine", "machine")
      .leftJoinAndSelect("job.item", "item")
      .where("assignment.machine_id = :machineId", { machineId })
      .andWhere("assignment.scheduling_status IN (:...statuses)", {
        statuses: ["pending", "scheduled", "setup_pending"],
      })
      .andWhere("LOWER(COALESCE(job.status, '')) NOT IN ('completed', 'cancelled', 'canceled')")
      .andWhere("(parentJob.id IS NULL OR LOWER(COALESCE(parentJob.status, '')) NOT IN ('completed', 'cancelled', 'canceled'))")
      .orderBy("CASE WHEN assignment.sequence_order IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("assignment.sequence_order", "ASC")
      .addOrderBy("CASE WHEN assignment.scheduled_start_time IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("assignment.scheduled_start_time", "ASC")
      .addOrderBy("CASE WHEN job.due_date IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("job.due_date", "ASC")
      .addOrderBy("CASE WHEN job.priority IS NULL THEN 1 ELSE 0 END", "ASC")
      .addOrderBy("job.priority", "DESC")
      .getOne();

    if (nextTask) {
      console.log(`[TaskQueue] Machine ${machineId}: Next task in queue is ${nextTask.id} (status: ${nextTask.schedulingStatus})`);
    } else {
      console.log(`[TaskQueue] Machine ${machineId}: No next task found in queue`);
    }

    return nextTask;
  }

  /**
   * Get current queue position for an assignment
   */
  static async getQueuePosition(assignmentId: number): Promise<number | null> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);

    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["machine"],
    });

    if (!assignment || !assignment.machine) {
      return null;
    }

    // Rebuild queue to ensure positions are accurate
    const queue = await this.buildMachineQueue(assignment.machine.id);
    const assignmentInQueue = queue.find((a) => a.id === assignmentId);

    return assignmentInQueue?.queuePosition || null;
  }

  /**
   * Get all assignments for a machine (for queue display)
   */
  static async getMachineAssignments(machineId: number): Promise<JobScheduleAssignment[]> {
    return this.buildMachineQueue(machineId);
  }
}
