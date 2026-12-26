import { Request, Response } from "express";
import { Brackets, In, IsNull, Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { Routing } from "../entity/Routing";
import { BOM } from "../entity/BOM";
import { MRPRecalculationService } from "../services/mrpRecalculationService";
import { User } from "../entity/User";
import { NewTaskNotificationService } from "../services/newTaskNotificationService";
import { SubcontractSyncService } from "../services/subcontractSyncService";
import {
  healSubcontractJobIfNeeded,
} from "../services/healSubcontractJobService";
import { logRecordHistory } from "../services/recordHistoryService";
import { assertSalesOrderItemJobCreationAllowed } from "../services/contractSalesOrderGateService";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { RoutingService } from "../services/routingService";
import { JobSnapshotService } from "../services/jobSnapshotService";
import { createTemporaryCatalogItem } from "../services/manualLineCatalogService";
import { stripTemporaryCatalogBoilerplate } from "../shared/temporaryCatalogItemNotes";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Customer } from "../entity/Customer";
import { isAssembliesComponent, MAKE_ITEM_TYPES } from "../constants/inventoryCategories";
import {
  buildFreeIssuePendingNote,
  buildReservedJobNote,
  buildReservedPartialJobNote,
  buildSubcontractCustomerFreeIssuePendingNote,
  buildSubcontractVendorSourcedNote,
  deriveJobSourceType,
} from "../types/jobSourceType";
import { isLineSubcontracted } from "../utils/subcontractFlags";
import { subconJobAudit } from "../services/subconJobAuditLog";
import { resolveSubcontractVendor } from "../utils/resolveSubcontractVendor";
import { lineHasSupportingDocument } from "../utils/lineDocuments";
import {
  isManualSalesOrderItemForJobDoc,
  healStickyTemporaryPricingMode,
  isTemporarySalesOrderItem,
  jobCreationMissingDocumentMessage,
} from "../utils/salesOrderLineClassification";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import {
  buildSchedulingStatusByOpJobId,
  isSchedulingOperationJob,
  shopFloorToneForParentJob,
} from "../shared/resolveProductionJobShopFloorTone";
import {
  buildAssignmentsByOpJobId,
  jobStatusIconKeyForParentJob,
  type JobStatusIconKey,
} from "../shared/resolveJobStatusIconKey";
import { parseFreeIssueComponentIds } from "../services/jobPurchasableMaterialService";

/** Catalog id for FG stock checks: SO line itemId or title match to items.itemName */
async function resolveCatalogItemIdForSalesOrderItem(item: SalesOrderItem | null | undefined): Promise<number | null> {
  if (!item) return null;
  if (item.itemId) return Number(item.itemId);
  if (!item.itemTitle?.trim()) return null;
  const row = await AppDataSource.getRepository(Item).findOne({
    where: { itemName: item.itemTitle },
    select: ["id"],
  });
  return row?.id ?? null;
}

/** FG stock shortcut flags for list/create responses */
async function enrichJobStockFlags(job: SalesOrderItemJob): Promise<{ on_hand?: number; stock_available_for_direct_ship?: boolean }> {
  let onHand: number | undefined;
  let stockAvailable = false;
  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const catalogId = await resolveCatalogItemIdForSalesOrderItem(job.item);
  if (catalogId) {
    const inv = await inventoryRepo.findOne({ where: { itemId: catalogId, locationId: IsNull() } });
    onHand = inv?.quantityOnHand ?? 0;
    const reserved = inv?.quantityReserved ?? 0;
    const available = inv?.quantityAvailable ?? Math.max(0, onHand - reserved);
    const totalOrder = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
    const manufacturingQty = Number(job.ordered_qty ?? 0);
    const subcontracted =
      !!job.is_fully_subcontracted ||
      job.sourceType === "subcontract_full" ||
      !!(job.item as any)?.is_subcontracted;
    const freeIssueLine = !!(job.item as any)?.free_issue;
    stockAvailable =
      totalOrder > 0 &&
      available >= totalOrder &&
      job.status !== "Completed" &&
      !job.dismissed_stock_prompt &&
      manufacturingQty === 0 &&
      !subcontracted &&
      !freeIssueLine;
  }
  return { on_hand: onHand, stock_available_for_direct_ship: stockAvailable };
}

/** Legacy data may have multiple parent jobs per SO line; keep newest by primary key. */
function dedupeNewestParentJobPerSalesOrderLine(jobs: SalesOrderItemJob[]): SalesOrderItemJob[] {
  const byLine = new Map<number, SalesOrderItemJob>();
  for (const j of jobs) {
    const lineId = j.item?.id;
    if (lineId == null) continue;
    const cur = byLine.get(lineId);
    if (!cur || j.id > cur.id) byLine.set(lineId, j);
  }
  return Array.from(byLine.values()).sort((a, b) => b.id - a.id);
}

const formatJobResponse = (
  job: SalesOrderItemJob,
  extra?: {
    on_hand?: number;
    stock_available_for_direct_ship?: boolean;
    hasLinkedPo?: boolean;
    shop_floor_tone?: "running" | "paused" | "completed";
    job_status_icon?: JobStatusIconKey;
  }
) => {
  const item = job.item;
  const totalOrder = Number(item?.quantity ?? job.ordered_qty ?? 0);
  const orderedQtyRaw = Number(job.ordered_qty ?? 0);
  const reserveQty = Number(item?.reserve_qty || 0);
  const jobScopeQty =
    orderedQtyRaw > 0 ? orderedQtyRaw : Math.max(0, totalOrder - reserveQty);
  const lineSubcontracted = item
    ? isLineSubcontracted({
      is_subcontracted: !!item.is_subcontracted,
      pricing_mode: (item as any).pricing_mode,
    })
    : false;
  const sourceType =
    job.sourceType ||
    deriveJobSourceType({
      freeIssue: !!item?.free_issue,
      fulfillmentMode: item?.fulfillment_mode,
      reserveQty,
      soQuantity: totalOrder,
      isFullySubcontracted: !!job.is_fully_subcontracted || lineSubcontracted,
      isLineSubcontracted: lineSubcontracted,
    });
  const warehouseReservedQty =
    reserveQty > 0 && totalOrder > jobScopeQty
      ? Math.min(reserveQty, totalOrder - jobScopeQty)
      : sourceType === "reserved_partial"
        ? reserveQty
        : 0;
  const hasLineQtySplit = warehouseReservedQty > 0 && totalOrder > jobScopeQty;
  const displayOrderedQty = hasLineQtySplit
    ? totalOrder
    : orderedQtyRaw > 0
      ? orderedQtyRaw
      : totalOrder;
  const reservedQtyForJob =
    warehouseReservedQty > 0
      ? warehouseReservedQty
      : sourceType === "reserved"
        ? totalOrder || reserveQty
        : 0;
  const subcontracted = sourceType === "subcontract_full" || !!job.is_fully_subcontracted;
  const incomplete = !String(job.status || "").toLowerCase().includes("complet");
  const needsSubcontractPo = subcontracted && incomplete && !extra?.hasLinkedPo;
  const effectiveStatus = sourceType === "reserved" ? "Completed" : job.status;
  return {
    id: job.id,
    job_number: job.job_number,
    status: effectiveStatus,
    priority: job.priority,
    due_date: job.due_date,
    ordered_qty: job.ordered_qty,
    display_ordered_qty: displayOrderedQty,
    total_order: totalOrder, // Full client order from SO item
    warehouse_reserved_qty: warehouseReservedQty,
    job_scope_qty: jobScopeQty,
    produced_qty: job.produced_qty,
    shipped_qty: job.shipped_qty,
    job_notes: job.job_notes,
    created_at: job.created_at,
    updated_at: job.updated_at,
    // SO line id — required so the jobs panel can hide "Add job" per duplicate catalog line.
    sales_order_item_id: item?.id || null,
    // Legacy alias used by older clients (same as sales_order_item_id, NOT catalog).
    item_id: item?.id || null,
    catalog_item_id: item?.itemId || null,
    item_title: item?.itemTitle || null,
    item_subtitle: item?.itemSubtitle || null,
    is_fully_subcontracted: !!job.is_fully_subcontracted,
    fully_subcontracted_at: job.fully_subcontracted_at,
    parent_job_id: job.parentJobId || null,
    job_type: job.job_type || "Scheduling",
    on_hand: extra?.on_hand,
    stock_available_for_direct_ship: extra?.stock_available_for_direct_ship,
    dismissed_stock_prompt: !!job.dismissed_stock_prompt,
    sourceType,
    subcontractMaterialProvided: job.subcontractMaterialProvided ?? null,
    freeIssueExpectedDate: job.freeIssueExpectedDate ?? item?.free_issue_eta ?? null,
    freeIssueReceivedDate: job.freeIssueReceivedDate ?? null,
    reservedQtyForJob,
    produceQty: Number(job.ordered_qty || 0),
    needsSubcontractPo,
    inventory_reserved_at: job.inventory_reserved_at || null,
    is_blank_so: !!item?.salesOrder?.is_blank_so,
    shop_floor_tone: extra?.shop_floor_tone,
    job_status_icon: extra?.job_status_icon,
  };
};

