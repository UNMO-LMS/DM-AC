import { AppDataSource } from "../config/data-source";
import { Routing } from "../entity/Routing";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { EntityManager, In, Repository } from "typeorm";
import { Machine } from "../entity/Machine";
import { productionJobOperationPrefix } from "../utils/operationJobDisplay";

export type CreateOperationJobsOptions = {
  /** Force op status (e.g. "Active" right after free-issue receive). */
  forceStatus?: string;
  /** Use transactional manager when inside a TX so SOI received_qty is visible. */
  manager?: EntityManager;
  /** Stock job path — no sales order line. */
  stockJob?: boolean;
  catalogItemId?: number;
};

/**
 * Routing Service
 * Handles routing operations and conversion to operation jobs
 */
export class RoutingService {
  static extractSequenceFromNotes(notes: string | null | undefined): number | null {
    const match = notes?.match(/Sequence:\s*(\d+)/i);
    const seq = match ? Number(match[1]) : NaN;
    return Number.isFinite(seq) && seq > 0 ? seq : null;
  }

  /** Resolve the Production parent job for an SO line (operation prefix uses parent.id). */
  static async resolveProductionParentJob(
    salesOrderItemId: number,
    parentJob: SalesOrderItemJob | undefined,
    jobRepo: Repository<SalesOrderItemJob>
  ): Promise<SalesOrderItemJob | null> {
    if (parentJob?.job_type === "Production") {
      return parentJob;
    }
    return jobRepo.findOne({
      where: { item: { id: salesOrderItemId }, job_type: "Production" },
      order: { id: "ASC" },
    });
  }

  /** Fix legacy ops — number as {parentId}.{sequence} e.g. 178.2 */
  static async healOperationJobNumbers(
    ops: SalesOrderItemJob[],
    parent: SalesOrderItemJob,
    jobRepo: Repository<SalesOrderItemJob>
  ): Promise<SalesOrderItemJob[]> {
    const prefix = productionJobOperationPrefix(parent);

    let changed = false;
    for (const op of ops) {
      const seq = RoutingService.extractSequenceFromNotes(op.job_notes);
      if (!seq) continue;
      const expected = `${prefix}.${seq}`;
      if (op.job_number !== expected) {
        op.job_number = expected;
        changed = true;
      }
      if (op.parentJobId !== parent.id) {
        op.parentJobId = parent.id;
        changed = true;
      }
    }

    if (changed) {
      await jobRepo.save(ops);
      console.log(`[Routing] Healed ${ops.length} operation job_number(s) under parent ${prefix}`);
    }
    return ops;
  }

