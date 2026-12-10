import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { Item } from "../entity/Item";
import {
  freeIssueGrnPrefix,
  getBlankPoGrnReceivedForItem,
  getBlankPoGrnRemainingForItem,
  getFreeIssueGrnReceivedForItem,
  getFreeIssueGrnRemainingForItem,
} from "./freeIssueMaterialService";

export type FreeIssueAllocationEventType =
  | "initial_grn_received"
  | "allocated_to_job"
  | "destroyed"
  | "blank_po_raised"
  | "blank_po_received"
  | "replacement_allocated"
  | "returned_reusable"
  | "no_replacement_required";

export interface FreeIssueAllocationEvent {
  id: string;
  type: FreeIssueAllocationEventType;
  itemId: number;
  itemName: string;
  quantity: number;
  occurredAt: string;
  title: string;
  detail?: string | null;
  grnNumber?: string | null;
  grnId?: number | null;
  poNumber?: string | null;
  poId?: number | null;
}

export interface FreeIssueComponentTracker {
  componentItemId: number;
  componentItemName: string;
  requiredQty: number;
  customerGrnReceived: number;
  customerGrnPoolRemaining: number;
  blankPoGrnRemaining: number;
  blankPoGrnReceived: number;
  allocatedOnJob: number;
  destroyed: number;
  pendingBlankPoQty: number;
  replacementReceivedPending: number;
  events: FreeIssueAllocationEvent[];
}

export interface FreeIssueAllocationTracker {
  jobId: number;
  jobNumber?: string | null;
  customerName?: string | null;
  salesOrderItemId: number;
  components: FreeIssueComponentTracker[];
  timeline: FreeIssueAllocationEvent[];
}

async function resolveMaterialJobId(jobId: number): Promise<number> {
  const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const directCount = await allocRepo.count({ where: { jobId } });
  if (directCount > 0) return jobId;
  const job = await jobRepo.findOne({ where: { id: jobId }, relations: ["item"] });
  if (job?.parentJobId) {
    const parentCount = await allocRepo.count({ where: { jobId: job.parentJobId } });
    if (parentCount > 0) return job.parentJobId;
  }
  return jobId;
}

function iso(d: Date | string | null | undefined): string {
  if (!d) return new Date().toISOString();
  if (d instanceof Date) return d.toISOString();
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? new Date().toISOString() : t.toISOString();
}

function blankPoLinkedJobIds(materialJobId: number, childIds: number[]): number[] {
  return [...new Set([materialJobId, ...childIds])];
}