async function jobIdsWithLinkedPurchaseOrders(
  jobIds: number[],
  salesOrderId?: number | null
): Promise<Set<number>> {
  const linked = new Set<number>();
  if (!jobIds.length) return linked;
  const pos = await AppDataSource.getRepository(PurchaseOrder).find({
    where: { salesOrderItemJobId: In(jobIds) },
    select: ["id", "salesOrderItemJobId", "poType", "notesToVendor"],
  });
  for (const p of pos) {
    const isSub =
      String(p.poType || "").toLowerCase().includes("subcontract") ||
      String(p.notesToVendor || "").toLowerCase().includes("subcontract");
    if (p.salesOrderItemJobId && isSub) linked.add(Number(p.salesOrderItemJobId));
  }
  // Heal older subcontract POs that only have salesOrderId (no job id).
  if (salesOrderId && linked.size < jobIds.length) {
    const soPos = await AppDataSource.getRepository(PurchaseOrder).find({
      where: { salesOrderId: Number(salesOrderId) },
      select: ["id", "salesOrderItemJobId", "poType", "notesToVendor"],
    });
    const orphanSoPos = soPos.filter(
      (p) =>
        !p.salesOrderItemJobId &&
        (String(p.poType || "").toLowerCase().includes("subcontract") ||
          String(p.notesToVendor || "").toLowerCase().includes("subcontract"))
    );
    const uncovered = jobIds.filter((id) => !linked.has(id));
    if (orphanSoPos.length > 0 && uncovered.length === 1) {
      linked.add(uncovered[0]);
    }
  }
  return linked;
}


