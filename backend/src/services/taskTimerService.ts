import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import {
  getActiveToolBreakageBlock,
  parseAssignmentNotes,
  getAssignedOperationQuantity,
  getBaselineProducedQty,
  sumClosedSessionSeconds,
} from "./schedulingAssignmentMeta";
import { foRuleLaborRuntimePlan } from "./operationTimePlan";
import { plannedSetupMinutesTotal } from "./foRunPieceCreditService";

type PauseMeta = {
  totalPausedMs: number;
  pausedAt: Date | null;
  setupCompletedAt: string | null;
  frozenSetupElapsed: number | null;
  frozenRuntimeElapsed: number | null;
  pausedMsAtRuntimeStart: number;
};

/**
 * Task Timer Service
 * Tracks running tasks and calculates completion times
 */
export class TaskTimerService {
  static parseTimerMeta(assignment: JobScheduleAssignment): PauseMeta {
    let totalPausedMs = 0;
    let pausedAt: Date | null = null;
    let setupCompletedAt: string | null = null;
    let frozenSetupElapsed: number | null = null;
    let frozenRuntimeElapsed: number | null = null;
    let pausedMsAtRuntimeStart = 0;
    try {
      const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
      const p = meta?._pause;
      if (p) {
        totalPausedMs = p.totalPausedMs || 0;
        if (p.pausedAt) pausedAt = new Date(p.pausedAt);
      }
      setupCompletedAt = meta?._setupCompletedAt ?? null;
      if (meta?._setupTimeAwaitingManagerApproval) {
        if (typeof meta._setupAppealFrozenClockSeconds === "number") {
          frozenSetupElapsed = Math.max(0, Math.floor(meta._setupAppealFrozenClockSeconds));
        } else {
          const appeals = (meta as { _timeAppeals?: Array<{ phase?: string; status?: string; clockSeconds?: number }> })
            ._timeAppeals;
          const pending = Array.isArray(appeals)
            ? appeals.find((a) => a.phase === "Setup" && a.status === "pending")
            : null;
          if (pending && typeof pending.clockSeconds === "number") {
            frozenSetupElapsed = Math.max(0, Math.floor(pending.clockSeconds));
          }
        }
      } else if (typeof meta?._setupElapsedSeconds === "number") {
        const status = String(assignment.schedulingStatus || "").toLowerCase();
        const setupStillLive =
          status === "setup_ready" &&
          !setupCompletedAt &&
          !assignment.actualOperationStartTime;
        // Live setup must keep counting. A leftover booked-seconds marker would
        // freeze the server clock and the UI would snap back on every poll.
        if (!setupStillLive) {
          frozenSetupElapsed = Math.max(0, Math.floor(meta._setupElapsedSeconds));
        }
      }
      if (meta?._laborTimeAwaitingManagerApproval) {
        if (typeof meta._laborAppealFrozenClockSeconds === "number") {
          frozenRuntimeElapsed = Math.max(0, Math.floor(meta._laborAppealFrozenClockSeconds));
        } else {
          const appeals = (meta as { _timeAppeals?: Array<{ phase?: string; status?: string; clockSeconds?: number }> })
            ._timeAppeals;
          const pending = Array.isArray(appeals)
            ? appeals.find((a) => a.phase === "Labor" && a.status === "pending")
            : null;
          if (pending && typeof pending.clockSeconds === "number") {
            frozenRuntimeElapsed = Math.max(0, Math.floor(pending.clockSeconds));
          }
        }
      }
      if (typeof meta?._pausedMsAtRuntimeStart === "number") {
        pausedMsAtRuntimeStart = Math.max(0, meta._pausedMsAtRuntimeStart);
      }
    } catch {
      /* ignore */
    }
    return {
      totalPausedMs,
      pausedAt,
      setupCompletedAt,
      frozenSetupElapsed,
      frozenRuntimeElapsed,
      pausedMsAtRuntimeStart,
    };
  }

