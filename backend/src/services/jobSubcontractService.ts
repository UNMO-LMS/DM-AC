import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SubcontractSyncService } from "./subcontractSyncService";
import { releaseAllRemainingJobMaterials } from "./jobComponentConditionService";
import {
  buildSubcontractCustomerFreeIssuePendingNote,
  buildSubcontractVendorSourcedNote,
} from "../types/jobSourceType";
import { appendJobNotes as appendJobNote } from "../utils/jobNotes";
import {
  estimateProducedFromRuntimeElapsed,
  getAssignedOperationQuantity,
  getBaselineProducedQty,
  mergeAssignmentNotes,
} from "./schedulingAssignmentMeta";
import { TaskTimerService } from "./taskTimerService";
import { TaskQueueService } from "./taskQueueService";
import { isFinishedGoodsReservedForSalesOrder } from "./jobFinishedGoodsReservation";
import {
  computeSubcontractEligibleQuantity,
  inHouseManufacturedQuantity,
  orderedProduceQuantity,
} from "./routingSequenceCompletion";
import { subconJobAudit } from "./subconJobAuditLog";
import { In, Not } from "typeorm";

const IN_HOUSE_DONE_SUBCONTRACT_ERROR =
  "In-house production is already finished for this operation. Complete the job on the machine first — do not subcontract.";

function isSubcontractJob(job: SalesOrderItemJob, po?: PurchaseOrder) {
  return (
    !!job.is_fully_subcontracted ||
    !!job.item?.is_subcontracted ||
    job.sourceType === "subcontract_full" ||
    String(po?.poType || (po as any)?.po_type || "").toLowerCase().includes("subcontract") ||
    String(job.status || "").toLowerCase().includes("subcontract") ||
    String(job.job_notes || "").toLowerCase().includes("subcontract")
  );
}

function isCompletedStatus(status?: string | null) {
  const s = String(status || "").toLowerCase().trim();
  if (s.includes("partial")) return false;
  return s.includes("complet") || s === "done" || s === "closed";
}

function isRunningStatus(status?: string | null) {
  const s = String(status || "").toLowerCase();
  return (
    s.includes("running") ||
    s.includes("progress") ||
    s.includes("active") ||
    s.includes("paused") ||
    s.includes("setup")
  );
}

function isTerminalAssignmentStatus(status?: string | null) {
  const s = String(status || "").toLowerCase();
  return s === "completed" || s === "cancelled";
}

/** Subcontract qty = produce order minus units that completed the full routing sequence. */
function productionRemainderQty(productionJob: SalesOrderItemJob, opJobs: SalesOrderItemJob[]): number {
  const orderedProduce = orderedProduceQuantity(productionJob);
  if (orderedProduce <= 0) return 0;
  return computeSubcontractEligibleQuantity(productionJob, opJobs);
}

/**
 * True when the op has no work left to outsource: job produced covers ordered,
 * or every active schedule card already shows full qty (awaiting Complete).
 */
async function isOpAlreadyDoneInHouse(
  op: SalesOrderItemJob,
  assignments: JobScheduleAssignment[]
): Promise<boolean> {
  const ordered = Math.max(0, Number(op.ordered_qty || 0));
  const produced = Math.max(0, Number(op.produced_qty || 0));
  if (ordered > 0 && produced >= ordered) return true;

  const active = assignments.filter((a) => !isTerminalAssignmentStatus(a.schedulingStatus));
  if (!active.length) return false;

  for (const a of active) {
    const assigned = getAssignedOperationQuantity(a);
    const jobRef = a.job || op;
    let live = getBaselineProducedQty({
      assignedQuantity: a.assignedQuantity,
      productionPartId: a.productionPartId,
      job: jobRef,
      notes: a.notes,
    });
    try {
      const timer = await TaskTimerService.getTaskTimerInfo(a.id);
      const runtimeSec = Math.max(0, Number(timer.runtime_elapsed_seconds ?? 0) || 0);
      live = Math.max(
        live,
        estimateProducedFromRuntimeElapsed(
          {
            assignedQuantity: a.assignedQuantity,
            estimatedRuntimeMinutes: a.estimatedRuntimeMinutes,
            job: jobRef,
            notes: a.notes,
          },
          runtimeSec
        )
      );
    } catch {
      /* timer optional */
    }
    if (live < assigned) return false;
  }
  return true;
}