  /**
   * Create Operation Jobs from Routing when materials are available
   */
  static async createOperationJobsFromRouting(
    salesOrderItemId: number | null,
    quantity: number,
    parentJob?: SalesOrderItemJob,
    options?: CreateOperationJobsOptions
  ): Promise<SalesOrderItemJob[]> {
    console.log(`[Routing] createOperationJobsFromRouting called: salesOrderItemId=${salesOrderItemId}, quantity=${quantity}${parentJob ? `, parentJob=${parentJob.id}` : ""}`);

    const manager = options?.manager;
    const soItemRepo = manager
      ? manager.getRepository(SalesOrderItem)
      : AppDataSource.getRepository(SalesOrderItem);
    const routingRepo = manager
      ? manager.getRepository(Routing)
      : AppDataSource.getRepository(Routing);
    const jobRepo = manager
      ? manager.getRepository(SalesOrderItemJob)
      : AppDataSource.getRepository(SalesOrderItemJob);

    const stockJob = Boolean(options?.stockJob || parentJob?.jobOrigin === "stock");
    let soItem: SalesOrderItem | null = null;
    let catalogItemId: number | null = null;

    if (stockJob) {
      catalogItemId =
        options?.catalogItemId ??
        parentJob?.catalogItemId ??
        null;
      if (!catalogItemId) {
        throw new Error("Stock job is missing catalog_item_id for routing.");
      }
    } else {
      if (!salesOrderItemId) {
        throw new Error("Sales order item id is required for standard jobs.");
      }
      soItem = await soItemRepo.findOne({
        where: { id: salesOrderItemId },
        relations: ["salesOrder"],
      });

      if (!soItem) {
        console.error(`[Routing] SalesOrderItem ${salesOrderItemId} not found`);
        throw new Error(`Sales order item ${salesOrderItemId} not found`);
      }

      if (soItem.is_subcontracted) {
        console.log(`[Routing] Item ${salesOrderItemId} is fully subcontracted. Skipping operation job creation.`);
        return [];
      }

      if (!soItem.itemId) {
        console.error(`[Routing] SalesOrderItem ${salesOrderItemId} is not linked to catalog (itemId is null)`);
        throw new Error("Sales order item not linked to catalog");
      }
      catalogItemId = soItem.itemId;
    }

    console.log(
      `[Routing] ${stockJob ? "Stock job" : `SalesOrderItem ${salesOrderItemId}`} linked to catalog item ${catalogItemId}`
    );

    // Get routing operations for this item (prioritize parentJob.routingSnapshot if present)
    let routingOperations: any[] = [];
    if (Array.isArray(parentJob?.routingSnapshot) && parentJob.routingSnapshot.length > 0) {
      routingOperations = parentJob.routingSnapshot;
    } else {
      routingOperations = await routingRepo.find({
        where: { itemId: catalogItemId },
        order: { operationSequence: "ASC" },
      });
    }

    console.log(`[Routing] Found ${routingOperations.length} routing operations for catalog item ${catalogItemId}`);

    if (routingOperations.length === 0) {
      console.warn(`[Routing] No routing operations defined for item ${catalogItemId}`);
      return [];
    }

    // Check if operation jobs already exist for this item
    const existingJobs = stockJob
      ? parentJob?.id
        ? await jobRepo.find({
            where: { parentJobId: parentJob.id, job_type: "Scheduling" },
            relations: ["parentJob"],
          })
        : []
      : await jobRepo.find({
          where: {
            item: { id: salesOrderItemId! },
            job_type: "Scheduling",
          },
          relations: ["parentJob"],
        });

    const existingOperationJobs = existingJobs.filter((job) => job.job_notes?.includes("Operation:"));

    const productionParent = stockJob
      ? parentJob?.job_type === "Production"
        ? parentJob
        : parentJob?.id
          ? await jobRepo.findOne({ where: { id: parentJob.id } })
          : null
      : await RoutingService.resolveProductionParentJob(
          salesOrderItemId!,
          parentJob,
          jobRepo
        );

    const coverQty = stockJob
      ? quantity
      : Math.max(0, Number(soItem!.quantity || 0) - Number(soItem!.reserve_qty || 0));
    const receivedEnough = stockJob
      ? true
      : Number(soItem!.received_qty || 0) >= Math.max(1, coverQty || Number(soItem!.quantity || 0));
    // Do not unlock scheduling onto machines from SO received_qty alone — Allocate Resources
    // (resourcesAllocated) is required for standard manufacture with BOM demand.
    const materialUnlocked =
      !!options?.forceStatus ||
      !!parentJob?.resourcesAllocated ||
      !!parentJob?.freeIssueReceivedDate ||
      (receivedEnough && !!parentJob?.item?.free_issue) ||
      stockJob;

    if (existingOperationJobs.length > 0) {
      let resultOps = existingOperationJobs;
      if (productionParent) {
        resultOps = await RoutingService.healOperationJobNumbers(
          existingOperationJobs,
          productionParent,
          jobRepo
        );
      }
      if (materialUnlocked) {
        try {
          const { autoAssignOperationsToMatchingMachines } = await import("./jobSchedulingAutoAssignService");
          await autoAssignOperationsToMatchingMachines(resultOps, null, manager);
        } catch (autoErr) {
          console.warn("[Routing] autoAssignOperationsToMatchingMachines error for existing ops:", autoErr);
        }
      }
      return resultOps;
    }

    console.log(`[Routing] No existing operation jobs found. Creating new operation jobs...`);

    const parentIdPrefix = productionParent ? productionJobOperationPrefix(productionParent) : null;
    if (!parentIdPrefix) {
      console.warn(
        `[Routing] No Production parent for ${stockJob ? "stock job" : `SO item ${salesOrderItemId}`} — operation jobs will have no sub-number.`
      );
    }

    const isFreeIssueWaiting =
      !stockJob && !!soItem?.free_issue && !materialUnlocked;

    const defaultOpStatus =
      options?.forceStatus ||
      (isFreeIssueWaiting || parentJob?.status === "Waiting for Free Issue Material"
        ? "Waiting for Free Issue Material"
        : "Active");

    // Create one Scheduling job per operation, then bulk save
    const {
      isFoRunPieceRuleEnabled,
      isProcessWorkcenter,
      plannedEstimatedRuntimeMinutes,
    } = await import("./operationTimePlan");

    // Batch-load workcenter categories so Process operations are excluded from FO_RUN_PIECE_RULE
    const workCenterIds = Array.from(
      new Set(
        routingOperations
          .map((op) => Number(op.workCenterId ?? op.work_center_id))
          .filter((id) => Number.isFinite(id) && id > 0)
      )
    );
    const workCenterCategoryMap = new Map<number, string>();
    if (workCenterIds.length > 0) {
      const machineRepo = manager
        ? manager.getRepository(Machine)
        : AppDataSource.getRepository(Machine);
      const machines = await machineRepo.find({
        where: { id: In(workCenterIds) },
        select: ["id", "category"],
      });
      for (const m of machines) {
        workCenterCategoryMap.set(m.id, m.category);
      }
    }

    const jobsToCreate: SalesOrderItemJob[] = [];
    for (const operation of routingOperations) {
      const foRequired = Boolean(operation.firstOffRequired);
      const isSubcontracted = !!operation.isSubcontracted;
      const wcId = Number(operation.workCenterId ?? operation.work_center_id);
      const isProcess = isProcessWorkcenter(
        Number.isFinite(wcId) ? workCenterCategoryMap.get(wcId) : null
      );
      const totalRuntime = plannedEstimatedRuntimeMinutes({
        qty: quantity,
        runPerPieceMinutes: Number(operation.runtimePerUnitMinutes),
        isSubcontracted,
        isProcess,
      });
      const runRulePlanned =
        isFoRunPieceRuleEnabled() && !isSubcontracted && !isProcess ? true : null;

      const sequence = operation.operationSequence;
      const subJobNumber = parentIdPrefix ? `${parentIdPrefix}.${sequence}` : null;

      const job = jobRepo.create({
        item: stockJob ? null : soItem!,
        catalogItemId: stockJob ? catalogItemId : null,
        jobOrigin: stockJob ? "stock" : "sales_order",
        parentJobId: productionParent?.id ?? parentJob?.id ?? null,
        status: operation.isSubcontracted ? "Subcontracted" : defaultOpStatus,
        job_type: "Scheduling",
        ordered_qty: quantity,
        due_date: stockJob ? null : soItem!.production_due_date,
        estimated_setup_time_minutes: operation.setupTimeMinutes,
        estimated_runtime_minutes: Math.round(totalRuntime),
        first_off_required: foRequired,
        first_off_duration_minutes: Number(operation.firstOffDurationMinutes || 0),
        first_off_cost: Number(operation.firstOffCost || 0),
        required_machine_type: operation.machineType || null,
        machineWorkCategoryId: operation.machineWorkCategoryId ?? operation.machine_work_category_id ?? null,
        job_notes: `Operation: ${operation.operationName} (Sequence: ${sequence})`,
        job_number: subJobNumber,
        parentJob: productionParent || null,
        is_fully_subcontracted: !!operation.isSubcontracted,
        vendor_id: operation.vendorId || null,
        runRulePlanned,
      });
      jobsToCreate.push(job);
    }
    const savedJobs = await jobRepo.save(jobsToCreate);
    if (materialUnlocked) {
      try {
        const { autoAssignOperationsToMatchingMachines } = await import("./jobSchedulingAutoAssignService");
        await autoAssignOperationsToMatchingMachines(savedJobs, null, manager);
      } catch (autoErr) {
        console.warn("[Routing] autoAssignOperationsToMatchingMachines error for new ops:", autoErr);
      }
    }
    return savedJobs;
  }

