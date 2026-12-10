import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTag } from "../entity/ItemTag";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Routing } from "../entity/Routing";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobComponentAvailabilityService } from "./jobComponentAvailabilityService";
import { TaskTimerService } from "./taskTimerService";
import { getItemCategoryFromTags } from "../utils/itemCategoryUtils";
import { In } from "typeorm";
import { Machine } from "../entity/Machine";
import { isCategoryRoutedOperation } from "../shared/operationDisplayResource";
import {
  formatTravelerOperationPdfLines,
  resolveTravelerOperationMachineDisplay,
} from "../shared/travelerOperationMachineDisplay";
import { pickPrimaryScheduleAssignment } from "../shared/pickPrimaryScheduleAssignment";

export type JobTravelerOperation = {
  sequence: number;
  name: string;
  detail: string;
  notes: string | null;
  setupTimeHms: string;
  laborTimeHms: string;
  setupMinutes: number;
  laborMinutes: number;
  firstOffRequired: boolean;
};

export type JobTravelerResourceGroup = "Materials" | "Tools" | "Other";

export type JobTravelerMaterial = {
  tag: string;
  resourceGroup: JobTravelerResourceGroup;
  itemCode: string;
  title: string;
  description: string;
  inventoryStatus: string;
  totalQty: string;
  perUnitQty: string;
};

function resolveResourceGroup(itemCategory: string | null | undefined): JobTravelerResourceGroup {
  if (itemCategory === "Raw Material") return "Materials";
  if (itemCategory === "Consumable Tool" || itemCategory === "Asset Tool") return "Tools";
  return "Other";
}

const RESOURCE_GROUP_ORDER: Record<JobTravelerResourceGroup, number> = {
  Materials: 0,
  Tools: 1,
  Other: 2,
};

function resolveResourceTag(
  resourceGroup: JobTravelerResourceGroup,
  itemCategory: string | null,
  itemType: string | null
): string {
  if (resourceGroup === "Tools") return "Tool";
  if (resourceGroup === "Materials") return "Buy";
  if (itemCategory === "Raw Material") return "Buy";
  if (String(itemType || "").includes("Buy")) return "Buy";
  if (String(itemType || "").includes("Make")) return "Make";
  return "Other";
}

export type JobTravelerData = {
  jobId: number;
  jobNumber: string;
  salesOrderId: number | null;
  salesOrderNumber: string | null;
  customerName: string;
  customerPo: string;
  linkedPurchaseOrders: string;
  productionDueDate: string;
  priority: string;
  quantity: number;
  quantityUom: string;
  itemCode: string;
  itemTitle: string;
  itemDescription: string;
  itemNote: string;
  /** All BOM / resource components (materials, tools, other) — same as job resource list. */
  materials: JobTravelerMaterial[];
  /** @deprecated Use materials — first entry for backward compatibility */
  material: JobTravelerMaterial | null;
  operations: JobTravelerOperation[];
  qrUrl: string;
  generatedAt: string;
};