  /** Effective paused ms including an open pause interval. */
  static effectivePausedMs(meta: PauseMeta, now: Date = new Date()): number {
    let ms = meta.totalPausedMs || 0;
    if (meta.pausedAt) {
      ms += Math.max(0, now.getTime() - meta.pausedAt.getTime());
    }
    return ms;
  }

  /**
   * True when planned setup minutes have elapsed (or plan is 0 — setup should not keep running).
   * Returns false if setup was already frozen/completed.
   */
  static hasPlannedSetupElapsed(assignment: JobScheduleAssignment, now: Date = new Date()): boolean {
    if (assignment.schedulingStatus !== "setup_ready") return false;
    const meta = this.parseTimerMeta(assignment);
    if (meta.setupCompletedAt || meta.frozenSetupElapsed != null) return false;

    const plannedMin = Number(assignment.setupTimeMinutes || 0);
    if (plannedMin <= 0) return true;

    // Only actual setup/start — never fall back to scheduled start (that made pending jobs look "running")
    const setupStart = assignment.actualSetupStartTime || assignment.actualStartTime;
    if (!setupStart) return false;

    const pausedMs = this.effectivePausedMs(meta, now);
    const elapsedMs = now.getTime() - new Date(setupStart).getTime() - pausedMs;
    return elapsedMs >= plannedMin * 60_000;
  }

  /** True when the machinist has actually started setup (not merely scheduled). */
  static hasActualSetupStarted(assignment: JobScheduleAssignment): boolean {
    return !!(assignment.actualSetupStartTime || assignment.actualStartTime);
  }

  /** Live setup phase: counting setup after Play, before labor starts. */
  static isLiveSetupPhase(assignment: JobScheduleAssignment): boolean {
    if (assignment.actualOperationStartTime) return false;
    const parsed = this.parseTimerMeta(assignment);
    if (parsed.setupCompletedAt || parsed.frozenSetupElapsed != null) return false;
    try {
      const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
      if (meta._setupTimeAwaitingManagerApproval) return false;
    } catch {
      /* ignore */
    }
    if ((assignment as any).actualSetupEndTime) return false;
    if (assignment.schedulingStatus === "setup_ready") return true;
    if (assignment.schedulingStatus === "paused" && !assignment.actualOperationStartTime) return true;
    return false;
  }

  /**
   * True when planned runtime minutes have elapsed (or plan is 0 — do not keep running).
   * Only applies while status is running (not paused).
   */
  static hasPlannedRuntimeElapsed(assignment: JobScheduleAssignment, now: Date = new Date()): boolean {
    if (assignment.schedulingStatus !== "running") return false;

    const meta = this.parseTimerMeta(assignment);
    // Time appeal pending: clock is frozen; do not treat as auto-complete ready.
    if (meta.frozenRuntimeElapsed != null) return false;

    const foPlan = foRuleLaborRuntimePlan({
      estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
      assignedQuantity: assignment.assignedQuantity,
      firstOffRequired: assignment.firstOffRequired,
      firstOffStatus: assignment.firstOffStatus,
      notes: assignment.notes,
      job: assignment.job as any,
      baselineProduced: getBaselineProducedQty(assignment),
    });
    const runtimeMin =
      foPlan != null
        ? foPlan.remainingRunMinutes
        : Number(assignment.estimatedRuntimeMinutes || 0);
    if (runtimeMin <= 0) return true;

    const opStart = assignment.actualOperationStartTime;
    if (!opStart) return false;

    const totalPausedMs = this.effectivePausedMs(meta, now);
    const pauseAfterOp = Math.max(0, totalPausedMs - (meta.pausedMsAtRuntimeStart || 0));
    const elapsedMs = now.getTime() - new Date(opStart).getTime() - pauseAfterOp;
    return elapsedMs >= runtimeMin * 60_000;
  }