  /**
   * Check if routing exists for an item
   */
  static async checkRoutingExists(itemId: number): Promise<boolean> {
    const routingRepo = AppDataSource.getRepository(Routing);
    const count = await routingRepo.count({
      where: { itemId },
    });
    return count > 0;
  }

  static isBlankInHouseRoutingDraft(op: {
    machineType?: string | null;
    machineWorkCategoryId?: number | null;
    setupTimeMinutes?: number | null;
    runtimePerUnitMinutes?: number | null;
    isSubcontracted?: boolean;
  }): boolean {
    if (op.isSubcontracted) return false;
    const hasResource =
      (op.machineType != null && String(op.machineType).trim() !== "") ||
      (op.machineWorkCategoryId != null && Number(op.machineWorkCategoryId) > 0);
    const setup = Number(op.setupTimeMinutes ?? 0);
    const runtime = Number(op.runtimePerUnitMinutes ?? 0);
    return !hasResource && setup <= 0 && runtime <= 0;
  }

  static isInHouseRoutingOperationComplete(op: {
    machineType?: string | null;
    machineWorkCategoryId?: number | null;
    setupTimeMinutes?: number | null;
    runtimePerUnitMinutes?: number | null;
    isSubcontracted?: boolean;
  }): boolean {
    if (op.isSubcontracted) return true;
    const hasResource =
      (op.machineType != null && String(op.machineType).trim() !== "") ||
      (op.machineWorkCategoryId != null && Number(op.machineWorkCategoryId) > 0);
    const setup = Number(op.setupTimeMinutes ?? 0);
    const runtime = Number(op.runtimePerUnitMinutes ?? 0);
    return hasResource && setup > 0 && runtime > 0;
  }