/** Strip leading audit timestamps like `[17/07/2026, 13:32:56]` from job notes. */
export function stripTravelerNoteTimestamp(note: string): string {
  if (!note) return "";
  return note.replace(/^\[[^\]]*\]\s*/, "").trim();
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatMinutesToHms(totalMinutes: number): string {
  const m = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00`;
}

function extractOperationName(notes: string | null): string {
  if (!notes) return "Operation";
  const m = notes.match(/Operation:\s*([^(]+)/i);
  return m ? m[1].trim() : notes;
}

function extractSequence(notes: string | null): number {
  if (!notes) return 0;
  const m = notes.match(/Sequence:\s*(\d+)/i);
  return m ? Number(m[1]) : 0;
}

function resolveTravelerFirstOffRequired(
  opJob: SalesOrderItemJob,
  routing: Routing | undefined,
  assignment: JobScheduleAssignment | null | undefined
): boolean {
  if (assignment?.firstOffRequired) return true;
  if (opJob.first_off_required) return true;
  if (routing?.firstOffRequired) return true;
  return false;
}

async function loadFirstActiveMachineNameByCategory(categoryIds: number[]): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  const ids = [...new Set(categoryIds.filter((id) => id > 0))];
  if (!ids.length) return map;
  const machines = await AppDataSource.getRepository(Machine).find({
    where: { workCategoryId: In(ids), isActive: true, status: "active" },
    order: { id: "ASC" },
  });
  for (const m of machines) {
    const catId = m.workCategoryId != null ? Number(m.workCategoryId) : 0;
    if (catId > 0 && !map.has(catId)) map.set(catId, m.name);
  }
  return map;
}

function travelerLinesForOp(
  opJob: SalesOrderItemJob,
  routing: Routing | undefined,
  assignment: JobScheduleAssignment | null | undefined,
  operationName: string,
  firstMachineByCategory: Map<number, string>
): { name: string; detail: string } {
  const categoryId = opJob.machineWorkCategoryId ?? routing?.machineWorkCategoryId ?? null;
  const categoryRouted = isCategoryRoutedOperation({
    categoryId,
    requiredMachineType: opJob.required_machine_type,
    machineType: routing?.machineType,
  });
  const fixedMachineType = categoryRouted
    ? null
    : opJob.required_machine_type ?? routing?.machineType ?? null;
  const machineDisplay = resolveTravelerOperationMachineDisplay({
    schedulingStatus: assignment?.schedulingStatus,
    assignedMachineName: assignment?.machine?.name ?? null,
    fixedMachineType,
    categoryId: categoryId != null ? Number(categoryId) : null,
    firstActiveMachineInCategory:
      categoryId != null ? firstMachineByCategory.get(Number(categoryId)) ?? null : null,
  });
  return formatTravelerOperationPdfLines({ operationName, machineDisplay });
}

function travelerLinesForRoutingRow(
  routing: Routing,
  firstMachineByCategory: Map<number, string>
): { name: string; detail: string } {
  const categoryId = routing.machineWorkCategoryId ?? null;
  const categoryRouted = isCategoryRoutedOperation({
    categoryId,
    machineType: routing.machineType,
  });
  const fixedMachineType = categoryRouted ? null : routing.machineType ?? null;
  const machineDisplay = resolveTravelerOperationMachineDisplay({
    schedulingStatus: "pending",
    assignedMachineName: null,
    fixedMachineType,
    categoryId: categoryId != null ? Number(categoryId) : null,
    firstActiveMachineInCategory:
      categoryId != null ? firstMachineByCategory.get(Number(categoryId)) ?? null : null,
  });
  return formatTravelerOperationPdfLines({
    operationName: routing.operationName,
    machineDisplay,
  });
}

async function getActualSetupMinutes(
  assignment: JobScheduleAssignment | null | undefined
): Promise<number> {
  if (!assignment) return 0;

  if (assignment.schedulingStatus === "completed") {
    if (assignment.actualSetupStartTime && assignment.actualStartTime) {
      const start = new Date(assignment.actualSetupStartTime).getTime();
      const runStart = new Date(assignment.actualStartTime).getTime();
      return Math.max(0, Math.round((runStart - start) / 60000));
    }
    return 0;
  }

  if (["running", "paused", "setup_ready", "setup_pending"].includes(assignment.schedulingStatus)) {
    try {
      const timer = await TaskTimerService.getTaskTimerInfo(assignment.id);
      return Math.floor((timer.setup_elapsed_seconds ?? 0) / 60);
    } catch {
      return 0;
    }
  }

  return 0;
}

async function getActualLaborMinutes(
  assignment: JobScheduleAssignment | null | undefined
): Promise<number> {
  if (!assignment) return 0;

  if (assignment.schedulingStatus === "completed") {
    if (assignment.actualRuntimeMinutes != null) {
      return assignment.actualRuntimeMinutes;
    }
    if (assignment.actualStartTime && assignment.actualEndTime) {
      const start = new Date(
        assignment.actualSetupStartTime || assignment.actualStartTime
      ).getTime();
      const end = assignment.actualEndTime.getTime();
      const totalMin = Math.max(0, Math.round((end - start) / 60000));
      const pauseMin = assignment.totalPauseDurationMinutes ?? 0;
      const setupMin = assignment.setupTimeMinutes ?? 0;
      return Math.max(0, totalMin - pauseMin - setupMin);
    }
    return 0;
  }

  if (["running", "paused", "setup_ready", "setup_pending"].includes(assignment.schedulingStatus)) {
    try {
      const timer = await TaskTimerService.getTaskTimerInfo(assignment.id);
      return Math.floor((timer.runtime_elapsed_seconds ?? 0) / 60);
    } catch {
      return 0;
    }
  }

  return 0;
}

/** Traveler times: show actual elapsed when recorded; otherwise job estimates (setup/runtime on op card). */
async function resolveOperationTimes(
  assignment: JobScheduleAssignment | null | undefined,
  plannedSetup: number,
  plannedLabor: number
): Promise<{ setupMinutes: number; laborMinutes: number }> {
  const plannedSetupMin = Math.max(0, Number(plannedSetup) || 0);
  const plannedLaborMin = Math.max(0, Number(plannedLabor) || 0);

  const actualSetup = await getActualSetupMinutes(assignment);
  const actualLabor = await getActualLaborMinutes(assignment);

  const setupMinutes = actualSetup > 0 ? actualSetup : plannedSetupMin;

  let laborMinutes = plannedLaborMin;
  if (actualLabor > 0) {
    const plausible =
      plannedLaborMin <= 0 || actualLabor <= Math.max(plannedLaborMin * 4, plannedLaborMin + 180);
    laborMinutes = plausible ? actualLabor : plannedLaborMin;
  }

  return { setupMinutes, laborMinutes };
}

export async function buildJobTravelerData(
  jobId: number,
  publicBaseUrl?: string
): Promise<JobTravelerData | null> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder", "item.salesOrder.customer", "allocations"],
  });

  if (!job) return null;

  let catalogItemId: number | null = job.item?.itemId ?? null;
  if (!catalogItemId && job.item?.itemTitle) {
    const match = await AppDataSource.getRepository(Item).findOne({
      where: { itemName: job.item.itemTitle },
    });
    catalogItemId = match?.id ?? null;
  }

  const catalogItem = catalogItemId
    ? await AppDataSource.getRepository(Item).findOne({ where: { id: catalogItemId } })
    : null;

  const customerPoFromSo = job.item?.salesOrder?.customer_po || "";
  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const soId = job.item?.salesOrder?.id;
  // NOTE: traveler should not depend on optional PO columns (e.g. currency_code).
  // Select only what we need to avoid runtime failures on partially-migrated DBs.
  const qb = poRepo.createQueryBuilder("po").select(["po.id", "po.poNumber"]).orderBy("po.id", "DESC");
  qb.where("po.salesOrderItemJobId = :jobId", { jobId });
  if (soId) qb.orWhere("po.salesOrderId = :soId", { soId });
  const pos = await qb.getMany();
  const poNums = [...new Set(pos.map((p: any) => p.poNumber).filter(Boolean))];
  const customerPo =
    customerPoFromSo || (poNums.length ? poNums.join(", ") : "—");

  const productionJobId =
    job.job_type === "Production"
      ? job.id
      : await (async () => {
          if (!job.item?.id) return null;
          const all = await jobRepo.find({
            where: { item: { id: job.item.id } },
          });
          return all.find((j) => j.job_type === "Production")?.id ?? jobId;
        })();

  const targetJob =
    job.job_type === "Production"
      ? job
      : await jobRepo.findOne({
          where: { id: productionJobId! },
          relations: ["item"],
        });

  let operations: JobTravelerOperation[] = [];
  const routingRepo = AppDataSource.getRepository(Routing);
  const snapOps = (targetJob?.routingSnapshot || job.routingSnapshot) as any[] | null;
  const routingList = Array.isArray(snapOps) && snapOps.length > 0
    ? snapOps
    : (catalogItemId
      ? await routingRepo.find({
          where: { itemId: catalogItemId },
          order: { operationSequence: "ASC" },
        })
      : []);
  const routingBySeq = new Map(routingList.map((r: any) => [r.operationSequence, r]));

  if (targetJob?.item?.id) {
    const allJobsForItem = await jobRepo
      .createQueryBuilder("j")
      .where("j.sales_order_item_id = :itemId", { itemId: targetJob.item.id })
      .orderBy("j.created_at", "ASC")
      .getMany();

    const operationJobs = allJobsForItem.filter(
      (j) =>
        j.id !== targetJob.id &&
        j.job_type === "Scheduling" &&
        j.job_notes?.includes("Operation:")
    );

    if (operationJobs.length > 0) {
      const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const opIds = operationJobs.map((o) => o.id);
      const assignmentRows = await assignRepo.find({
        where: { job: { id: In(opIds) } },
        relations: ["job", "machine"],
      });
      const assignmentByOpId = new Map<number, JobScheduleAssignment>();
      const byOpId = new Map<number, JobScheduleAssignment[]>();
      for (const a of assignmentRows) {
        const jobId = a.jobId ?? a.job?.id;
        if (!jobId) continue;
        const list = byOpId.get(jobId) || [];
        list.push(a);
        byOpId.set(jobId, list);
      }
      for (const [opId, list] of byOpId) {
        const primary = pickPrimaryScheduleAssignment(list);
        if (primary) assignmentByOpId.set(opId, primary);
      }

      const categoryIds = [
        ...new Set(
          operationJobs
            .flatMap((o) => [o.machineWorkCategoryId, routingBySeq.get(extractSequence(o.job_notes))?.machineWorkCategoryId])
            .filter((id): id is number => id != null && Number(id) > 0)
            .map((id) => Number(id))
        ),
      ];
      const firstMachineByCategory = await loadFirstActiveMachineNameByCategory(categoryIds);

      for (const opJob of operationJobs.sort(
        (a, b) => extractSequence(a.job_notes) - extractSequence(b.job_notes)
      )) {
        const seq = extractSequence(opJob.job_notes) || operations.length + 1;
        const name = extractOperationName(opJob.job_notes);
        const routing = routingBySeq.get(seq);
        const assignment = assignmentByOpId.get(opJob.id);
        const plannedSetup =
          opJob.estimated_setup_time_minutes ?? routing?.setupTimeMinutes ?? 0;
        const plannedLabor = opJob.estimated_runtime_minutes ?? 0;
        const { setupMinutes, laborMinutes } = await resolveOperationTimes(
          assignment,
          plannedSetup,
          plannedLabor
        );
        const lines = travelerLinesForOp(
          opJob,
          routing,
          assignment,
          name,
          firstMachineByCategory
        );
        operations.push({
          sequence: seq * 10,
          name: lines.name,
          detail: lines.detail,
          notes: routing?.notes || null,
          setupMinutes,
          laborMinutes,
          setupTimeHms: formatMinutesToHms(setupMinutes),
          laborTimeHms: formatMinutesToHms(laborMinutes),
          firstOffRequired: resolveTravelerFirstOffRequired(opJob, routing, assignment),
        });
      }
    } else if (routingList.length > 0) {
      const qty = Number(targetJob?.ordered_qty || job.ordered_qty || targetJob?.item?.quantity || job.item?.quantity || 1);
      const routingCategoryIds = routingList
        .map((r: Routing) => Number(r.machineWorkCategoryId))
        .filter((id) => id > 0);
      const firstMachineByCategory = await loadFirstActiveMachineNameByCategory(routingCategoryIds);
      for (const r of routingList) {
        const plannedSetup = r.setupTimeMinutes ?? 0;
        const plannedLabor = Math.round(Number(r.runtimePerUnitMinutes) * qty);
        const lines = travelerLinesForRoutingRow(r, firstMachineByCategory);
        operations.push({
          sequence: r.operationSequence * 10,
          name: lines.name,
          detail: lines.detail,
          notes: r.notes,
          setupMinutes: plannedSetup,
          laborMinutes: plannedLabor,
          setupTimeHms: formatMinutesToHms(plannedSetup),
          laborTimeHms: formatMinutesToHms(plannedLabor),
          firstOffRequired: Boolean(r.firstOffRequired),
        });
      }
    }
  } else if (job.job_notes?.includes("Operation:")) {
    const seq = extractSequence(job.job_notes) || 1;
    const name = extractOperationName(job.job_notes);
    const routing = routingBySeq.get(seq);
    const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const allAssign = await assignRepo.find({
      where: { job: { id: job.id } },
      relations: ["job", "machine"],
    });
    const assignment = pickPrimaryScheduleAssignment(allAssign);
    const categoryId = job.machineWorkCategoryId ?? routing?.machineWorkCategoryId ?? null;
    const firstMachineByCategory = await loadFirstActiveMachineNameByCategory(
      categoryId != null ? [Number(categoryId)] : []
    );
    const lines = travelerLinesForOp(
      job,
      routing,
      assignment?.schedulingStatus === "cancelled" ? null : assignment,
      name,
      firstMachineByCategory
    );
    const plannedSetup =
      job.estimated_setup_time_minutes ?? routing?.setupTimeMinutes ?? 0;
    const plannedLabor = job.estimated_runtime_minutes ?? 0;
    const { setupMinutes, laborMinutes } = await resolveOperationTimes(
      assignment?.schedulingStatus === "cancelled" ? null : assignment,
      plannedSetup,
      plannedLabor
    );
    operations.push({
      sequence: seq * 10,
      name: lines.name,
      detail: lines.detail,
      notes: routing?.notes || null,
      setupMinutes,
      laborMinutes,
      setupTimeHms: formatMinutesToHms(setupMinutes),
      laborTimeHms: formatMinutesToHms(laborMinutes),
      firstOffRequired: resolveTravelerFirstOffRequired(
        job,
        routing,
        assignment?.schedulingStatus === "cancelled" ? null : assignment
      ),
    });
  }

  const materials: JobTravelerMaterial[] = [];
  try {
    const availability = await JobComponentAvailabilityService.checkComponentAvailability(
      productionJobId || jobId
    );
    type CompRow = (typeof availability.components)[number] & {
      itemCategory?: string | null;
    };
    const components = [...(availability.components || [])] as CompRow[];
    components.sort((a, b) => {
      const ga = RESOURCE_GROUP_ORDER[resolveResourceGroup(a.itemCategory)];
      const gb = RESOURCE_GROUP_ORDER[resolveResourceGroup(b.itemCategory)];
      return ga - gb || a.componentItemName.localeCompare(b.componentItemName);
    });

    if (components.length > 0) {
      const componentItemIds = components.map((c) => c.componentItemId);
      const itemRepo = AppDataSource.getRepository(Item);
      const compItems = await itemRepo.find({ where: { id: In(componentItemIds) } });
      const itemById = new Map(compItems.map((i) => [i.id, i]));

      const allTags = await AppDataSource.getRepository(ItemTag).find({
        where: { itemId: In(componentItemIds) },
      });
      const tagsByItemId = new Map<number, string[]>();
      for (const t of allTags) {
        const arr = tagsByItemId.get(t.itemId) || [];
        if (t.tagName) arr.push(t.tagName);
        tagsByItemId.set(t.itemId, arr);
      }

      const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
      const matJobId = productionJobId || jobId;
      const orderQty = Number(targetJob?.ordered_qty || job.ordered_qty || targetJob?.item?.quantity || job.item?.quantity || 1);

      const allMatAlloc = (await AppDataSource.manager.find(JobMaterialAllocation, {
        where: { jobId: matJobId, itemId: In(componentItemIds) },
      })) as Array<{ itemId: number; quantityAllocated?: number }>;
      const allocatedByItemId = new Map<number, number>();
      for (const row of allMatAlloc) {
        const id = Number(row.itemId);
        allocatedByItemId.set(
          id,
          (allocatedByItemId.get(id) || 0) + Number(row.quantityAllocated || 0)
        );
      }

      const invRows = await AppDataSource.getRepository(ItemInventory).find({
        where: { itemId: In(componentItemIds) },
      });
      const onHandByItemId = new Map(invRows.map((inv) => [inv.itemId, inv.quantityOnHand ?? 0]));

      for (const materialComp of components) {
        const compItem = itemById.get(materialComp.componentItemId);
        const tags = tagsByItemId.get(materialComp.componentItemId) || [];
        const category = getItemCategoryFromTags(tags);
        const itemCategory =
          materialComp.itemCategory ?? category ?? null;
        const resourceGroup = resolveResourceGroup(itemCategory);
        const itemType = compItem?.item_type || null;
        const tag = resolveResourceTag(resourceGroup, itemCategory, itemType);

        const allocatedQty = allocatedByItemId.get(materialComp.componentItemId) || 0;
        const onHand = onHandByItemId.get(materialComp.componentItemId) ?? 0;
        const reqQty = materialComp.requiredQuantity;
        const perUnit = orderQty > 0 ? reqQty / orderQty : reqQty;
        const uom = materialComp.unitOfMeasure || catalogItem?.unit_of_measure || "Pieces";

        let inventoryStatus = "Not Assigned";
        if (allocatedQty >= reqQty) inventoryStatus = "Assigned";
        else if (onHand >= reqQty) inventoryStatus = "In stock";

        const matTitle = compItem?.itemName || materialComp.componentItemName;
        const matDesc = (compItem?.description || "").trim();
        materials.push({
          tag,
          resourceGroup,
          itemCode: compItem?.itemId || `ITEM-${materialComp.componentItemId}`,
          title: matTitle,
          description:
            matDesc && matDesc.toLowerCase() !== matTitle.toLowerCase() ? matDesc : "",
          inventoryStatus,
          totalQty: `${reqQty.toFixed(2)} ${uom}`,
          perUnitQty: `${perUnit.toFixed(2)} ${uom}/Unit`,
        });
      }
    }
  } catch {
    /* no materials */
  }

  const priority =
    job.scheduling_priority ||
    job.item?.salesOrder?.priority ||
    job.priority ||
    "—";

  const noteSourceJob =
    targetJob?.job_type === "Production"
      ? targetJob
      : job.job_type === "Production"
        ? job
        : targetJob ?? job;
  const rawJobNotes = (noteSourceJob?.job_notes || job.job_notes || "").trim();
  const itemNote =
    rawJobNotes && !rawJobNotes.includes("Operation:")
      ? stripTravelerNoteTimestamp(rawJobNotes)
      : "";

  const hostBase = (publicBaseUrl || process.env.PUBLIC_APP_URL || "https://ampracore.com").replace(
    /\/$/,
    ""
  );

  return {
    jobId: job.id,
    jobNumber: job.job_number || String(job.id),
    salesOrderId: job.item?.salesOrder?.id ?? null,
    salesOrderNumber: job.item?.salesOrder?.sales_order_number ?? null,
    customerName:
      job.item?.salesOrder?.customer_name ||
      job.item?.salesOrder?.customer?.customerName ||
      "—",
    customerPo,
    linkedPurchaseOrders: poNums.length ? poNums.join(", ") : "—",
    productionDueDate: formatDate(job.due_date || job.item?.production_due_date),
    priority: String(priority),
    quantity: Number(job.ordered_qty || job.item?.quantity || targetJob?.ordered_qty || targetJob?.item?.quantity || 0),
    quantityUom: catalogItem?.unit_of_measure || "Pieces",
    itemCode: catalogItem?.itemId || job.item?.itemTitle || "—",
    itemTitle: catalogItem?.itemName || job.item?.itemTitle || catalogItem?.itemId || "—",
    itemDescription:
      (catalogItem?.description || "").trim() ||
      (job.item?.itemSubtitle || "").trim() ||
      "",
    itemNote,
    materials,
    material: materials[0] ?? null,
    operations,
    qrUrl: `${hostBase}/app/jobs/edit/${jobId}`,
    generatedAt: new Date().toISOString(),
  };
}