  /**
   * Calculate task completion time based on start time, setup time, and runtime
   */
  static calculateTaskCompletionTime(assignment: JobScheduleAssignment): Date | null {
    if (!assignment) {
      return null;
    }

    if (
      assignment.schedulingStatus !== "running" &&
      assignment.schedulingStatus !== "setup_ready"
    ) {
      return null;
    }

    const meta = this.parseTimerMeta(assignment);
    const setupTimeMinutes = plannedSetupMinutesTotal(assignment);
    const runtimeMinutes = Number(assignment.estimatedRuntimeMinutes || 0);

    // Runtime phase: ETA = operation start + planned/remaining runtime (+ pause after labor start)
    if (assignment.schedulingStatus === "running" && assignment.actualOperationStartTime) {
      const opStart = new Date(assignment.actualOperationStartTime);
      const pauseAfterOp = Math.max(
        0,
        (meta.totalPausedMs || 0) - (meta.pausedMsAtRuntimeStart || 0)
      );
      const foPlan = foRuleLaborRuntimePlan({
        estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
        assignedQuantity: assignment.assignedQuantity,
        firstOffRequired: assignment.firstOffRequired,
        firstOffStatus: assignment.firstOffStatus,
        notes: assignment.notes,
        job: assignment.job as any,
        baselineProduced: getBaselineProducedQty(assignment),
      });
      const planMinutes =
        foPlan != null
          ? foPlan.remainingRunMinutes
          : runtimeMinutes;
      return new Date(opStart.getTime() + planMinutes * 60_000 + pauseAfterOp);
    }

    // Setup phase: ETA = setup start + planned setup (runtime waits for manual start)
    const effectiveStartTime =
      assignment.actualSetupStartTime ||
      assignment.actualStartTime ||
      assignment.scheduledStartTime;

    if (!effectiveStartTime) {
      return null;
    }

    const startTime = new Date(effectiveStartTime);
    return new Date(startTime.getTime() + setupTimeMinutes * 60_000 + (meta.totalPausedMs || 0));
  }

  /**
   * Update task timers for all running tasks
   * Returns tasks that should be completed (current time >= planned runtime end)
   */
  static async updateTaskTimers(
    machineId?: number
  ): Promise<JobScheduleAssignment[]> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();

    const queryBuilder = repo
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.job", "job")
      .leftJoinAndSelect("assignment.machine", "machine")
      .where("assignment.scheduling_status IN (:...statuses)", {
        statuses: ["running", "setup_ready"],
      });

    if (machineId) {
      queryBuilder.andWhere("assignment.machine_id = :machineId", { machineId });
    }

    const runningTasks = await queryBuilder.getMany();
    for (const assignment of runningTasks) {
      const completionTime = this.calculateTaskCompletionTime(assignment);

      if (completionTime) {
        if (
          !assignment.estimatedCompletionTime ||
          assignment.estimatedCompletionTime.getTime() !== completionTime.getTime()
        ) {
          assignment.estimatedCompletionTime = completionTime;
          await repo.save(assignment);
        }
      }
    }