  /** Reject explicit zero/negative times in a create/update payload (allows saving fields one at a time). */
  static validateRoutingTimeFieldsInRequest(body: {
    setupTimeMinutes?: unknown;
    runtimePerUnitMinutes?: unknown;
  }): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (body.setupTimeMinutes !== undefined && Number(body.setupTimeMinutes ?? 0) <= 0) {
      errors.push("Setup time must be greater than zero.");
    }
    if (body.runtimePerUnitMinutes !== undefined && Number(body.runtimePerUnitMinutes ?? 0) <= 0) {
      errors.push("Runtime per unit must be greater than zero.");
    }
    return { valid: errors.length === 0, errors };
  }

  /**
   * In-house routing steps must have machine/process, setup, and runtime before they are considered complete.
   */
  static validateInHouseRoutingOperation(op: {
    operationName?: string | null;
    operationSequence?: number;
    machineType?: string | null;
    machineWorkCategoryId?: number | null;
    setupTimeMinutes?: number | null;
    runtimePerUnitMinutes?: number | null;
    isSubcontracted?: boolean;
  }): { valid: boolean; errors: string[] } {
    if (op.isSubcontracted) {
      return { valid: true, errors: [] };
    }
    if (RoutingService.isBlankInHouseRoutingDraft(op)) {
      return { valid: true, errors: [] };
    }

    const label =
      (op.operationName && String(op.operationName).trim()) ||
      (op.operationSequence != null ? `Operation ${op.operationSequence}` : "Operation");
    const errors: string[] = [];
    const hasResource =
      (op.machineType != null && String(op.machineType).trim() !== "") ||
      (op.machineWorkCategoryId != null && Number(op.machineWorkCategoryId) > 0);
    if (!hasResource) {
      errors.push("Select a machine, process, or work category.");
    }
    if (Number(op.setupTimeMinutes ?? 0) <= 0) {
      errors.push("Setup time must be greater than zero.");
    }
    if (Number(op.runtimePerUnitMinutes ?? 0) <= 0) {
      errors.push("Runtime per unit must be greater than zero.");
    }

    return {
      valid: errors.length === 0,
      errors: errors.map((e) => `${label}: ${e}`),
    };
  }

  static validateAllInHouseRoutingComplete(
    operations: Array<{
      operationName?: string | null;
      operationSequence?: number;
      machineType?: string | null;
      setupTimeMinutes?: number | null;
      runtimePerUnitMinutes?: number | null;
      isSubcontracted?: boolean;
    }>
  ): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    for (const op of operations) {
      if (RoutingService.isBlankInHouseRoutingDraft(op)) {
        const label =
          (op.operationName && String(op.operationName).trim()) ||
          (op.operationSequence != null ? `Operation ${op.operationSequence}` : "Operation");
        errors.push(`${label}: Complete machine/process, setup time, and runtime.`);
        continue;
      }
      const result = RoutingService.validateInHouseRoutingOperation(op);
      if (!result.valid) errors.push(...result.errors);
    }
    return { valid: errors.length === 0, errors };
  }

  /**
   * Validate routing sequence
   */
  static async validateRoutingSequence(itemId: number, operations: Array<{ operationSequence: number }>): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];
    
    // Allow empty operations array (user might want to clear all routing)
    if (operations.length === 0) {
      return {
        valid: true,
        errors: [],
      };
    }
    
    const sequences = operations.map(op => op.operationSequence).sort((a, b) => a - b);
    const expectedSequences = Array.from({ length: sequences.length }, (_, i) => i + 1);
    
    for (let i = 0; i < sequences.length; i++) {
      if (sequences[i] !== expectedSequences[i]) {
        errors.push(`Operation sequence must be consecutive starting from 1`);
        break;
      }
    }
    
    // Check for duplicates
    const uniqueSequences = new Set(sequences);
    if (uniqueSequences.size !== sequences.length) {
      errors.push("Duplicate operation sequences found");
    }
    
    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