async function stopInHouseAssignmentsForOps(opJobIds: number[], stamp: string): Promise<void> {
  if (!opJobIds.length) return;
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const active = await assignmentRepo.find({
    where: {
      job: { id: In(opJobIds) },
      schedulingStatus: Not(In(["completed", "cancelled"])),
    },
    relations: ["job", "machine"],
  });
  if (!active.length) return;

  const machineIds = new Set<number>();
  const now = new Date();
  for (const a of active) {
    a.schedulingStatus = "cancelled";
    a.actualEndTime = a.actualEndTime || now;
    a.notes = mergeAssignmentNotes(a.notes, {
      _subcontractedWhileInProgress: true,
      _subcontractedAt: now.toISOString(),
      _subcontractStopNote: `Stopped for subcontract at ${stamp}`,
    });
    await assignmentRepo.save(a);
    if (a.machine?.id) machineIds.add(a.machine.id);
  }

  for (const machineId of machineIds) {
    try {
      await TaskQueueService.buildMachineQueue(machineId);
    } catch (e) {
      console.warn("[JobSubcontract] buildMachineQueue after stop skipped:", e);
    }
  }
}

export function isOperationJob(job: SalesOrderItemJob) {
  return job.job_type === "Scheduling" || !!(job as any).parent_job_id || !!job.job_notes?.includes("Operation:");
}

export type SubcontractScope = "full" | "remaining" | "operations";

export interface SubcontractJobOptions {
  vendorId?: number | null;
  issueMaterials?: boolean;
  scope?: SubcontractScope;
  operationJobIds?: number[];
}

/**
 * Marks a production job (and/or its operation children) as subcontracted.
 * - full: whole job outsourced (same job id — no new job created)
 * - remaining / operations: partial — only selected/incomplete ops
 */