    return [];
  }

  /**
   * Get tasks that will complete today (or on specified date)
   */
  static async getTasksCompletingToday(
    machineId?: number,
    date?: Date
  ): Promise<JobScheduleAssignment[]> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const targetDate = date || new Date();

    // Set to start and end of day
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const queryBuilder = repo
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.job", "job")
      .leftJoinAndSelect("assignment.machine", "machine")
      .leftJoinAndSelect("job.item", "item")
      .where("assignment.scheduling_status NOT IN (:...excludedStatuses)", {
        excludedStatuses: ["cancelled"],
      })
      .andWhere(
        "(assignment.estimated_completion_time BETWEEN :startOfDay AND :endOfDay OR " +
        "(assignment.estimated_completion_time IS NULL AND " +
        "assignment.scheduled_start_time IS NOT NULL AND " +
        "DATE(assignment.scheduled_start_time + INTERVAL (COALESCE(assignment.setup_time_minutes, 0) + COALESCE(assignment.estimated_runtime_minutes, 0)) MINUTE) = DATE(:targetDate)))",
        { startOfDay, endOfDay, targetDate }
      );

    if (machineId) {
      queryBuilder.andWhere("assignment.machine_id = :machineId", { machineId });
    }

    const assignments = await queryBuilder.getMany();

    // Filter and calculate completion times for tasks without estimated_completion_time
    const tasksCompletingToday: JobScheduleAssignment[] = [];

    for (const assignment of assignments) {
      let completionTime = assignment.estimatedCompletionTime;

      // If no estimated completion time, calculate it
      if (!completionTime) {
        completionTime = this.calculateTaskCompletionTime(assignment);
        if (completionTime) {
          assignment.estimatedCompletionTime = completionTime;
          await repo.save(assignment);
        }
      }

      // Check if completion time falls within the target date
      if (completionTime) {
        const completionDate = new Date(completionTime);
        if (
          completionDate >= startOfDay &&
          completionDate <= endOfDay
        ) {
          tasksCompletingToday.push(assignment);
        }
      } else {
        // Fallback: use scheduled start time + setup + runtime
        const scheduledStart = assignment.scheduledStartTime;
        if (scheduledStart) {
          const setupTimeMinutes = assignment.setupTimeMinutes || 0;
          const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;
          const calculatedCompletion = new Date(
            scheduledStart.getTime() + (setupTimeMinutes + runtimeMinutes) * 60000
          );

          if (
            calculatedCompletion >= startOfDay &&
            calculatedCompletion <= endOfDay
          ) {
            tasksCompletingToday.push(assignment);
          }
        }
      }
    }

    // Sort by completion time
    tasksCompletingToday.sort((a, b) => {
      const timeA = a.estimatedCompletionTime?.getTime() || 0;
      const timeB = b.estimatedCompletionTime?.getTime() || 0;
      return timeA - timeB;
    });

    return tasksCompletingToday;
  }

  /**
   * Get timer information for a specific task
   */
  static async getTaskTimerInfo(
    assignmentId: number
  ): Promise<{
    estimatedCompletionTime: Date | null;
    timeRemaining: number | null;
    progress: number;
    setupProgress: number;
    operationProgress: number;
    elapsedSeconds: number;
    isPaused: boolean;
    phase?: "setup" | "runtime";
    setup_elapsed_seconds?: number;
    setup_total_seconds?: number;
    runtime_elapsed_seconds?: number;
    runtime_total_seconds?: number;
    prior_setup_elapsed_seconds?: number;
    prior_runtime_elapsed_seconds?: number;
  }> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      return {
        estimatedCompletionTime: null,
        timeRemaining: null,
        progress: 0,
        setupProgress: 0,
        operationProgress: 0,
        elapsedSeconds: 0,
        isPaused: false,
      };
    }

    const notesMeta = parseAssignmentNotes(assignment.notes);
    // PRIOR is only previous broken/switched segments (_historic*). Do not use completed
    // session totals alone — confirming setup closes the current session, which would
    // wrongly show as PRIOR on a fresh first attempt.
    let priorSetupSeconds = Math.max(0, Number(notesMeta._historicSetupSeconds ?? 0) || 0);
    let priorRuntimeSeconds = Math.max(0, Number(notesMeta._historicLaborSeconds ?? 0) || 0);

    // Older partial switches left sessions as "paused" and wiped runtime without historic.
    if (
      notesMeta._segmentSwitchedAt &&
      priorSetupSeconds === 0 &&
      priorRuntimeSeconds === 0
    ) {
      priorSetupSeconds = sumClosedSessionSeconds(assignment.notes, "setup");
      priorRuntimeSeconds = sumClosedSessionSeconds(assignment.notes, "labor");
    }

    if (assignment.isSetupBroken && assignment.schedulingStatus === "pending") {
      const setupTotalSeconds = (assignment.setupTimeMinutes || 0) * 60;
      const runtimeTotalSeconds = (assignment.estimatedRuntimeMinutes || 0) * 60;
      return {
        estimatedCompletionTime: null,
        timeRemaining: null,
        progress: 0,
        setupProgress: 0,
        operationProgress: 0,
        elapsedSeconds: priorSetupSeconds + priorRuntimeSeconds,
        isPaused: false,
        phase: "setup",
        setup_elapsed_seconds: 0,
        setup_total_seconds: setupTotalSeconds,
        runtime_elapsed_seconds: 0,
        runtime_total_seconds: runtimeTotalSeconds,
        prior_setup_elapsed_seconds: priorSetupSeconds,
        prior_runtime_elapsed_seconds: priorRuntimeSeconds,
      };
    }

    const toolBlock = getActiveToolBreakageBlock(assignment.notes);
    const isToolBlocked = Boolean(toolBlock?.isBlocked);
    const isPaused = assignment.schedulingStatus === "paused" || isToolBlocked;
    const completionTime = isPaused ? null : this.calculateTaskCompletionTime(assignment);
    const now = new Date();
    const parsed = this.parseTimerMeta(assignment);
    let totalPausedMs = parsed.totalPausedMs;
    let pausedAt = parsed.pausedAt;
    if (isPaused && !pausedAt && isToolBlocked && toolBlock?.reportedAt) {
      pausedAt = new Date(toolBlock.reportedAt);
    }
    const setupCompletedAt = parsed.setupCompletedAt;
    const frozenSetupElapsed = parsed.frozenSetupElapsed;
    const frozenRuntimeElapsed = parsed.frozenRuntimeElapsed;
    const pausedMsAtRuntimeStart = parsed.pausedMsAtRuntimeStart;

    let timeRemaining: number | null = null;
    let progress = 0;
    let setupProgress = 0;
    let operationProgress = 0;
    let elapsedSeconds = 0;

    // ETA / schedule planning may use scheduled start; the live setup clock must not.
    const clockStartTime =
      assignment.actualSetupStartTime || assignment.actualStartTime || null;
    const effectiveStartTime =
      clockStartTime || assignment.scheduledStartTime;

    if (effectiveStartTime) {
      const startTime = new Date(effectiveStartTime);
      const effectiveNow = isPaused && pausedAt ? pausedAt : now;
      let elapsedMs = effectiveNow.getTime() - startTime.getTime() - totalPausedMs;
      elapsedMs = Math.max(0, elapsedMs);
      elapsedSeconds = Math.floor(elapsedMs / 1000);

      if (completionTime) {
        timeRemaining = Math.max(0, completionTime.getTime() - now.getTime());
        const totalTime = completionTime.getTime() - startTime.getTime();
        if (totalTime > 0) {
          progress = Math.min(100, Math.max(0, (elapsedMs / 1000 / (totalTime / 1000)) * 100));
        }
      }

      const setupTimeMinutes = plannedSetupMinutesTotal(assignment);
      if (setupTimeMinutes > 0 && clockStartTime) {
        const setupClockStart = new Date(clockStartTime);
        if (frozenSetupElapsed != null || setupCompletedAt || assignment.actualOperationStartTime) {
          const setupSecs =
            frozenSetupElapsed != null
              ? frozenSetupElapsed
              : assignment.actualOperationStartTime
                ? Math.max(
                    0,
                    Math.floor(
                      (new Date(assignment.actualOperationStartTime).getTime() -
                        setupClockStart.getTime() -
                        pausedMsAtRuntimeStart) /
                        1000
                    )
                  )
                : Math.max(
                    0,
                    Math.floor(
                      (new Date(setupCompletedAt as string).getTime() -
                        setupClockStart.getTime() -
                        totalPausedMs) /
                        1000
                    )
                  );
          setupProgress = (setupSecs / (setupTimeMinutes * 60)) * 100;
        } else if (this.isLiveSetupPhase(assignment)) {
          const setupTotal = setupTimeMinutes * 60000;
          const liveElapsedMs = Math.max(
            0,
            effectiveNow.getTime() - setupClockStart.getTime() - totalPausedMs
          );
          setupProgress = setupTotal > 0 ? (liveElapsedMs / setupTotal) * 100 : 0;
        }
      }

      // When running OR paused after labor start: compute operation progress from actualOperationStartTime
      const isRuntimePhase =
        !!assignment.actualOperationStartTime &&
        (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "paused");
      if (isRuntimePhase) {
        let operationElapsedMs: number;
        if (frozenRuntimeElapsed != null) {
          operationElapsedMs = frozenRuntimeElapsed * 1000;
        } else {
          const effectiveNowRt = isPaused && pausedAt ? pausedAt : now;
          const operationStartTime = new Date(assignment.actualOperationStartTime!);
          const pauseAfterOp = Math.max(0, totalPausedMs - pausedMsAtRuntimeStart);
          operationElapsedMs = Math.max(
            0,
            effectiveNowRt.getTime() - operationStartTime.getTime() - pauseAfterOp
          );
        }

        const foPlan = foRuleLaborRuntimePlan({
          estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
          assignedQuantity: assignment.assignedQuantity,
          firstOffRequired: assignment.firstOffRequired,
          firstOffStatus: assignment.firstOffStatus,
          notes: assignment.notes,
          job: assignment.job as any,
          baselineProduced: getBaselineProducedQty(assignment),
        });

        if (foPlan) {
          // Flag ON + FO required: denominator = remaining run minutes after FO credit (not qty×scale).
          // Example: 10 pcs, 2 min/pc, FO approved → planned 18, remaining pieces 9, never 16.2.
          if (foPlan.runPieces <= 0 || foPlan.remainingRunPieces <= 0) {
            operationProgress = 100;
          } else if (foPlan.remainingRunMinutes > 0) {
            const operationTotal = foPlan.remainingRunMinutes * 60000;
            operationProgress = Math.min(100, (operationElapsedMs / operationTotal) * 100);
          } else {
            operationProgress = 100;
          }
        } else {
          const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;
          if (runtimeMinutes > 0) {
            const assignedQty = getAssignedOperationQuantity(assignment);
            const baselineProduced = getBaselineProducedQty(assignment);
            const remainingQty = Math.max(0, assignedQty - baselineProduced);
            const operationTotal =
              remainingQty > 0
                ? runtimeMinutes * 60000 * (remainingQty / assignedQty)
                : runtimeMinutes * 60000;
            operationProgress =
              remainingQty <= 0
                ? 100
                : operationTotal > 0
                  ? Math.min(100, (operationElapsedMs / operationTotal) * 100)
                  : 0;
          }
        }
      }
    }

    const setupTimeMins = plannedSetupMinutesTotal(assignment);
    const runtimeTimeMins = assignment.estimatedRuntimeMinutes || 0;
    const setupTotalSeconds = setupTimeMins * 60;
    const runtimeTotalSeconds = runtimeTimeMins * 60;

    // Setup clock: only from actual Play start — never from scheduledStartTime while Pending
    let setupElapsedSeconds = 0;
    if (clockStartTime) {
      const startTime = new Date(clockStartTime);
      if (frozenSetupElapsed != null) {
        setupElapsedSeconds = frozenSetupElapsed;
      } else if (assignment.actualOperationStartTime) {
        setupElapsedSeconds = Math.max(
          0,
          Math.floor(
            (new Date(assignment.actualOperationStartTime).getTime() -
              startTime.getTime() -
              pausedMsAtRuntimeStart) /
              1000
          )
        );
      } else if (setupCompletedAt) {
        setupElapsedSeconds = Math.max(
          0,
          Math.floor(
            (new Date(setupCompletedAt).getTime() - startTime.getTime() - totalPausedMs) / 1000
          )
        );
      } else if (this.isLiveSetupPhase(assignment)) {
        const effectiveNowSetup = isPaused && pausedAt ? pausedAt : now;
        const liveSecs = Math.max(
          0,
          Math.floor((effectiveNowSetup.getTime() - startTime.getTime() - totalPausedMs) / 1000)
        );
        setupElapsedSeconds = liveSecs;
      }
      // pending / scheduled / setup_pending → stay at 0 even if a scheduled time exists
    }

    // Labor clock: from actualOperationStartTime
    let runtimeElapsedSeconds = 0;
    if (assignment.actualOperationStartTime) {
      if (frozenRuntimeElapsed != null) {
        runtimeElapsedSeconds = frozenRuntimeElapsed;
      } else if (assignment.schedulingStatus === "completed") {
        // Prefer exact booked seconds from notes — minute rounding was zeroing sub-30s
        // appeals and trimming seconds off totals (e.g. 1m14s → 1m).
        const notesRuntimeSec = Number(notesMeta._runtimeActualSeconds);
        if (Number.isFinite(notesRuntimeSec) && notesRuntimeSec > 0) {
          runtimeElapsedSeconds = Math.max(0, Math.floor(notesRuntimeSec));
        } else if (assignment.actualRuntimeMinutes != null) {
          runtimeElapsedSeconds = Math.max(0, Math.round(Number(assignment.actualRuntimeMinutes) * 60));
        } else if (assignment.actualEndTime) {
          const opStart = new Date(assignment.actualOperationStartTime);
          const en = new Date(assignment.actualEndTime);
          const pauseAfterOp = Math.max(0, totalPausedMs - pausedMsAtRuntimeStart);
          runtimeElapsedSeconds = Math.max(
            0,
            Math.floor((en.getTime() - opStart.getTime() - pauseAfterOp) / 1000)
          );
        }
      } else if (
        assignment.schedulingStatus === "running" ||
        assignment.schedulingStatus === "paused" ||
        isToolBlocked
      ) {
        const opStart = new Date(assignment.actualOperationStartTime);
        const en = isPaused && pausedAt ? pausedAt : now;
        const wallMs = Math.max(0, en.getTime() - opStart.getTime());
        let pauseAfterOp = Math.max(0, totalPausedMs - pausedMsAtRuntimeStart);
        // Legacy pause meta after partial switch can exceed wall time and pin the clock at 0.
        if (
          assignment.schedulingStatus === "running" &&
          wallMs > 0 &&
          pauseAfterOp >= wallMs
        ) {
          pauseAfterOp = 0;
        }
        const raw = Math.max(0, Math.floor((wallMs - pauseAfterOp) / 1000));
        runtimeElapsedSeconds = raw;
      }
    }

    if (
      !frozenSetupElapsed &&
      !setupCompletedAt &&
      !assignment.actualOperationStartTime &&
      assignment.schedulingStatus === "setup_ready" &&
      setupTotalSeconds === 0 &&
      !clockStartTime
    ) {
      setupElapsedSeconds = 0;
    }

    const phase: "setup" | "runtime" =
      assignment.actualOperationStartTime &&
      (assignment.schedulingStatus === "running" ||
        assignment.schedulingStatus === "paused" ||
        assignment.schedulingStatus === "completed")
        ? "runtime"
        : "setup";

    return {
      estimatedCompletionTime: completionTime,
      timeRemaining,
      progress,
      setupProgress,
      operationProgress,
      elapsedSeconds: elapsedSeconds + priorSetupSeconds + priorRuntimeSeconds,
      isPaused,
      phase,
      setup_elapsed_seconds: setupElapsedSeconds,
      setup_total_seconds: setupTotalSeconds,
      runtime_elapsed_seconds: runtimeElapsedSeconds,
      runtime_total_seconds: runtimeTotalSeconds,
      prior_setup_elapsed_seconds: priorSetupSeconds,
      prior_runtime_elapsed_seconds: priorRuntimeSeconds,
    };
  }
}