export const salesOrderItemJobController = {
  async list(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      console.log(`[ItemJob] Listing jobs for item ${itemId}`);
      const allJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
        where: { item: { id: itemId } as any },
        relations: ["item"],
        order: { created_at: "DESC" },
      });
      // Exclude operation sub-jobs - only show Production job or main jobs
      const parents = allJobs.filter((j) => j.parentJobId === null);
      const jobs = dedupeNewestParentJobPerSalesOrderLine(parents);
      for (const job of jobs) {
        try {
          const statusBeforeHeal = job.status;
          const healedFlags = await healSubcontractJobIfNeeded(job);
          if (healedFlags) {
            subconJobAudit("read_path_heal", {
              caller: "salesOrderItemJob.list",
              jobId: job.id,
              itemId: job.item?.id ?? null,
              statusBefore: statusBeforeHeal,
              statusAfter: job.status,
              sourceType: job.sourceType ?? null,
              is_fully_subcontracted: !!job.is_fully_subcontracted,
              reason: "healSubcontractJobIfNeeded",
            });
          }
          const { healSubcontractJobProducedAfterVendorReceipt } = require("../services/healSubcontractDraftPoQuantity");
          const jobPos = await AppDataSource.getRepository(PurchaseOrder).find({ where: { salesOrderItemJobId: job.id } });
          const opsForJob = allJobs.filter((c) => c.id !== job.id && c.item?.id === job.item?.id && c.job_type === "Scheduling" && c.job_notes?.includes("Operation:"));
          const statusBeforeProducedHeal = job.status;
          const producedHealed = await healSubcontractJobProducedAfterVendorReceipt(job, jobPos, opsForJob);
          if (producedHealed) {
            subconJobAudit("read_path_heal", {
              caller: "salesOrderItemJob.list",
              jobId: job.id,
              itemId: job.item?.id ?? null,
              statusBefore: statusBeforeProducedHeal,
              statusAfter: job.status,
              sourceType: job.sourceType ?? null,
              reason: "healSubcontractJobProducedAfterVendorReceipt",
            });
          }
        } catch (healErr: any) {
          console.warn(`[ItemJob] Subcontract heal skipped for job ${job.id}:`, healErr?.message);
        }
      }
      const linkedPoJobIds = await jobIdsWithLinkedPurchaseOrders(jobs.map((j) => j.id));

      const enriched = await Promise.all(jobs.map(async (job) => {
        const extra = await enrichJobStockFlags(job);
        return formatJobResponse(job, {
          ...extra,
          hasLinkedPo: linkedPoJobIds.has(job.id),
        });
      }));
      return res.json({ ok: true, jobs: enriched });
    } catch (err: any) {
      console.error("[ItemJob] Failed to list jobs", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listForOrder(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      console.log(`[ItemJob] Listing jobs for order ${orderId}`);
      const allJobs = await AppDataSource.getRepository(SalesOrderItemJob)
        .createQueryBuilder("job")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("item.salesOrder", "order")
        .where("order.id = :orderId", { orderId })
        .orderBy("job.created_at", "DESC")
        .getMany();
      const parents = allJobs.filter((j) => j.parentJobId === null);
      const jobs = dedupeNewestParentJobPerSalesOrderLine(parents);
      for (const job of jobs) {
        try {
          const statusBeforeHeal = job.status;
          const healedFlags = await healSubcontractJobIfNeeded(job);
          if (healedFlags) {
            subconJobAudit("read_path_heal", {
              caller: "salesOrderItemJob.listForOrder",
              jobId: job.id,
              itemId: job.item?.id ?? null,
              orderId,
              statusBefore: statusBeforeHeal,
              statusAfter: job.status,
              sourceType: job.sourceType ?? null,
              is_fully_subcontracted: !!job.is_fully_subcontracted,
              reason: "healSubcontractJobIfNeeded",
            });
          }
          const { healSubcontractJobProducedAfterVendorReceipt } = require("../services/healSubcontractDraftPoQuantity");
          const jobPos = await AppDataSource.getRepository(PurchaseOrder).find({ where: { salesOrderItemJobId: job.id } });
          const opsForJob = allJobs.filter((c) => c.id !== job.id && c.item?.id === job.item?.id && c.job_type === "Scheduling" && c.job_notes?.includes("Operation:"));
          const statusBeforeProducedHeal = job.status;
          const producedHealed = await healSubcontractJobProducedAfterVendorReceipt(job, jobPos, opsForJob);
          if (producedHealed) {
            subconJobAudit("read_path_heal", {
              caller: "salesOrderItemJob.listForOrder",
              jobId: job.id,
              itemId: job.item?.id ?? null,
              orderId,
              statusBefore: statusBeforeProducedHeal,
              statusAfter: job.status,
              sourceType: job.sourceType ?? null,
              reason: "healSubcontractJobProducedAfterVendorReceipt",
            });
          }
        } catch (healErr: any) {
          console.warn(`[ItemJob] Subcontract heal skipped for job ${job.id}:`, healErr?.message);
        }
      }
      const linkedPoJobIds = await jobIdsWithLinkedPurchaseOrders(jobs.map((j) => j.id), orderId);

      const opIds = allJobs.filter(isSchedulingOperationJob).map((j) => j.id);
      let schedByOpId = new Map<number, string>();
      let assignmentsByOpId = new Map<number, JobScheduleAssignment[]>();
      if (opIds.length > 0) {
        const assignments = await AppDataSource.getRepository(JobScheduleAssignment)
          .createQueryBuilder("a")
          .where("a.job_id IN (:...opIds)", { opIds })
          .getMany();
        schedByOpId = buildSchedulingStatusByOpJobId(assignments);
        assignmentsByOpId = buildAssignmentsByOpJobId(assignments);
      }

      const enriched = await Promise.all(jobs.map(async (job) => {
        const extra = await enrichJobStockFlags(job);
        const shop_floor_tone = shopFloorToneForParentJob(job, allJobs, schedByOpId);
        const job_status_icon = jobStatusIconKeyForParentJob(job, allJobs, assignmentsByOpId);
        return formatJobResponse(job, {
          ...extra,
          hasLinkedPo: linkedPoJobIds.has(job.id),
          shop_floor_tone,
          job_status_icon,
        });
      }));

      return res.json({ ok: true, jobs: enriched });
    } catch (err: any) {
      console.error("[ItemJob] Failed to list jobs for order", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async materializeManualItem(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const lineId = Number(req.params.itemId);
      if (!orderId || !lineId) {
        return res.status(400).json({ ok: false, message: "Invalid sales order or line id." });
      }

      const line = await AppDataSource.getRepository(SalesOrderItem).findOne({
        where: { id: lineId, salesOrder: { id: orderId } },
      });
      if (!line) {
        return res.status(404).json({ ok: false, message: "Sales order line not found." });
      }

      const itemRepo = AppDataSource.getRepository(Item);
      let catalogItem: Item | null = null;
      if (line.itemId) {
        catalogItem = await itemRepo.findOne({ where: { id: line.itemId } });
      }

      const isManual =
        String((line as any).pricing_mode || "").toLowerCase() === "manual" ||
        (!line.itemId && !line.is_subcontracted) ||
        (catalogItem && catalogItem.status === "Draft");
      if (!isManual) {
        return res.status(400).json({
          ok: false,
          message: "Only manual sales order lines can be materialized as temporary catalog items.",
        });
      }

      if (line.itemId) {
        if (catalogItem) {
          let catalogChanged = false;
          if (catalogItem.status === "Draft") {
            catalogItem.status = "Active";
            catalogItem.description = stripTemporaryCatalogBoilerplate(catalogItem.description);
            catalogItem.itemSubtitle = stripTemporaryCatalogBoilerplate(catalogItem.itemSubtitle);
            catalogChanged = true;
          }
          if (
            !line.is_subcontracted &&
            !catalogItem.inventory_category &&
            catalogItem.item_type !== "Make Sell" &&
            catalogItem.item_type !== "Make Only"
          ) {
            catalogItem.item_type = "Make Sell";
            catalogChanged = true;
          }
          if (catalogChanged) {
            await itemRepo.save(catalogItem);
          }
        }
        line.pricing_mode = "manual";
        await AppDataSource.getRepository(SalesOrderItem).save(line);
        return res.json({
          ok: true,
          itemId: line.itemId,
          alreadyLinked: true,
          pricingMode: "manual",
          itemPath: `/app/items/view/${line.itemId}?tab=bom`,
        });
      }

      const catalog = await createTemporaryCatalogItem({
        itemName: line.itemTitle || "Manual item",
        itemSubtitle: line.itemSubtitle,
        perUnitPrice: Number(line.price) || 0,
      });

      if (catalog.status === "Draft") {
        catalog.status = "Active";
        catalog.description = stripTemporaryCatalogBoilerplate(catalog.description);
        catalog.itemSubtitle = stripTemporaryCatalogBoilerplate(catalog.itemSubtitle);
        await AppDataSource.getRepository(Item).save(catalog);
      }

      line.itemId = catalog.id;
      line.pricing_mode = "manual";
      await AppDataSource.getRepository(SalesOrderItem).save(line);

      return res.json({
        ok: true,
        itemId: catalog.id,
        pricingMode: "manual",
        itemPath: `/app/items/view/${catalog.id}?tab=bom`,
      });
    } catch (err: any) {
      console.error("[ItemJob] materializeManualItem failed", err);
      return res.status(500).json({ ok: false, message: err?.message || "Failed to create temporary item." });
    }
  },

  async create(req: Request, res: Response) {
    const createStarted = Date.now();
    const userId = (req as any).userId ?? null;
    try {
      const itemId = Number(req.params.itemId);
      const orderIdParam = Number(req.params.orderId);
      const item = await AppDataSource.getRepository(SalesOrderItem).findOne({
        where: { id: itemId },
        relations: ["salesOrder"],
      });
      if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

      const dueDate = req.body?.due_date || item.production_due_date;
      if (!dueDate || !String(dueDate).trim()) {
        return res.status(400).json({
          ok: false,
          message: `Production due date is required to create a job for "${item.itemTitle || "this item"}". Please set the production due date in Deliverable Timeline first.`,
        });
      }

      const deliveryDue = item.delivery_due_date;
      if (!deliveryDue || !String(deliveryDue).trim()) {
        return res.status(400).json({
          ok: false,
          message: `Delivery due date is required to create a job for "${item.itemTitle || "this item"}". Please set the delivery due date in Deliverable Timeline first.`,
        });
      }

      let catalogItem: Item | null = null;
      if (item.itemId) {
        catalogItem = await AppDataSource.getRepository(Item).findOne({ where: { id: item.itemId } });
      } else if (item.itemTitle) {
        catalogItem = await AppDataSource.getRepository(Item).findOne({ where: { itemName: item.itemTitle } });
      }

      if (catalogItem) {
        (item as any).item = catalogItem;
        if (await healStickyTemporaryPricingMode(item, catalogItem.status)) {
          await AppDataSource.getRepository(SalesOrderItem).save(item);
        }
      }

      const orderedQtyForReserve = Math.max(0, Number(item.quantity || 0));
      const clampedReserveQty = Math.min(
        Math.max(0, Number(item.reserve_qty || 0)),
        orderedQtyForReserve || Number(item.reserve_qty || 0)
      );
      if (clampedReserveQty !== Number(item.reserve_qty || 0)) {
        const priorReserve = item.reserve_qty;
        item.reserve_qty = clampedReserveQty;
        // Do not set fulfillment_mode here — that must come from reserve-stock / warehouse modal only.
        await AppDataSource.getRepository(SalesOrderItem).save(item);
        subconJobAudit("create_job_line_clamp_reserve", {
          orderId: item.salesOrder?.id ?? orderIdParam ?? null,
          itemId,
          priorReserve,
          reserve_qty: item.reserve_qty,
          fulfillment_mode: item.fulfillment_mode ?? null,
          quantity: orderedQtyForReserve,
          is_subcontracted: !!item.is_subcontracted,
          pricing_mode: (item as any).pricing_mode ?? null,
        });
      }

      const isSubcontractedLine = isLineSubcontracted({
        is_subcontracted: !!item.is_subcontracted,
        pricing_mode: (item as any).pricing_mode,
        item_type: catalogItem?.item_type,
      });

      // Full warehouse reserve → instant Completed job only for non-subcontract lines that
      // went through explicit STOCK_RESERVED (reserve-stock API / modal). Subcontract must
      // never use this shortcut; orphan reserve_qty without mode must not complete jobs.
      const isFullyReservedLine =
        !isSubcontractedLine && item.fulfillment_mode === "STOCK_RESERVED";

      // Only clear orphan reserve_qty on subcontract lines (no real fulfillment decision).
      // PARTIAL_STOCK must be kept so remainder (N−K) can be subcontracted / produced.
      const fulfillmentModeUpper = String(item.fulfillment_mode || "").toUpperCase();
      if (
        isSubcontractedLine &&
        Number(item.reserve_qty || 0) > 0 &&
        fulfillmentModeUpper !== "STOCK_RESERVED" &&
        fulfillmentModeUpper !== "PARTIAL_STOCK"
      ) {
        item.reserve_qty = 0;
        item.fulfillment_mode = null;
        await AppDataSource.getRepository(SalesOrderItem).save(item);
        subconJobAudit("create_job_clear_stale_reserve", {
          orderId: item.salesOrder?.id ?? orderIdParam ?? null,
          itemId,
          reason: "subcontract_line_stale_reserve",
        });
      }

      subconJobAudit("create_job_entry", {
        orderId: item.salesOrder?.id ?? orderIdParam ?? null,
        itemId,
        userId,
        is_subcontracted: !!item.is_subcontracted,
        pricing_mode: (item as any).pricing_mode ?? null,
        fulfillment_mode: item.fulfillment_mode ?? null,
        reserve_qty: Number(item.reserve_qty || 0),
        quantity: orderedQtyForReserve,
        production_due_date: item.production_due_date ?? null,
        delivery_due_date: item.delivery_due_date ?? null,
        ship_by_date: item.ship_by_date ?? null,
        isFullyReservedLine,
        isLineSubcontracted: isSubcontractedLine,
        catalog_item_type: catalogItem?.item_type ?? null,
      });

      if (!isFullyReservedLine && isSubcontractedLine) {
        const vendorResolution = await resolveSubcontractVendor(item, undefined, { persist: true });
        const resolvedVendorId = vendorResolution?.vendorId ?? (item.vendor_id ? Number(item.vendor_id) : null);
        if (!resolvedVendorId) {
          return res.status(400).json({
            ok: false,
            message: `Please select a vendor for "${item.itemTitle || "this item"}" before creating a job.`,
          });
        }
      }

      try {
        await assertSalesOrderItemJobCreationAllowed(itemId);
      } catch (gateErr: any) {
        return res.status(gateErr?.status || 422).json({
          ok: false,
          message: gateErr?.message || "Job creation is not allowed for this line.",
        });
      }

      const repo = AppDataSource.getRepository(SalesOrderItemJob);

      if (isFullyReservedLine) {
        subconJobAudit("create_job_branch", {
          orderId: item.salesOrder?.id ?? orderIdParam ?? null,
          itemId,
          branch: "stock_reserved_complete",
          isLineSubcontracted: isSubcontractedLine,
        });
        let existing = await repo.findOne({
          where: { item: { id: itemId } as any, parentJobId: IsNull() },
          relations: ["item"],
          order: { id: "DESC" },
        });

        const noteText = buildReservedJobNote({
          priorAvailable: Number(item.reserve_qty || 0),
          reservedQty: Number(item.quantity || item.reserve_qty || 1),
        });

        if (existing) {
          existing.status = "Completed";
          existing.ordered_qty = 0;
          existing.produced_qty = Number(item.quantity || 1);
          existing.resourcesAllocated = true;
          existing.job_notes = existing.job_notes || noteText;
          existing.sourceType = "reserved";
          existing.inventory_reserved_at = existing.inventory_reserved_at || new Date();
          await repo.save(existing);
          existing.item = item;
          const extra = await enrichJobStockFlags(existing);
          subconJobAudit("create_job_exit", {
            orderId: item.salesOrder?.id ?? orderIdParam ?? null,
            itemId,
            branch: "stock_reserved_complete",
            jobId: existing.id,
            status: existing.status,
            sourceType: existing.sourceType ?? null,
            is_fully_subcontracted: !!existing.is_fully_subcontracted,
            durationMs: Date.now() - createStarted,
            userId,
          });
          return res.json({ ok: true, job: formatJobResponse(existing, extra) });
        } else {
          const completedJob = repo.create({
            item: { id: itemId } as any,
            status: "Completed",
            priority: "Medium",
            due_date: dueDate,
            ordered_qty: 0,
            produced_qty: Number(item.quantity || 1),
            shipped_qty: 0,
            resourcesAllocated: true,
            job_notes: noteText,
            job_type: "Production",
            is_fully_subcontracted: false,
            sourceType: "reserved",
            inventory_reserved_at: new Date(),
          });
          await repo.save(completedJob);
          completedJob.item = item;
          const extra = await enrichJobStockFlags(completedJob);
          subconJobAudit("create_job_exit", {
            orderId: item.salesOrder?.id ?? orderIdParam ?? null,
            itemId,
            branch: "stock_reserved_complete",
            jobId: completedJob.id,
            status: completedJob.status,
            sourceType: completedJob.sourceType ?? null,
            is_fully_subcontracted: !!completedJob.is_fully_subcontracted,
            durationMs: Date.now() - createStarted,
            userId,
          });
          return res.json({ ok: true, job: formatJobResponse(completedJob, extra) });
        }
      }

      const b = req.body || {};
      if (!lineHasSupportingDocument(item)) {
        if (isTemporarySalesOrderItem(item)) {
          return res.status(400).json({
            ok: false,
            code: "LINE_NEEDS_SUPPORTING_DOCUMENT",
            lineKind: "temporary",
            message: jobCreationMissingDocumentMessage(item.itemTitle || "", "temporary"),
          });
        }
        if (isManualSalesOrderItemForJobDoc(item)) {
          return res.status(400).json({
            ok: false,
            code: "LINE_NEEDS_SUPPORTING_DOCUMENT",
            lineKind: "manual",
            message: jobCreationMissingDocumentMessage(item.itemTitle || "", "manual"),
          });
        }
      }

      const isManual =
        String(item.pricing_mode || "").toLowerCase() === "manual" ||
        (!item.itemId && !item.is_subcontracted);

      // Determine job_type: 
      // 1. If explicitly provided, use it
      // 2. If item is linked to catalog and is a Make item, use Production
      // 3. If item has routing operations or BOM components, use Production (even if not Make type)
      let jobType: "Production" | "Scheduling" = b.job_type || "Scheduling";
      let orderedQty = b.ordered_qty;
      if (orderedQty === undefined) {
        const reserveQty = Number(item.reserve_qty || 0);
        if (item.fulfillment_mode === "STOCK_RESERVED") {
          orderedQty = 0;
        } else if (item.fulfillment_mode === "PARTIAL_STOCK" || reserveQty > 0) {
          orderedQty = Math.max(0, Number(item.quantity || 0) - reserveQty);
        } else {
          orderedQty = Number(item.quantity || 0);
        }
      }
      let producedQty = b.produced_qty ?? 0;

      // Try to find catalog item (directly linked or by matching title)
      let catalogItemId: number | null = catalogItem?.id || item.itemId || null;
      if (!catalogItem) {
        if (catalogItemId) {
          const itemRepo = AppDataSource.getRepository(Item);
          catalogItem = await itemRepo.findOne({ where: { id: catalogItemId } });
        } else if (item.itemTitle) {
          const itemRepo = AppDataSource.getRepository(Item);
          catalogItem = await itemRepo.findOne({ where: { itemName: item.itemTitle } });
          if (catalogItem) {
            catalogItemId = catalogItem.id;
          }
        }
      }

      if (!b.job_type && catalogItem) {
        // Classic Make* (as before) + Assemblies Component (dual-listed) → Production
        const isMakeType = (MAKE_ITEM_TYPES as readonly string[]).includes(
          String(catalogItem.item_type || "")
        );
        if (isMakeType || isAssembliesComponent(catalogItem.inventory_category)) {
          jobType = "Production";
          console.log(
            `[ItemJob] Detected Make/Assemblies catalog row (${catalogItem.item_type}/${catalogItem.inventory_category}), setting job_type to Production`
          );
        } else if (catalogItemId) {
          // Check if item has routing operations or BOM components
          // If it has routing/BOM, it should be treated as Production job
          const routingRepo = AppDataSource.getRepository(Routing);
          const bomRepo = AppDataSource.getRepository(BOM);

          try {
            const routingCount = await routingRepo.count({ where: { itemId: catalogItemId } });
            const bomCount = await bomRepo.count({ where: { parentItemId: catalogItemId } });

            if (routingCount > 0 || bomCount > 0) {
              jobType = "Production";
              console.log(`[ItemJob] Item has routing (${routingCount}) or BOM (${bomCount}), setting job_type to Production`);
            }
          } catch (err) {
            console.warn(`[ItemJob] Error checking routing/BOM:`, err);
          }
        }
      }

      // Stock reservation & quantity calculations
      const reserveQty = Number(item.reserve_qty || 0);
      const soQuantity = Number(item.quantity || 0);
      const isFullyReserved = item.fulfillment_mode === "STOCK_RESERVED";
      const isPartiallyReserved = (reserveQty > 0 && reserveQty < soQuantity) || item.fulfillment_mode === "PARTIAL_STOCK";

      let snapshotAvailable = 0;
      if (catalogItemId) {
        try {
          const inventoryRepo = AppDataSource.getRepository(ItemInventory);
          const inventory = await inventoryRepo.findOne({
            where: { itemId: catalogItemId, locationId: IsNull() },
          });
          if (inventory) {
            snapshotAvailable = Number(inventory.quantityAvailable) ?? Math.max(0, Number(inventory.quantityOnHand || 0) - Number(inventory.quantityReserved || 0));
          }
        } catch (invErr: any) {
          console.warn(`[ItemJob] Failed to fetch inventory snapshot:`, invErr.message);
        }
      }

      const isSubcontracted =
        isLineSubcontracted({
          is_subcontracted: !!item.is_subcontracted,
          pricing_mode: (item as any).pricing_mode,
          item_type: catalogItem?.item_type,
        });
      // Heal inconsistent SO lines: pricing_mode "subcon" without is_subcontracted.
      if (isSubcontracted && (!item.is_subcontracted || (item as any).pricing_mode !== "subcon")) {
        try {
          item.is_subcontracted = true;
          (item as any).pricing_mode = "subcon";
          await AppDataSource.getRepository(SalesOrderItem).save(item);
        } catch (healErr: any) {
          console.warn("[ItemJob] Failed to sync subcontract flags on SO line:", healErr?.message);
        }
      }

      if (jobType === "Production") {
        if (isFullyReserved) {
          orderedQty = 0;
          producedQty = 0;
        } else if (isPartiallyReserved) {
          orderedQty = Math.max(0, soQuantity - reserveQty);
          producedQty = b.produced_qty ?? 0;
        } else if (isSubcontracted) {
          orderedQty = orderedQty !== undefined ? orderedQty : soQuantity;
          producedQty = b.produced_qty ?? 0;
        } else if (catalogItemId && orderedQty === undefined) {
          try {
            const inventoryRepo = AppDataSource.getRepository(ItemInventory);
            const inventory = await inventoryRepo.findOne({
              where: { itemId: catalogItemId, locationId: IsNull() },
            });
            const onHand = Number(inventory?.quantityOnHand || 0);
            const shortage = Math.max(0, soQuantity - onHand);
            orderedQty = shortage > 0 ? shortage : 0;
            producedQty = b.produced_qty ?? 0;
          } catch (invErr: any) {
            console.warn(`[ItemJob] Failed to calculate shortage for Production job:`, invErr.message);
          }
        }
      }
      const sourceType = deriveJobSourceType({
        freeIssue: !!item.free_issue,
        fulfillmentMode: item.fulfillment_mode,
        reserveQty,
        soQuantity,
        isFullySubcontracted: isSubcontracted,
        isLineSubcontracted: isSubcontracted,
      });

      const createBranch =
        sourceType === "subcontract_full"
          ? "subcontract_create"
          : sourceType === "reserved"
            ? "manufacture"
            : "manufacture";
      subconJobAudit("create_job_branch", {
        orderId: item.salesOrder?.id ?? orderIdParam ?? null,
        itemId,
        branch: createBranch,
        sourceType,
        isSubcontracted,
        initialStatusWillBe:
          sourceType === "reserved"
            ? "Completed"
            : sourceType === "subcontract_full"
              ? "Subcontracted Work"
              : b.status || "Active",
      });

      const vendorResolution = isSubcontracted
        ? await resolveSubcontractVendor(item, undefined, { persist: true })
        : null;
      const resolvedVendorId =
        vendorResolution?.vendorId ?? (item.vendor_id ? Number(item.vendor_id) : null);

      if (isSubcontracted && !resolvedVendorId) {
        return res.status(400).json({
          ok: false,
          message: `Please select a vendor for "${item.itemTitle || "this item"}" before creating a job.`,
        });
      }

      const produceQty = orderedQty ?? Math.max(0, soQuantity - reserveQty);
      const freeIssueCoverQty = produceQty > 0 ? produceQty : Math.max(0, soQuantity - reserveQty);
      const freeIssueEta = item.free_issue ? item.free_issue_eta || null : null;
      const freeIssueStillPending =
        !!item.free_issue && Number(item.received_qty || 0) < freeIssueCoverQty;

      const initialStatus =
        sourceType === "reserved"
          ? "Completed"
          : sourceType === "free_issue" && freeIssueStillPending
            ? "Waiting for Free Issue Material"
            : sourceType === "subcontract_full" && freeIssueStillPending
              ? "Waiting for Free Issue Material"
              : sourceType === "subcontract_full"
                ? "Subcontracted Work"
                : b.status || "Active";

      let defaultNotes: string | null = null;
      if (sourceType === "reserved") {
        defaultNotes = buildReservedJobNote({
          priorAvailable: snapshotAvailable,
          reservedQty: soQuantity || reserveQty,
        });
      } else if (sourceType === "reserved_partial") {
        defaultNotes = buildReservedPartialJobNote({
          reservedQty: reserveQty,
          produceQty,
          remainderMode: "produce",
        });
      } else if (sourceType === "free_issue") {
        defaultNotes = buildFreeIssuePendingNote(freeIssueEta);
      } else if (sourceType === "subcontract_full" && item.free_issue) {
        defaultNotes = buildSubcontractCustomerFreeIssuePendingNote(freeIssueEta);
        if (reserveQty > 0 && produceQty > 0) {
          defaultNotes = `${buildReservedPartialJobNote({
            reservedQty: reserveQty,
            produceQty,
            remainderMode: "subcontract",
          })}\n\n${defaultNotes}`;
        }
      } else if (sourceType === "subcontract_full") {
        defaultNotes =
          reserveQty > 0 && produceQty > 0
            ? `${buildReservedPartialJobNote({
              reservedQty: reserveQty,
              produceQty,
              remainderMode: "subcontract",
            })}\n\n${buildSubcontractVendorSourcedNote()}`
            : buildSubcontractVendorSourcedNote();
      }

      if (isManual && !catalogItemId) {
        return res.status(409).json({
          ok: false,
          code: "MANUAL_NEEDS_TEMP_ITEM",
          message:
            "This manual line is not in the item catalog yet. Create a temporary item and add BOM and routing first.",
        });
      }

      // Validate that BOM components and Routing operations exist before creating a job
      const validation = await JobSnapshotService.validateBOMAndRoutingForJobCreation(
        catalogItemId,
        isSubcontracted,
        Boolean(item.free_issue),
        isFullyReserved
      );
      if (!validation.ok) {
        return res.status(400).json({
          ok: false,
          code: "NEEDS_BOM_ROUTING",
          message: validation.message,
          catalogItemId: catalogItemId ?? null,
          itemType: catalogItem?.item_type ?? null,
          missingStep: validation.missingStep ?? null,
        });
      }

      const job = repo.create({
        item: { id: itemId } as any,
        status: initialStatus,
        priority: b.priority || null,
        due_date: dueDate,
        ordered_qty: produceQty,
        produced_qty: producedQty,
        shipped_qty: b.shipped_qty ?? 0,
        job_notes: b.job_notes || defaultNotes,
        job_type: jobType,
        is_fully_subcontracted: isSubcontracted,
        fully_subcontracted_at: isSubcontracted ? new Date() : null,
        vendor_id: resolvedVendorId,
        sourceType,
        // Customer free-issue on a subcontract line = material provided (by customer) to the vendor path.
        subcontractMaterialProvided:
          sourceType === "subcontract_full" ? (item.free_issue ? true : false) : null,
        freeIssueExpectedDate: freeIssueEta,
        freeIssueReceivedDate:
          item.free_issue && Number(item.received_qty || 0) > 0
            ? new Date().toISOString().slice(0, 10)
            : null,
        inventory_reserved_at:
          sourceType === "reserved" || (reserveQty > 0 && produceQty > 0)
            ? new Date()
            : null,
        resourcesAllocated: sourceType === "reserved",
      });

      // Capture historical snapshot of BOM and Routing for this job
      if (catalogItemId) {
        await JobSnapshotService.snapshotJobBOMAndRouting(job, catalogItemId);
      }

      await repo.save(job);
      job.item = item;

      if (isSubcontracted) {
        try {
          const {
            ensureFullySubcontractSchedulingForJob,
            syncSubcontractAssignmentStatusFromLinkedPo,
          } = await import("../services/fullySubcontractSchedulingService");
          await ensureFullySubcontractSchedulingForJob(AppDataSource.manager, job.id);
          const statusBeforePoSync = job.status;
          await syncSubcontractAssignmentStatusFromLinkedPo(AppDataSource.manager, job.id);
          const refreshedAfterSync = await repo.findOne({ where: { id: job.id } });
          if (refreshedAfterSync && refreshedAfterSync.status !== statusBeforePoSync) {
            subconJobAudit("read_path_heal", {
              caller: "salesOrderItemJob.create.syncSubcontractAssignmentStatusFromLinkedPo",
              jobId: job.id,
              itemId,
              statusBefore: statusBeforePoSync,
              statusAfter: refreshedAfterSync.status,
              reason: "syncSubcontractAssignmentStatusFromLinkedPo",
            });
          }
        } catch (schedErr: any) {
          console.warn("[ItemJob] Subcontract scheduling card failed:", schedErr?.message || schedErr);
        }
      }

      // Auto-create routing operation sub-jobs for scheduling
      // Reserved (full stock) jobs need no routing; reserved_partial schedules produceQty only.
      // Pending free-issue: defer ops until material is received (unlock path creates + assigns).
      if (
        jobType === "Production" &&
        catalogItemId &&
        !isSubcontracted &&
        sourceType !== "reserved" &&
        !(sourceType === "free_issue" && freeIssueStillPending)
      ) {
        try {
          const hasRouting = await RoutingService.checkRoutingExists(catalogItemId);
          if (hasRouting) {
            const scheduleQty =
              sourceType === "reserved_partial" || sourceType === "free_issue"
                ? produceQty
                : Number(item.quantity || job.ordered_qty || 1);
            await RoutingService.createOperationJobsFromRouting(item.id, scheduleQty, job, {
              forceStatus: sourceType === "free_issue" ? "Active" : undefined,
            });
            console.log(`[ItemJob] Auto-created routing operation sub-jobs for job ${job.id}`);
          }
        } catch (rErr: any) {
          console.warn(`[ItemJob] Failed to auto-create operation sub-jobs:`, rErr.message);
        }
      }

      // Automatically allocate Free Issue material receipts to the newly created job
      // Scope to this SO line / customer — never allocate all historical GRN-FREE batches.
      if (item.free_issue) {
        try {
          const grnItemRepo = AppDataSource.getRepository(GoodsReceiptItem);
          const customerId = Number(item.salesOrder?.customer_id || 0);
          const salesOrderId = Number(item.salesOrder?.id || 0);
          const salesOrderItemId = Number(item.id);

          let customerTag = "";
          if (customerId > 0) {
            const customer = await AppDataSource.getRepository(Customer).findOne({
              where: { id: customerId },
              select: ["id", "freeIssueTag"],
            });
            customerTag = String(customer?.freeIssueTag || "")
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, "");
          }
          // Prefer customer-tagged GRN numbers; without a tag never use global GRN-FREE-%.
          const grnPrefix = customerTag ? `GRN-FREE-${customerTag}-%` : null;

          const siblingJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
            where: { item: { id: salesOrderItemId } },
            select: ["id"],
          });
          const scopedJobIds = [
            ...new Set(
              [job.id, ...siblingJobs.map((j) => Number(j.id))].filter(
                (id) => Number.isFinite(id) && id > 0
              )
            ),
          ];

          const componentIds = parseFreeIssueComponentIds(item.free_issue_components);
          if (item.itemId) componentIds.add(Number(item.itemId));

          const qb = grnItemRepo
            .createQueryBuilder("grnItem")
            .innerJoinAndSelect("grnItem.goodsReceipt", "grn")
            .leftJoin("grn.purchaseOrder", "po")
            .where("grn.grnNumber LIKE :anyFree", { anyFree: "GRN-FREE-%" })
            .andWhere(
              new Brackets((q) => {
                q.where("grn.jobId IN (:...scopedJobIds)", { scopedJobIds });
                if (customerId > 0) {
                  q.orWhere("(grn.jobId IS NULL AND po.customerId = :customerId)", {
                    customerId,
                  });
                }
                if (salesOrderId > 0) {
                  q.orWhere("(grn.jobId IS NULL AND po.salesOrderId = :salesOrderId)", {
                    salesOrderId,
                  });
                }
                // Orphan customer free-issue receipts (no PO) only when tagged to this customer.
                if (grnPrefix) {
                  q.orWhere(
                    "(grn.jobId IS NULL AND grn.poId IS NULL AND grn.grnNumber LIKE :grnPrefix)",
                    { grnPrefix }
                  );
                }
              })
            );

          if (componentIds.size > 0) {
            qb.andWhere("grnItem.itemId IN (:...componentIds)", {
              componentIds: [...componentIds],
            });
          }

          const grnItems = await qb.getMany();

          if (grnItems.length > 0 && item.itemId) {
            const allocationRepo = AppDataSource.getRepository(JobMaterialAllocation);
            let allocatedCount = 0;
            for (const grnItem of grnItems) {
              // Skip batches already allocated to any job (including this one).
              const existing = await allocationRepo.findOne({
                where: { grnItemId: grnItem.id },
              });
              if (existing) continue;
              const qty = Number(grnItem.acceptedQty ?? 0);
              if (qty <= 0) continue;
              const alloc = allocationRepo.create({
                jobId: job.id,
                itemId: Number(grnItem.itemId || item.itemId),
                grnItemId: grnItem.id,
                quantityAllocated: qty,
                originalQuantityAllocated: qty,
              });
              await allocationRepo.save(alloc);
              allocatedCount += 1;
              // Bind orphan free-issue receipts to this job for later scoping.
              if (grnItem.goodsReceipt && !grnItem.goodsReceipt.jobId) {
                grnItem.goodsReceipt.jobId = job.id;
                await AppDataSource.getRepository(GoodsReceipt).save(grnItem.goodsReceipt);
              }
            }
            console.log(
              `[ItemJob] Auto-allocated ${allocatedCount} Free Issue GRN item(s) to job ${job.id} (scoped prefix=${grnPrefix})`
            );
          }
        } catch (allocErr: any) {
          console.warn(`[ItemJob] Failed to auto-allocate Free Issue GRN items:`, allocErr.message);
        }
      }

      try {
        await logRecordHistory({
          recordType: "job",
          recordId: job.id,
          action: "created",
          userId: (req as any).userId || null,
        });
      } catch {
        /* non-critical */
      }

      let stockAvailableForDirectShip = false;
      if (jobType === "Production" && catalogItemId && orderedQty <= 0) {
        try {
          const inv = await AppDataSource.getRepository(ItemInventory).findOne({
            where: { itemId: catalogItemId, locationId: IsNull() },
          });
          const onHand = inv?.quantityOnHand ?? 0;
          const reserved = inv?.quantityReserved ?? 0;
          const available = inv?.quantityAvailable ?? Math.max(0, onHand - reserved);
          const soQty = Number(item.quantity || 0);
          stockAvailableForDirectShip = soQty > 0 && available >= soQty;
        } catch {
          /* ignore */
        }
      }

      console.log(`[ItemJob] Created job ${job.id} for item ${itemId}, type: ${jobType}`);

      // Trigger MRP recalculation (non-blocking)
      try {
        await MRPRecalculationService.recalculateForProductionJob(job.id);
      } catch (err: any) {
        // Silently fail - MRP recalculation is non-critical
        console.warn("[ItemJob] MRP recalculation skipped (non-critical):", err.message);
      }

      // ✅ New Task Created Email Notification — include linkages (Sales Order) and rich description
      try {
        const userId = (req as any).userId || null;
        const creator = userId ? await AppDataSource.getRepository(User).findOne({ where: { id: userId } }) : null;

        const jobLabel = job.job_number || `#${job.id}`;
        const relatedReferences: Array<{ type: string; label: string }> = [
          { type: "Job", label: jobLabel },
        ];

        const jobWithRelations = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
          where: { id: job.id },
          relations: ["item", "item.salesOrder"],
        });

        if (jobWithRelations?.item?.salesOrder?.sales_order_number) {
          relatedReferences.push({
            type: "Sales Order",
            label: jobWithRelations.item.salesOrder.sales_order_number,
          });
        }

        const descParts: string[] = [];
        if (jobWithRelations?.item?.itemTitle) {
          descParts.push(`Part: ${jobWithRelations.item.itemTitle}`);
        }
        if (job.ordered_qty) descParts.push(`Qty Required: ${job.ordered_qty}`);
        if (job.job_type) descParts.push(`Job Type: ${job.job_type}`);
        if (job.job_notes) descParts.push(`Notes: ${job.job_notes}`);

        const richDescription = descParts.length > 0 ? descParts.join(" • ") : "Job Created.";

        const inheritedPriority = job.priority || jobWithRelations?.item?.salesOrder?.priority || "Medium";
        const inheritedStatus = job.status || jobWithRelations?.item?.salesOrder?.status || "Active";

        NewTaskNotificationService.scheduleNewTaskNotification({
          taskTitle: `New Job Created (${jobLabel})`,
          headerTitleLine1: "NEW PRODUCTION JOB",
          headerTitleLine2: "CREATED",
          headerSubtitle: "Summary of new job operation scheduled in MRP system.",
          priority: inheritedPriority,
          department: "Production",
          createdBy: creator?.fullName || "Someone",
          assignedTo: "All Employees",
          dueDate: job.due_date || "N/A",
          status: inheritedStatus,
          description: richDescription,
          relatedReferences,
        });
      } catch (err) {
        console.error("[NewTaskNotification] Error in createJob:", err);
      }

      // ✅ Also trigger sub-job creation for operations if this was a manually created Production job
      // Skip while free-issue material is still pending — receive unlock creates Active ops + assigns.
      if (
        job.job_type === "Production" &&
        !isSubcontracted &&
        !(sourceType === "free_issue" && freeIssueStillPending)
      ) {
        try {
          const { RoutingService } = require("../services/routingService");
          const hasRouting = await RoutingService.checkRoutingExists(catalogItemId);
          if (hasRouting) {
            await RoutingService.createOperationJobsFromRouting(itemId, orderedQty, job, {
              forceStatus: sourceType === "free_issue" ? "Active" : undefined,
            });
          }
        } catch (rErr) {
          console.warn("[ItemJob] Failed to auto-create operations for manual job:", rErr);
        }
      }

      subconJobAudit("create_job_exit", {
        orderId: item.salesOrder?.id ?? orderIdParam ?? null,
        itemId,
        branch: createBranch,
        jobId: job.id,
        status: job.status,
        sourceType: job.sourceType ?? null,
        is_fully_subcontracted: !!job.is_fully_subcontracted,
        durationMs: Date.now() - createStarted,
        userId,
      });

      return res.json({
        ok: true,
        job: formatJobResponse(job, { stock_available_for_direct_ship: stockAvailableForDirectShip }),
      });

    } catch (err: any) {
      console.error("[ItemJob] Failed to create job", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async patch(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await repo.findOne({ where: { id: jobId } });
      if (!job) return res.status(404).json({ ok: false, message: "Job not found" });

      repo.merge(job, req.body || {});
      await repo.save(job);
      console.log(`[ItemJob] Updated job ${jobId}`);

      // Trigger MRP recalculation & SO status sync (non-blocking)
      try {
        await MRPRecalculationService.recalculateForProductionJob(jobId);
        const j = await repo.findOne({ where: { id: jobId }, relations: ["item", "item.salesOrder"] });
        if (j?.item?.salesOrder?.id) {
          const { SalesOrderStatusSyncService } = require("../services/salesOrderStatusSyncService");
          await SalesOrderStatusSyncService.syncOnAllJobsComplete(j.item.salesOrder.id);
        }
      } catch (err: any) {
        console.warn("[ItemJob] MRP/SO sync failed (non-critical):", err.message);
      }

      return res.json({ ok: true, job: formatJobResponse(job) });
    } catch (err: any) {
      console.error("[ItemJob] Failed to update job", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async remove(req: Request, res: Response) {
    const jobId = Number(req.params.jobId);
    if (Number.isFinite(jobId)) {
      const { getDimensionalJobDeleteBlockMessage } = await import(
        "../services/dimensionalInspection/jobDeleteGuard"
      );
      const blockMsg = await getDimensionalJobDeleteBlockMessage(jobId);
      if (blockMsg) {
        return res.status(409).json({ ok: false, message: blockMsg });
      }
    }
    return res.status(400).json({
      ok: false,
      message: "Jobs cannot be deleted from the system.",
    });
  },

  async fullySubcontract(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      const jobId = Number(req.params.jobId);

      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await repo.findOne({
        where: { id: jobId, item: { id: itemId } as any },
        relations: ["item", "item.salesOrder"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      const linkedOrderId = job.item?.salesOrder?.id || null;
      if (!linkedOrderId || linkedOrderId !== orderId) {
        return res.status(400).json({ ok: false, message: "Job does not belong to this sales order" });
      }

      const itemTitle = (job.item?.itemTitle || "").trim() || `Job #${job.id}`;
      const requestedQty = Number(job.item?.quantity || job.ordered_qty || 0);

      job.is_fully_subcontracted = true;
      job.fully_subcontracted_at = job.fully_subcontracted_at || new Date();
      job.ordered_qty = requestedQty;
      if (!job.vendor_id && job.item?.vendor_id) {
        job.vendor_id = Number(job.item.vendor_id);
      }

      const customerFreeIssue = !!job.item?.free_issue;
      job.sourceType = "subcontract_full";
      job.subcontractMaterialProvided = customerFreeIssue || job.subcontractMaterialProvided === true;
      if (customerFreeIssue) {
        job.freeIssueExpectedDate = job.freeIssueExpectedDate || job.item?.free_issue_eta || null;
        if (!job.freeIssueReceivedDate && Number(job.item?.received_qty || 0) <= 0) {
          job.status = "Waiting for Free Issue Material";
        }
      }

      const note = customerFreeIssue
        ? buildSubcontractCustomerFreeIssuePendingNote(job.freeIssueExpectedDate || job.item?.free_issue_eta)
        : buildSubcontractVendorSourcedNote();
      if (!job.job_notes) {
        job.job_notes = note;
      } else if (!job.job_notes.toLowerCase().includes("fully subcontracted") && !job.job_notes.toLowerCase().includes("free issue")) {
        job.job_notes = `${job.job_notes}\n\n${note}`;
      }

      await repo.save(job);
      if (job.vendor_id) {
        const { ensureVendorActive } = require("./vendorController");
        await ensureVendorActive(job.vendor_id);
      }

      try {
        await SubcontractSyncService.syncFromJob(job.id, true, job.vendor_id);
      } catch (syncErr) {
        console.warn("[ItemJob] Subcontract sync after fullySubcontract:", syncErr);
      }

      try {
        const {
          ensureFullySubcontractSchedulingForJob,
          syncSubcontractAssignmentStatusFromLinkedPo,
        } = await import("../services/fullySubcontractSchedulingService");
        await ensureFullySubcontractSchedulingForJob(AppDataSource.manager, job.id);
        await syncSubcontractAssignmentStatusFromLinkedPo(AppDataSource.manager, job.id);
      } catch (schedErr) {
        console.warn("[ItemJob] Subcontract scheduling card after fullySubcontract:", schedErr);
      }

      const poUrl = `/dashboard/index.html?view=purchase-orders/create-purchase-order&job_id=${job.id}&sales_order_id=${linkedOrderId}&fully_subcontract=1&subcontract_item_name=${encodeURIComponent(itemTitle)}&subcontract_qty=${encodeURIComponent(String(requestedQty))}`;

      const refreshed = await repo.findOne({
        where: { id: job.id },
        relations: ["item"],
      });

      return res.json({
        ok: true,
        message: "Job marked as fully subcontracted",
        job: formatJobResponse(refreshed || job),
        po_url: poUrl,
      });
    } catch (err: any) {
      console.error("[ItemJob] Failed to initialize fully subcontract flow", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