export class JobSubcontractService {
  static async subcontractJob(jobId: number, options: SubcontractJobOptions = {}) {
    const {
      vendorId = null,
      issueMaterials = false,
      scope = "full",
      operationJobIds,
    } = options;

    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: jobId },
      relations: ["item", "item.salesOrder", "item.salesOrder.quotation"],
    });
    if (!job) throw new Error("Job not found");

    const productionJob =
      job.job_type === "Production"
        ? job
        : await jobRepo.findOne({
          where: { item: { id: job.item?.id }, job_type: "Production" as any },
          relations: ["item", "item.salesOrder"],
        });

    if (!productionJob) throw new Error("Production job not found");
    if (!productionJob.item?.id) throw new Error("Job is not linked to a sales order line");

    const siblings = await jobRepo.find({
      where: { item: { id: productionJob.item.id } },
      order: { created_at: "ASC" },
    });
    const opJobs = siblings.filter((j) => j.id !== productionJob.id && isOperationJob(j));

    const incomplete = (j: SalesOrderItemJob) => !isCompletedStatus(j.status);

    let targets: SalesOrderItemJob[] = [];
    if (scope === "full") {
      targets = opJobs.filter(incomplete);
    } else if (scope === "remaining") {
      targets = opJobs.filter(incomplete);
    } else {
      const idSet = new Set((operationJobIds || []).map(Number));
      targets = opJobs.filter((j) => idSet.has(j.id) && incomplete(j));
      if (!targets.length) throw new Error("No matching incomplete operations to subcontract");
    }

    // Gate: do not subcontract (or create a PO for) work that is already finished in-house.
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const targetIds = targets.map((t) => t.id);
    const allAssignments =
      targetIds.length > 0
        ? await assignmentRepo.find({
            where: { job: { id: In(targetIds) } },
            relations: ["job", "machine"],
          })
        : [];
    const assignmentsByOpId = new Map<number, JobScheduleAssignment[]>();
    for (const a of allAssignments) {
      const opId = a.job?.id;
      if (opId == null) continue;
      const list = assignmentsByOpId.get(opId) || [];
      list.push(a);
      assignmentsByOpId.set(opId, list);
    }

    const remainderQty = productionRemainderQty(productionJob, opJobs);
    if (remainderQty <= 0) {
      throw new Error(IN_HOUSE_DONE_SUBCONTRACT_ERROR);
    }

    if (targets.length > 0) {
      const stillToOutsource: SalesOrderItemJob[] = [];
      for (const op of targets) {
        const done = await isOpAlreadyDoneInHouse(op, assignmentsByOpId.get(op.id) || []);
        if (!done) stillToOutsource.push(op);
      }
      if (!stillToOutsource.length) {
        throw new Error(IN_HOUSE_DONE_SUBCONTRACT_ERROR);
      }
      targets = stillToOutsource;
    }

    const vid = vendorId != null ? Number(vendorId) : productionJob.vendor_id;
    const stamp = new Date().toLocaleString("en-GB");
    const noteLines: string[] = [];

    const runningOps = targets.filter((op) => isRunningStatus(op.status));
    if (scope === "full" && runningOps.length > 0) {
      const names = runningOps
        .map((op) => {
          const seqMatch = op.job_notes?.match(/Sequence:\s*(\d+)/);
          const seq = seqMatch ? seqMatch[1] : null;
          const nameMatch = op.job_notes?.match(/Operation:\s*(.+?)(?:\n|$)/);
          const name = nameMatch?.[1]?.trim() || `Operation #${op.id}`;
          return seq ? `Operation ${seq} (${name})` : name;
        })
        .join(", ");
      noteLines.push(
        `[${stamp}] Job fully subcontracted while work was in progress (${names}). All remaining operations stopped and sent to vendor.`
      );
    } else if (scope === "full") {
      noteLines.push(`[${stamp}] This job is fully subcontracted.`);
    }

    if (!issueMaterials) {
      const customerFreeIssue = !!productionJob.item?.free_issue;
      if (productionJob.resourcesAllocated && !customerFreeIssue) {
        const { returnedItems } = await releaseAllRemainingJobMaterials(productionJob.id);
        productionJob.resourcesAllocated = false;
        productionJob.allocationDate = null;
        if (returnedItems.length > 0) {
          noteLines.push(
            `[${stamp}] Materials returned to warehouse (destroyed components were not restored).`
          );
        }
      } else if (customerFreeIssue && productionJob.resourcesAllocated) {
        noteLines.push(
          `[${stamp}] Customer free-issue material remains allocated to this job for the subcontractor (not returned to warehouse).`
        );
      }
      if (customerFreeIssue) {
        const eta = productionJob.freeIssueExpectedDate || productionJob.item?.free_issue_eta || null;
        noteLines.push(`[${stamp}] ${buildSubcontractCustomerFreeIssuePendingNote(eta)}`);
      } else {
        noteLines.push(`[${stamp}] ${buildSubcontractVendorSourcedNote()}`);
      }
    } else if (issueMaterials && productionJob.resourcesAllocated) {
      noteLines.push(
        `[${stamp}] This job is fully subcontracted with company material provided to the vendor.`
      );
    } else if (issueMaterials) {
      noteLines.push(
        `[${stamp}] This job is fully subcontracted — company will provide material to the vendor.`
      );
    }

    const inHouse = inHouseManufacturedQuantity(productionJob, opJobs);
    const orderedProduce = orderedProduceQuantity(productionJob);
    const isTrueFullSubcontract = inHouse <= 0 && remainderQty >= orderedProduce;

    for (const op of targets) {
      const wasRunning = isRunningStatus(op.status);
      op.is_fully_subcontracted = isTrueFullSubcontract;
      op.fully_subcontracted_at = op.fully_subcontracted_at || new Date();
      op.vendor_id = vid;
      if (!isCompletedStatus(op.status)) {
        op.status = "Subcontracted";
      }
      if (op.required_machine_type && !String(op.required_machine_type).toLowerCase().includes("subcontract")) {
        op.required_machine_type = `Subcontracted${vid ? ` (Vendor #${vid})` : ""}`;
      }
      if (wasRunning && !isTrueFullSubcontract) {
        op.job_notes = appendJobNote(
          op.job_notes,
          `[${stamp}] Operation subcontracted while in progress.`
        );
      }
      await jobRepo.save(op);
    }

    await stopInHouseAssignmentsForOps(
      targets.map((t) => t.id),
      stamp
    );

    const customerFreeIssue = !!productionJob.item?.free_issue;
    const effectiveIssueMaterials = customerFreeIssue ? false : !!issueMaterials;
    const materialProvided = effectiveIssueMaterials || customerFreeIssue;
    const waitingCustomerMaterial =
      customerFreeIssue &&
      !productionJob.freeIssueReceivedDate &&
      Number(productionJob.item?.received_qty || 0) <= 0;

    if (scope === "full" && isTrueFullSubcontract) {
      productionJob.is_fully_subcontracted = true;
      productionJob.fully_subcontracted_at = productionJob.fully_subcontracted_at || new Date();
      productionJob.vendor_id = vid;
      productionJob.sourceType = "subcontract_full";
      productionJob.subcontractMaterialProvided = materialProvided;
      if (customerFreeIssue) {
        productionJob.freeIssueExpectedDate =
          productionJob.freeIssueExpectedDate || productionJob.item?.free_issue_eta || null;
      }
      if (!isCompletedStatus(productionJob.status)) {
        productionJob.status = waitingCustomerMaterial
          ? "Waiting for Free Issue Material"
          : "Subcontracted";
      }
      if (noteLines.length > 0) {
        productionJob.job_notes = appendJobNote(productionJob.job_notes, noteLines.join("\n"));
      }
      await jobRepo.save(productionJob);
      await SubcontractSyncService.syncFromJob(productionJob.id, true, vid);
    } else if (scope === "full" && !isTrueFullSubcontract) {
      // Partial subcontract: in-house finished units exist on the job
      productionJob.is_fully_subcontracted = false;
      productionJob.sourceType = "standard_manufacture";
      productionJob.vendor_id = vid;
      productionJob.subcontractMaterialProvided = materialProvided;
      if (productionJob.item) {
        productionJob.item.is_subcontracted = true;
        if (vid) productionJob.item.vendor_id = vid;
        await AppDataSource.getRepository(SalesOrderItem).save(productionJob.item);
      }
      const partialNote = `[${stamp}] Job partially subcontracted: ${inHouse} finished unit(s) produced in-house, remaining ${remainderQty} unit(s) sent to vendor.`;
      const allNotes = [partialNote, ...noteLines.filter(n => !n.includes("fully subcontracted"))];
      productionJob.job_notes = appendJobNote(productionJob.job_notes, allNotes.join("\n"));
      if (!isCompletedStatus(productionJob.status) && !productionJob.inventory_reserved_at) {
        productionJob.status = "Subcontracted";
      }
      await jobRepo.save(productionJob);
      await SubcontractSyncService.syncFromJob(productionJob.id, true, vid);
    } else {
      const stillInternal = opJobs.filter(
        (j) => incomplete(j) && !j.is_fully_subcontracted && !targets.some((t) => t.id === j.id)
      );
      if (!stillInternal.length && opJobs.length > 0) {
        productionJob.is_fully_subcontracted = true;
        productionJob.fully_subcontracted_at = productionJob.fully_subcontracted_at || new Date();
        productionJob.vendor_id = vid;
        productionJob.sourceType = "subcontract_full";
        productionJob.subcontractMaterialProvided = materialProvided;
        if (customerFreeIssue) {
          productionJob.freeIssueExpectedDate =
            productionJob.freeIssueExpectedDate || productionJob.item?.free_issue_eta || null;
        }
        if (!isCompletedStatus(productionJob.status)) {
          productionJob.status = waitingCustomerMaterial
            ? "Waiting for Free Issue Material"
            : "Subcontracted";
        }
        if (noteLines.length > 0) {
          productionJob.job_notes = appendJobNote(productionJob.job_notes, noteLines.join("\n"));
        }
        await jobRepo.save(productionJob);
        await SubcontractSyncService.syncFromJob(productionJob.id, true, vid);
      } else if (productionJob.item) {
        productionJob.item.is_subcontracted = true;
        if (vid) productionJob.item.vendor_id = vid;
        const inHouse = inHouseManufacturedQuantity(productionJob, opJobs);
        const orderedProduce = orderedProduceQuantity(productionJob);
        const fullLineSubcontract = inHouse <= 0 && remainderQty >= orderedProduce;
        if (fullLineSubcontract) {
          (productionJob.item as any).pricing_mode = "subcon";
        }
        await AppDataSource.getRepository(SalesOrderItem).save(productionJob.item);
        if (vid) {
          productionJob.vendor_id = vid;
          await jobRepo.save(productionJob);
        }
      }
    }

    // PO always links to the production job — same job id, no new job created
    const poJobId = productionJob.id;

    // PO qty = true remainder (ordered produce − in-house produced), never invent full qty.
    const produceQty = productionRemainderQty(productionJob, opJobs);

    return {
      productionJobId: productionJob.id,
      subcontractedOperationIds: targets.map((t) => t.id),
      vendorId: vid,
      issueMaterials: effectiveIssueMaterials,
      resourcesAllocated: !!productionJob.resourcesAllocated,
      salesOrderId: productionJob.item?.salesOrder?.id ?? null,
      salesOrderItemId: productionJob.item?.id ?? null,
      itemTitle: productionJob.item?.itemTitle || "Subcontract work",
      quantity: produceQty,
      unitPrice: Number(productionJob.item?.price ?? 0),
      poJobId,
      isFullySubcontracted: !!productionJob.is_fully_subcontracted,
    };
  }

  /**
   * When a subcontract PO is fully received (not partial), complete the linked op/job
   * and unlock the next routing step.
   */
  static async onSubcontractPoReceived(manager: any, po: PurchaseOrder) {
    if (!po.salesOrderItemJobId) return null;
    // Customer Blank PO replacements are free-issue material, not the vendor return.
    if (po.customerId || po.poType === "Blank" || (po as any).is_blank_po) return null;
    const poTypeLower = String(po.poType || (po as any).po_type || "").toLowerCase();
    const poNotesLower = String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase();
    if (!poTypeLower.includes("subcontract") && !poNotesLower.includes("subcontract")) return null;

    const recv = String(po.receivingStatus || po.status || "").toLowerCase();
    // Partially received → leave operation In Progress; do not complete yet
    if (recv.includes("partial") || !recv.includes("received")) {
      return null;
    }

    const jobRepo = manager.getRepository(SalesOrderItemJob);
    const linked = await jobRepo.findOne({
      where: { id: Number(po.salesOrderItemJobId) },
      relations: ["item", "item.salesOrder", "parentJob"],
    });
    if (!linked || !isSubcontractJob(linked, po)) return null;

    const priorStatus = linked.status;
    const alreadyDone = isCompletedStatus(linked.status);
    const {
      getCumulativeAcceptedTotalForPo,
    } = require("./grnReceivingMetrics.service") as typeof import("./grnReceivingMetrics.service");
    const acceptedFromGrn = await getCumulativeAcceptedTotalForPo(Number(po.id));
    const receivedQty = acceptedFromGrn;
    if (receivedQty <= 0) return null;
    const priorProduced = Number(linked.produced_qty || 0);
    const ordered = Number(linked.ordered_qty || linked.item?.quantity || 0);
    const totalProduced = (priorProduced > 0 && ordered > 0 && priorProduced < ordered)
      ? Math.min(ordered, priorProduced + receivedQty)
      : (receivedQty || priorProduced || ordered || 1);

    let completeReason = "no_status_change";
    linked.is_fully_subcontracted = true;
    linked.produced_qty = totalProduced;
    const isReserved = isFinishedGoodsReservedForSalesOrder(linked);
    if (isReserved) {
      linked.status = "Completed";
      completeReason = "ordered_satisfied_and_reserved";
    } else {
      linked.status = "Waiting for reserve";
      completeReason = "goods_received_awaiting_reserve";
    }
    subconJobAudit("on_subcontract_po_received", {
      poId: po.id,
      jobId: linked.id,
      priorStatus,
      newStatus: linked.status,
      ordered,
      received: receivedQty,
      totalProduced,
      reason: completeReason,
      poReceiving: recv,
    });
    const note = linked.status === "Completed"
      ? `Subcontracted operation completed from PO receipt (${po.poNumber || "PO"})`
      : `Subcontracted goods received from PO receipt (${po.poNumber || "PO"}) — awaiting reservation for Sales Order`;
    if (!linked.job_notes) linked.job_notes = note;
    else if (!linked.job_notes.includes(note)) linked.job_notes = `${linked.job_notes}\n\n${note}`;
    await jobRepo.save(linked);

    // Complete any machine assignment tied to this op (rare for pure subcontract)
    try {
      const assignmentRepo = manager.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { job: { id: linked.id } },
        relations: ["job", "machine"],
      });
      if (assignment && assignment.schedulingStatus !== "completed") {
        assignment.schedulingStatus = "completed";
        assignment.actualEndTime = new Date();
        assignment.completedAt = new Date();
        await assignmentRepo.save(assignment);
      }
    } catch {
      /* assignment may not exist */
    }

    let parent: SalesOrderItemJob | null = linked.parentJob || null;
    if (!parent && linked.item?.id) {
      parent = await jobRepo.findOne({
        where: { item: { id: linked.item.id }, job_type: "Production" as any },
      });
    }

    if (linked.job_type === "Production" || !isOperationJob(linked)) {
      if (linked.item?.id) {
        const siblings = await jobRepo.find({
          where: { item: { id: linked.item.id } },
        });
        for (const sib of siblings) {
          if (
            sib.id !== linked.id &&
            (sib.is_fully_subcontracted || String(sib.status || "").toLowerCase().includes("subcontract"))
          ) {
            const sibReserved = isFinishedGoodsReservedForSalesOrder(sib);
            sib.status = sibReserved ? "Completed" : "Waiting for reserve";
            sib.produced_qty = Math.max(Number(sib.produced_qty || 0), receivedQty || Number(sib.ordered_qty || 0));
            await jobRepo.save(sib);
          }
        }
      }
      return { completedJobId: linked.id, parentJobId: linked.id, completedParent: true };
    }

    if (!parent || !linked.item?.id) {
      return { completedJobId: linked.id, parentJobId: null, completedParent: false };
    }

    const siblings = await jobRepo.find({
      where: { item: { id: linked.item.id } },
      order: { created_at: "ASC" },
    });
    const ops = siblings.filter((j: SalesOrderItemJob) => j.id !== parent!.id && isOperationJob(j));
    const allDone = ops.length > 0 && ops.every((o: SalesOrderItemJob) => isCompletedStatus(o.status));

    if (allDone) {
      parent.status = "Completed";
      const pPrior = Number(parent.produced_qty || 0);
      const pOrdered = Number(parent.ordered_qty || parent.item?.quantity || 0);
      const pCombined = (pPrior > 0 && pOrdered > 0 && pPrior < pOrdered)
        ? Math.min(pOrdered, pPrior + receivedQty)
        : Math.max(pPrior, receivedQty || pOrdered);
      parent.produced_qty = pCombined;
      await jobRepo.save(parent);
      return { completedJobId: linked.id, parentJobId: parent.id, completedParent: true };
    }

    return { completedJobId: linked.id, parentJobId: parent.id, completedParent: false };
  }

  /** Mark subcontract op In Progress when PO is partially received (does not complete). */
  static async onSubcontractPoPartiallyReceived(manager: any, po: PurchaseOrder) {
    if (!po.salesOrderItemJobId) return null;
    if (po.customerId && !po.vendorId) return null;
    const recv = String(po.receivingStatus || po.status || "").toLowerCase();
    if (!recv.includes("partial")) return null;

    const jobRepo = manager.getRepository(SalesOrderItemJob);
    const linked = await jobRepo.findOne({ where: { id: Number(po.salesOrderItemJobId) } });
    if (!linked || !isSubcontractJob(linked)) return null;
    if (String(linked.status || "").toLowerCase().includes("complet")) return null;

    linked.status = "In Progress";
    linked.is_fully_subcontracted = true;
    await jobRepo.save(linked);
    return { jobId: linked.id };
  }
}