export async function getFreeIssueAllocationTracker(jobId: number): Promise<FreeIssueAllocationTracker | null> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder"],
  });
  if (!job?.item?.id) return null;

  const isFreeIssue = Boolean(job.item.free_issue || job.sourceType === "free_issue");
  if (!isFreeIssue) return null;

  const materialJobId = await resolveMaterialJobId(jobId);
  const salesOrderItemId = job.item.id;
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  /** GRN-FREE receipts belong to this job row only — not sibling jobs on the same SO line. */
  const trackerJobIds = [...new Set([jobId, materialJobId])];

  const childJobs = await jobRepo.find({
    where: { parentJobId: materialJobId },
    select: ["id"],
  });
  const linkedJobIds = blankPoLinkedJobIds(materialJobId, childJobs.map((c) => c.id));

  const { BOMExplosionService } = require("./bomExplosionService");
  let bomDemand: Array<{ componentItemId: number; componentItem?: { itemName?: string }; totalDemand?: number }> = [];
  try {
    bomDemand = await BOMExplosionService.explodeBOMForJob(materialJobId);
  } catch {
    /* optional */
  }

  const itemRepo = AppDataSource.getRepository(Item);
  const itemIds = new Set<number>(bomDemand.map((d) => Number(d.componentItemId)));
  const allocations = await AppDataSource.getRepository(JobMaterialAllocation).find({
    where: { jobId: materialJobId },
    relations: ["item", "grnItem", "grnItem.goodsReceipt"],
  });

  const destroyLogs = await AppDataSource.getRepository(JobComponentConditionLog).find({
    where: { jobId: materialJobId },
    relations: ["item"],
    order: { createdAt: "ASC" },
  });

  if (itemIds.size === 0) {
    return null;
  }

  const customerGrnOnJobCount = await AppDataSource.manager
    .createQueryBuilder(GoodsReceipt, "gr")
    .where("gr.jobId IN (:...trackerJobIds)", { trackerJobIds })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .getCount();

  const hasDestroyOrBlankPo =
    destroyLogs.length > 0 ||
    (await AppDataSource.getRepository(PurchaseOrder).count({
      where: { salesOrderItemJobId: In(linkedJobIds) },
    })) > 0;

  if (customerGrnOnJobCount === 0 && !hasDestroyOrBlankPo) {
    return null;
  }

  const componentMap = new Map<number, FreeIssueComponentTracker>();

  for (const itemId of itemIds) {
    if (!itemId) continue;
    const bomRow = bomDemand.find((d) => Number(d.componentItemId) === itemId);
    const item = await itemRepo.findOne({ where: { id: itemId } });
    const customerGrnReceived = await getFreeIssueGrnReceivedForItem(
      AppDataSource.manager,
      salesOrderItemId,
      itemId,
      materialJobId,
      trackerJobIds
    );
    const customerGrnPoolRemaining = await getFreeIssueGrnRemainingForItem(
      AppDataSource.manager,
      salesOrderItemId,
      itemId,
      materialJobId,
      trackerJobIds
    );
    const blankPoGrnRemaining = await getBlankPoGrnRemainingForItem(
      AppDataSource.manager,
      materialJobId,
      itemId
    );
    const blankPoGrnReceived = await getBlankPoGrnReceivedForItem(
      AppDataSource.manager,
      materialJobId,
      itemId
    );

    const allocatedOnJob = allocations
      .filter((a) => a.itemId === itemId)
      .reduce((s, a) => s + Number(a.quantityAllocated || 0), 0);
    const destroyed = destroyLogs
      .filter((l) => l.itemId === itemId && l.conditionType === "destroyed")
      .reduce((s, l) => s + Number(l.quantity || 0), 0);
    const pendingBlankPoQty = destroyLogs
      .filter(
        (l) =>
          l.itemId === itemId &&
          l.conditionType === "destroyed" &&
          !l.replacementResolved &&
          !/Blank PO/i.test(l.notes || "")
      )
      .reduce((s, l) => s + Number(l.quantity || 0), 0);

    const requiredQty = Number(bomRow?.totalDemand || allocatedOnJob || destroyed || 1);
    const replacementReceivedPending =
      pendingBlankPoQty > 0 && blankPoGrnRemaining > 0
        ? Math.min(blankPoGrnRemaining, pendingBlankPoQty)
        : 0;

    componentMap.set(itemId, {
      componentItemId: itemId,
      componentItemName: item?.itemName || bomRow?.componentItem?.itemName || `Item #${itemId}`,
      requiredQty,
      customerGrnReceived,
      customerGrnPoolRemaining,
      blankPoGrnRemaining,
      blankPoGrnReceived,
      allocatedOnJob,
      destroyed,
      pendingBlankPoQty,
      replacementReceivedPending,
      events: [],
    });
  }

  const events: FreeIssueAllocationEvent[] = [];

  // Initial customer GRN-FREE receipts
  const grnFreeLines = await AppDataSource.manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .innerJoinAndSelect("gri.goodsReceipt", "gr")
    .where("gri.itemId IN (:...itemIds)", { itemIds: [...itemIds] })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere("gr.jobId IN (:...trackerJobIds)", { trackerJobIds })
    .orderBy("gr.receivedDate", "ASC")
    .addOrderBy("gri.id", "ASC")
    .getMany();

  for (const line of grnFreeLines) {
    const qty = Number(line.acceptedQty || line.receivedQty || 0);
    if (qty <= 0) continue;
    const gr = line.goodsReceipt;
    const itemName = componentMap.get(line.itemId)?.componentItemName || `Item #${line.itemId}`;
    const evt: FreeIssueAllocationEvent = {
      id: `grn-free-${line.id}`,
      type: "initial_grn_received",
      itemId: line.itemId,
      itemName,
      quantity: qty,
      occurredAt: iso(gr?.receivedDate || gr?.createdAt),
      title: "Customer free-issue GRN received",
      detail: `${qty} × ${itemName} logged on ${gr?.grnNumber || "GRN-FREE"}`,
      grnNumber: gr?.grnNumber || null,
      grnId: gr?.id ?? null,
    };
    events.push(evt);
    componentMap.get(line.itemId)?.events.push(evt);
  }

  // Allocations to job — BOM components only, GRN must belong to this job
  for (const alloc of allocations) {
    const qty = Number(alloc.quantityAllocated || 0);
    if (qty <= 0) continue;
    if (!itemIds.has(alloc.itemId)) continue;
    const grn = alloc.grnItem?.goodsReceipt;
    if (!grn?.jobId || !trackerJobIds.includes(Number(grn.jobId))) continue;
    const grnNum = grn.grnNumber || "";
    const isBlankPoGrn = grnNum && !grnNum.startsWith("GRN-FREE");
    const itemName = alloc.item?.itemName || componentMap.get(alloc.itemId)?.componentItemName || `Item #${alloc.itemId}`;
    const evt: FreeIssueAllocationEvent = {
      id: `alloc-${alloc.id}`,
      type: isBlankPoGrn ? "replacement_allocated" : "allocated_to_job",
      itemId: alloc.itemId,
      itemName,
      quantity: qty,
      occurredAt: iso(alloc.createdAt),
      title: isBlankPoGrn ? "Replacement allocated to job" : "Allocated to job",
      detail: isBlankPoGrn
        ? `${qty} × ${itemName} from Blank PO GRN ${grnNum}`
        : `${qty} × ${itemName} from customer GRN ${grnNum || "batch"}`,
      grnNumber: grn?.grnNumber || null,
      grnId: grn?.id ?? null,
    };
    events.push(evt);
    componentMap.get(alloc.itemId)?.events.push(evt);
  }

  // Condition logs (destroyed, reusable, decisions) — BOM components only
  for (const log of destroyLogs) {
    if (!itemIds.has(log.itemId)) continue;
    const itemName = log.item?.itemName || componentMap.get(log.itemId)?.componentItemName || `Item #${log.itemId}`;
    const qty = Number(log.quantity || 0);
    const notes = log.notes || "";

    if (log.conditionType === "reusable") {
      const evt: FreeIssueAllocationEvent = {
        id: `reusable-${log.id}`,
        type: "returned_reusable",
        itemId: log.itemId,
        itemName,
        quantity: qty,
        occurredAt: iso(log.createdAt),
        title: "Returned reusable to customer pool",
        detail: notes,
      };
      events.push(evt);
      componentMap.get(log.itemId)?.events.push(evt);
      continue;
    }

    if (log.conditionType === "destroyed") {
      if (/Replacement not required/i.test(notes)) {
        const evt: FreeIssueAllocationEvent = {
          id: `no-repl-${log.id}`,
          type: "no_replacement_required",
          itemId: log.itemId,
          itemName,
          quantity: qty,
          occurredAt: iso(log.createdAt),
          title: "No replacement required",
          detail: notes.split("\n").pop() || notes,
        };
        events.push(evt);
        componentMap.get(log.itemId)?.events.push(evt);
        continue;
      }

      if (log.replacementResolved && /Replacement allocated/i.test(notes)) {
        const evt: FreeIssueAllocationEvent = {
          id: `repl-alloc-log-${log.id}`,
          type: "replacement_allocated",
          itemId: log.itemId,
          itemName,
          quantity: qty,
          occurredAt: iso(log.createdAt),
          title: "Replacement allocated — operation unlocked",
          detail: notes.split("\n").pop() || notes,
        };
        events.push(evt);
        componentMap.get(log.itemId)?.events.push(evt);
      }

      const evt: FreeIssueAllocationEvent = {
        id: `destroyed-${log.id}`,
        type: "destroyed",
        itemId: log.itemId,
        itemName,
        quantity: qty,
        occurredAt: iso(log.createdAt),
        title: "Material destroyed on job",
        detail: notes.split("\n")[0] || notes,
      };
      events.push(evt);
      componentMap.get(log.itemId)?.events.push(evt);

      const poMatch = notes.match(/Blank PO\s+(PO#[^\s—\n,)]+|PO-[^\s—\n,)]+)/i);
      if (poMatch && /raised|awaiting/i.test(notes)) {
        const poNumber = poMatch[1];
        const po = await AppDataSource.getRepository(PurchaseOrder).findOne({
          where: { poNumber },
          select: ["id", "poNumber", "createdAt"],
        });
        const raisedEvt: FreeIssueAllocationEvent = {
          id: `blank-po-raised-${log.id}`,
          type: "blank_po_raised",
          itemId: log.itemId,
          itemName,
          quantity: qty,
          occurredAt: iso(po?.createdAt || log.createdAt),
          title: "Blank PO raised",
          detail: `Request ${qty} × ${itemName} from customer`,
          poNumber,
          poId: po?.id ?? null,
        };
        events.push(raisedEvt);
        componentMap.get(log.itemId)?.events.push(raisedEvt);
      }

      if (/Blank PO.*received/i.test(notes)) {
        const poMatch2 = notes.match(/Blank PO\s+(PO#[^\s]+|PO-[^\s]+)/i);
        const grnMatch = notes.match(/received on\s+(GRN[^\s—.]+|GRN[^\s]+)/i);
        const receivedEvt: FreeIssueAllocationEvent = {
          id: `blank-po-received-${log.id}`,
          type: "blank_po_received",
          itemId: log.itemId,
          itemName,
          quantity: qty,
          occurredAt: iso(log.createdAt),
          title: "Blank PO replacement received",
          detail: "Awaiting admin allocation to job",
          poNumber: poMatch2?.[1] || null,
          grnNumber: grnMatch?.[1] || null,
        };
        events.push(receivedEvt);
        componentMap.get(log.itemId)?.events.push(receivedEvt);
      }
    }
  }

  // Blank POs linked to job (raised + GRN received)
  const blankPos = await AppDataSource.getRepository(PurchaseOrder).find({
    where: { salesOrderItemJobId: In(linkedJobIds) },
    order: { createdAt: "ASC" },
  });
  const blankPoList = blankPos.filter((p) => p.customerId && !p.vendorId);
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);

  for (const po of blankPoList) {
    const poItems = await poItemRepo.find({
      where: { poId: po.id },
    });
    const grns = await AppDataSource.getRepository(GoodsReceipt).find({
      where: { poId: po.id },
      relations: ["items"],
      order: { receivedDate: "ASC" },
    });

    for (const poi of poItems) {
      const itemId = poi.itemId;
      if (!itemId) continue;
      const qty = Number(poi.orderQuantity || poi.pieces || 0);
      const itemName =
        componentMap.get(itemId)?.componentItemName || poi.itemDescription || `Item #${itemId}`;

      const alreadyRaised = events.some(
        (e) => e.type === "blank_po_raised" && e.poNumber === po.poNumber && e.itemId === itemId
      );
      if (!alreadyRaised && qty > 0) {
        const evt: FreeIssueAllocationEvent = {
          id: `blank-po-created-${po.id}-${itemId}`,
          type: "blank_po_raised",
          itemId,
          itemName,
          quantity: qty,
          occurredAt: iso(po.createdAt),
          title: "Blank PO raised",
          detail: `${po.poNumber || `PO #${po.id}`} — ${qty} × ${itemName}`,
          poNumber: po.poNumber || null,
          poId: po.id,
        };
        events.push(evt);
        componentMap.get(itemId)?.events.push(evt);
      }

      for (const grn of grns) {
        const lines = grn.items?.length
          ? grn.items.filter((l) => l.itemId === itemId)
          : await AppDataSource.getRepository(GoodsReceiptItem).find({
              where: { goodsReceiptId: grn.id, itemId },
            });
        for (const line of lines) {
          const recvQty = Number(line.acceptedQty || line.receivedQty || 0);
          if (recvQty <= 0) continue;
          const alreadyRecv = events.some(
            (e) =>
              e.type === "blank_po_received" &&
              e.grnId === grn.id &&
              e.itemId === itemId
          );
          if (alreadyRecv) continue;
          const evt: FreeIssueAllocationEvent = {
            id: `blank-grn-${line.id}`,
            type: "blank_po_received",
            itemId,
            itemName,
            quantity: recvQty,
            occurredAt: iso(grn.receivedDate || grn.createdAt),
            title: "Blank PO replacement received",
            detail: `${recvQty} × ${itemName} on ${grn.grnNumber} — allocate to unlock job`,
            poNumber: po.poNumber || null,
            poId: po.id,
            grnNumber: grn.grnNumber || null,
            grnId: grn.id,
          };
          events.push(evt);
          componentMap.get(itemId)?.events.push(evt);
        }
      }
    }
  }

  // Sort events per component and globally
  const sortByDate = (a: FreeIssueAllocationEvent, b: FreeIssueAllocationEvent) =>
    new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();

  for (const comp of componentMap.values()) {
    comp.events.sort(sortByDate);
  }
  events.sort(sortByDate);

  const components = [...componentMap.values()].sort((a, b) =>
    a.componentItemName.localeCompare(b.componentItemName)
  );

  return {
    jobId: materialJobId,
    jobNumber: job.job_number,
    customerName: job.item?.salesOrder?.customer_name || null,
    salesOrderItemId,
    components,
    timeline: events,
  };
}
