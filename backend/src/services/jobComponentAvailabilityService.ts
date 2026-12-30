import { AppDataSource } from "../config/data-source";
import { In, IsNull } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTag } from "../entity/ItemTag";
import { BOMExplosionService } from "./bomExplosionService";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { getItemCategoryFromTags } from "../utils/itemCategoryUtils";
import {
  getFreeIssueMaterialLines,
  parseFreeIssueComponentIds,
} from "./jobPurchasableMaterialService";
import { warehouseOnHandAllowedForJob } from "./jobMaterialAllocationPolicy";
import { isBlankPurchaseOrder } from "./freeIssueMaterialService";
import { getCumulativeReceivedByPoItem } from "./poReceivingTotals.service";
import { Item } from "../entity/Item";
import { enrichCatalogDisplayNames } from "../utils/catalogItemDisplayNames";
import { resolveJobCatalogItemId } from "../utils/resolveJobCatalogItemId";

/**
 * Still-assignable warehouse stock for a catalog item on a job:
 * allowed unbatched on-hand + non–free-issue GRN remaining
 * (shared warehouse OR linked to this job). Same pool as allocation-options / FIFO.
 */
async function sumWarehouseStockQty(
  manager: any,
  itemId: number,
  includeUnbatched: boolean,
  jobId?: number
): Promise<number> {
  const { InventoryService } = require("./InventoryService");
  const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
  let unbatched = 0;
  if (includeUnbatched) {
    unbatched = await InventoryService.getUnbatchedOnHandQty(manager, itemId);
  }
  const qb = manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .select("SUM(gri.remainingQty)", "sum")
    .innerJoin("gri.goodsReceipt", "gr")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("(gr.grnNumber IS NULL OR gr.grnNumber NOT LIKE 'GRN-FREE-%')");
  if (jobId != null && Number(jobId) > 0) {
    qb.andWhere("(gr.jobId IS NULL OR gr.jobId = :jobId)", { jobId: Number(jobId) });
  }
  const grnSumResult = await qb.getRawOne();
  const grnRemaining = Math.max(0, Number(grnSumResult?.sum || 0));
  return Math.max(0, Number(unbatched || 0) + grnRemaining);
}

/**
 * Service to check component availability for jobs
 * Determines if all BOM components are in stock for a given job
 */
export class JobComponentAvailabilityService {
  /**
   * Check component availability for a job
   * Returns detailed breakdown of each component's availability
   */
  static async checkComponentAvailability(jobId: number): Promise<{
    allComponentsAvailable: boolean;
    components: Array<{
      componentItemId: number;
      componentItemName: string;
      requiredQuantity: number;
      availableQuantity: number;
      shortage: number;
      isAvailable: boolean;
      unitOfMeasure: string | null;
      componentPrice?: number; // Price per unit for cost calculation
      itemImage?: string | null;
      allocatedQuantity?: number;
      isAllocated?: boolean;
    }>;
    jobId: number;
    isResourcesAllocated?: boolean;
  }> {
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const inventoryRepo = AppDataSource.getRepository(ItemInventory);

      // Get job with item relation
      const job = await jobRepo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });

      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      // Partial reserve (part from stock, rest made) still needs its BOM for the remainder.
      // Its note ("N units reserved from warehouse. M units to be produced…") must not be read
      // as a full stock reservation, or the BOM shows the whole order as already allocated.
      const isPartialReserve =
        job.sourceType === "reserved_partial" ||
        (String((job.item as any)?.fulfillment_mode || "").toUpperCase() === "PARTIAL_STOCK" &&
          Number(job.ordered_qty || 0) > 0);
      const isStockReserved =
        !isPartialReserve &&
        (job.sourceType === "reserved" ||
          String((job.item as any)?.fulfillment_mode || "").toUpperCase() === "STOCK_RESERVED" ||
          String(job.job_notes || "").includes("allocated from warehouse stock") ||
          String(job.job_notes || "").includes("Job completed — reserved from warehouse") ||
          String(job.job_notes || "").includes("Fulfilled using Warehouse Stock"));

      if (isStockReserved) {
        let reservedCatalogItemId = await resolveJobCatalogItemId(job, jobId);
        if (!reservedCatalogItemId && job.item?.itemTitle) {
          const itemRepo = AppDataSource.getRepository(Item);
          const matched = await itemRepo.findOne({
            where: [
              { itemName: job.item.itemTitle },
              { itemId: job.item.itemTitle },
              { itemSubtitle: job.item.itemTitle },
            ],
            select: ["id"],
          });
          if (matched) reservedCatalogItemId = matched.id;
        }

        const reservedOrderQty = Math.max(
          1,
          Number(job.item?.quantity || job.item?.reserve_qty || job.ordered_qty || 1)
        );
        const itemRepo = AppDataSource.getRepository(Item);
        let reservedDemand: Array<{
          componentItemId: number;
          componentItem: Item | null;
          totalDemand: number;
          unitOfMeasure: string | null;
        }> = [];

        if (Array.isArray(job.bomSnapshot) && job.bomSnapshot.length > 0) {
          const snapIds = job.bomSnapshot
            .map((b: any) => Number(b.componentItemId))
            .filter((id) => Number.isFinite(id) && id > 0);
          const snapItems = snapIds.length
            ? await itemRepo.find({ where: { id: In(snapIds) } })
            : [];
          const snapById = new Map(snapItems.map((row) => [row.id, row]));
          reservedDemand = job.bomSnapshot
            .map((b: any) => {
              const cid = Number(b.componentItemId);
              if (!Number.isFinite(cid) || cid <= 0) return null;
              const qtyPerUnit = Number(b.quantityPerUnit ?? b.quantity ?? 0);
              const totalDemand = qtyPerUnit > 0 ? qtyPerUnit * reservedOrderQty : 0;
              return {
                componentItemId: cid,
                componentItem: snapById.get(cid) || null,
                totalDemand,
                unitOfMeasure: b.unitOfMeasure || snapById.get(cid)?.unit_of_measure || null,
              };
            })
            .filter((row): row is NonNullable<typeof row> => row != null && row.totalDemand > 0);
        } else if (reservedCatalogItemId) {
          const exploded = await BOMExplosionService.explodeBOMForItem(
            reservedCatalogItemId,
            reservedOrderQty
          );
          reservedDemand = exploded.map((d) => ({
            componentItemId: d.componentItemId,
            componentItem: d.componentItem || null,
            totalDemand: Number(d.totalDemand || 0),
            unitOfMeasure: d.unitOfMeasure || d.componentItem?.unit_of_measure || null,
          }));
        }

        if (reservedDemand.length === 0) {
          return {
            allComponentsAvailable: true,
            components: [],
            jobId,
            isResourcesAllocated: true,
          };
        }

        const reservedCompIds = reservedDemand.map((d) => d.componentItemId);
        const reservedCatalogRows = reservedDemand
          .map((d) => d.componentItem)
          .filter((row): row is Item => row != null);
        const reservedDisplayNameById = await enrichCatalogDisplayNames(itemRepo, reservedCatalogRows);
        const tagRepo = AppDataSource.getRepository(ItemTag);
        const reservedTags = await tagRepo.find({
          where: { itemId: In(reservedCompIds) },
          select: ["itemId", "tagName"],
        });
        const reservedTagsByItemId = new Map<number, string[]>();
        for (const t of reservedTags) {
          const arr = reservedTagsByItemId.get(t.itemId) || [];
          if (t.tagName) arr.push(t.tagName);
          reservedTagsByItemId.set(t.itemId, arr);
        }

        const reservedComponents = reservedDemand.map((d) => {
          const reqQty = Number(d.totalDemand || 0);
          return {
            componentItemId: d.componentItemId,
            componentItemName:
              reservedDisplayNameById.get(d.componentItemId) ||
              d.componentItem?.itemName ||
              `Item #${d.componentItemId}`,
            requiredQuantity: reqQty,
            availableQuantity: reqQty,
            allocatedQuantity: reqQty,
            isAllocated: true,
            shortage: 0,
            isAvailable: true,
            unitOfMeasure: d.unitOfMeasure,
            componentPrice:
              Number(d.componentItem?.perUnitPrice ?? d.componentItem?.default_unit_price ?? 0) || 0,
            incomingQuantity: 0,
            itemCategory: getItemCategoryFromTags(reservedTagsByItemId.get(d.componentItemId) || []) || null,
            inventoryCategory: d.componentItem?.inventory_category
              ? String(d.componentItem.inventory_category).trim()
              : null,
            parentItemId: d.componentItem?.parentItemId ?? null,
            itemImage: d.componentItem?.itemImage || null,
            warehouseAvailableQty: reqQty,
            availabilitySource: "warehouse" as const,
          };
        });

        return {
          allComponentsAvailable: true,
          components: reservedComponents,
          jobId,
          isResourcesAllocated: true,
        };
      }

      let catalogItemId = await resolveJobCatalogItemId(job, jobId);
      if (!catalogItemId && job.item?.itemTitle) {
        const itemRepo = AppDataSource.getRepository(require("../entity/Item").Item);
        const matched = await itemRepo.findOne({
          where: [
            { itemName: job.item.itemTitle },
            { itemId: job.item.itemTitle },
            { itemSubtitle: job.item.itemTitle },
          ],
          select: ["id"],
        });
        if (matched) {
          catalogItemId = matched.id;
          try {
            const SalesOrderItem = require("../entity/SalesOrderItem").SalesOrderItem;
            await AppDataSource.getRepository(SalesOrderItem).update(job.item.id, { itemId: matched.id });
            job.item.itemId = matched.id;
          } catch {
            // ignore
          }
        }
      }

      const hasBomSnapshot = Array.isArray(job.bomSnapshot) && job.bomSnapshot.length > 0;

      // If job item is not linked to catalog and there is no snapshotted BOM, nothing to check
      if (!catalogItemId && !hasBomSnapshot) {
        return {
          allComponentsAvailable: true,
          components: [],
          jobId,
        };
      }

      // Explode BOM to get component requirements (snapshot or live catalog BOM)
      let componentDemand = await BOMExplosionService.explodeBOMForJob(jobId);

      // Free Issue: if BOM was not exploded (e.g. customer supplies the raw item directly, no BOM defined), synthesize free-issue line
      if (job.item?.free_issue && componentDemand.length === 0) {
        const freeIssueLines = await getFreeIssueMaterialLines(jobId);
        if (freeIssueLines.length === 0) {
          return {
            allComponentsAvailable: true,
            components: [],
            jobId,
          };
        }

        const Item = require("../entity/Item").Item;
        const itemRepo = AppDataSource.getRepository(Item);
        const itemIds = freeIssueLines.map((l) => l.itemId);
        const items = await itemRepo.find({ where: { id: In(itemIds) } });
        const itemById = new Map(items.map((i: any) => [i.id, i]));

        componentDemand = freeIssueLines.map((line) => {
          const item = itemById.get(line.itemId);
          return {
            componentItemId: line.itemId,
            componentItem: item,
            totalDemand: line.quantity,
            unitOfMeasure: item?.unitOfMeasure || null,
          } as any;
        });
      }

      if (componentDemand.length === 0) {
        // No BOM components - job doesn't require components
        return {
          allComponentsAvailable: true,
          components: [],
          jobId,
        };
      }

      // Fetch tags for all component items (for deriving itemCategory - Material vs Tools/Other)
      const componentItemIds = componentDemand.map((d) => d.componentItemId);
      const itemRepo = AppDataSource.getRepository(Item);
      const componentCatalogRows = componentDemand
        .map((d) => d.componentItem)
        .filter((row): row is Item => row != null);
      const catalogDisplayNameByItemId = await enrichCatalogDisplayNames(itemRepo, componentCatalogRows);
      const tagRepo = AppDataSource.getRepository(ItemTag);
      const allTags = await tagRepo.find({
        where: { itemId: In(componentItemIds) },
        select: ["itemId", "tagName"],
      });
      const tagsByItemId = new Map<number, string[]>();
      for (const t of allTags) {
        const arr = tagsByItemId.get(t.itemId) || [];
        if (t.tagName) arr.push(t.tagName);
        tagsByItemId.set(t.itemId, arr);
      }

      // Incoming = still on order (exclude cancelled + fully received POs)
      const incomingByItemId = new Map<number, number>();
      const openBlankPoByItemId = new Map<number, number>();
      try {
        const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
        const poRepo = AppDataSource.getRepository(PurchaseOrder);
        const jobIdsForPo = [jobId];
        if ((job as any).parent_job_id) jobIdsForPo.push(Number((job as any).parent_job_id));
        if (job.item?.id) {
          const parentProdJob = await jobRepo.findOne({
            where: { item: { id: job.item.id }, job_type: "Production" as any },
            select: ["id"],
          });
          if (parentProdJob?.id && !jobIdsForPo.includes(parentProdJob.id)) {
            jobIdsForPo.push(parentProdJob.id);
          }
        }
        const linkedPos = await poRepo
          .createQueryBuilder("po")
          .select(["po.id", "po.status", "po.receivingStatus", "po.customerId", "po.vendorId"])
          .where("po.salesOrderItemJobId IN (:...jobIds)", { jobIds: jobIdsForPo })
          .getMany();
        const openPoIds = linkedPos
          .filter((p) => {
            const s = String(p.status || "").toLowerCase();
            const r = String(p.receivingStatus || "").toLowerCase();
            if (s === "cancelled" || s === "canceled") return false;
            // Fully received stock is no longer "on order"
            if (s === "received" || r === "received") return false;
            return true;
          })
          .map((p) => p.id);
        const openBlankPoIds = linkedPos
          .filter((p) => {
            const s = String(p.status || "").toLowerCase();
            const r = String(p.receivingStatus || "").toLowerCase();
            if (s === "cancelled" || s === "canceled") return false;
            if (s === "received" || r === "received") return false;
            return isBlankPurchaseOrder(p);
          })
          .map((p) => p.id);

        const addPendingByCatalogItem = async (
          poIds: number[],
          target: Map<number, number>
        ) => {
          for (const poId of poIds) {
            const poLines = await poItemRepo.find({ where: { poId } });
            const receivedByLine = await getCumulativeReceivedByPoItem(poId);
            for (const poi of poLines) {
              const catalogId = poi.itemId != null ? Number(poi.itemId) : 0;
              if (!catalogId) continue;
              const ordered = Number(poi.orderQuantity || 0);
              const received = receivedByLine.get(Number(poi.id)) ?? 0;
              const pending = Math.max(0, ordered - received);
              if (pending <= 0) continue;
              target.set(catalogId, (target.get(catalogId) || 0) + pending);
            }
          }
        };

        const vendorOpenPoIds = openPoIds.filter((id) => {
          const po = linkedPos.find((p) => p.id === id);
          return po && !isBlankPurchaseOrder(po);
        });
        if (vendorOpenPoIds.length > 0) {
          await addPendingByCatalogItem(vendorOpenPoIds, incomingByItemId);
        }
        if (openBlankPoIds.length > 0) {
          await addPendingByCatalogItem(openBlankPoIds, openBlankPoByItemId);
        }
      } catch (err: any) {
        console.warn("[JobComponentAvailability] Incoming from linked POs failed:", err?.message);
      }

      // Check availability for each component
      const components: Array<{
        componentItemId: number;
        componentItemName: string;
        requiredQuantity: number;
        availableQuantity: number;
        shortage: number;
        isAvailable: boolean;
        unitOfMeasure: string | null;
        componentPrice?: number;
        incomingQuantity?: number;
        itemCategory?: string | null;
        inventoryCategory?: string | null;
        parentItemId?: number | null;
        isAllocated?: boolean;
        allocatedQuantity?: number;
        itemImage?: string | null;
        freeIssueGrnReceivedQty?: number;
        freeIssueGrnRemainingQty?: number;
        blankPoGrnRemainingQty?: number;
        blankPoGrnReceivedQty?: number;
        pendingBlankPoQty?: number;
        openBlankPoQty?: number;
        warehouseAvailableQty?: number;
        replacementReceivedPendingAllocation?: number;
        extraMaterialPoolQty?: number;
        customerOwnedGrnPool?: Array<{
          grnId: number;
          grnNumber: string;
          grnItemId: number;
          itemId: number;
          receivedQty: number;
          remainingQty: number;
          source: "customer_free_issue" | "blank_po_replacement";
          poNumber: string | null;
          poId: number | null;
        }>;
        availabilitySource?: "customer_free_issue_grn" | "warehouse";
      }> = [];

      let allAvailable = true;

      // Collect all target job IDs to check for allocations (both sub-job ID and parent Production Job ID)
      const targetJobIds = [jobId];
      let isJobResourcesAllocated = job.resourcesAllocated || false;

      if ((job as any).parent_job_id) {
        targetJobIds.push((job as any).parent_job_id);
      }
      if (job.item?.id) {
        const parentProdJob = await jobRepo.findOne({
          where: { item: { id: job.item.id }, job_type: "Production" as any },
          select: ["id", "resourcesAllocated"],
        });
        if (parentProdJob?.id && !targetJobIds.includes(parentProdJob.id)) {
          targetJobIds.push(parentProdJob.id);
        }
        if (parentProdJob?.resourcesAllocated) {
          isJobResourcesAllocated = true;
        }
      }

      // Pre-fetch BOM entries for catalogItemId and vendor prices for components
      const bomPriceMap = new Map<number, number>();
      if (catalogItemId) {
        try {
          const bomRepo = AppDataSource.getRepository(require("../entity/BOM").BOM);
          const bomEntries = await bomRepo.find({ where: { parentItemId: catalogItemId } });
          for (const b of bomEntries) {
            if (b.unitPrice != null && Number(b.unitPrice) > 0) {
              bomPriceMap.set(b.componentItemId, Number(b.unitPrice));
            }
          }
        } catch {
          /* ignore */
        }
      }

      const vendorPriceMap = new Map<number, number>();
      try {
        const itemVendorRepo = AppDataSource.getRepository(require("../entity/ItemVendor").ItemVendor);
        const primaryVendors = await itemVendorRepo.find({ where: { itemId: In(componentItemIds), isPrimary: true } });
        for (const pv of primaryVendors) {
          if (pv.unitPrice != null && Number(pv.unitPrice) > 0) {
            vendorPriceMap.set(pv.itemId, Number(pv.unitPrice));
          }
        }
      } catch {
        /* ignore */
      }

      const isFreeIssueJob = Boolean(job.item?.free_issue);
      const freeIssueIds = parseFreeIssueComponentIds(job.item?.free_issue_components);
      const salesOrderItemId = job.item?.id ?? null;
      const freeIssueGrnPrefix =
        salesOrderItemId != null ? "GRN-FREE-%" : null;

      for (const demand of componentDemand) {
        const componentItemId = demand.componentItemId;
        const requiredQty = demand.totalDemand;
        const incomingQty = incomingByItemId.get(componentItemId) || 0;

        // Sourced from customer if job is free-issue and (all components free-issue OR this component is in the free-issue list)
        const isThisComponentFreeIssue =
          isFreeIssueJob && (freeIssueIds.size === 0 || freeIssueIds.has(componentItemId));

        // Fetch how much is already allocated specifically to THIS job or its parent job
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const allocations = await jobRepo.manager.find(JobMaterialAllocation, {
          where: { jobId: In(targetJobIds), itemId: componentItemId }
        }) as any[];
        let allocatedQty = allocations.reduce((sum, a) => sum + Number(a.quantityAllocated), 0);

        if (isThisComponentFreeIssue && freeIssueGrnPrefix) {
          const onJobQty = allocatedQty;
          const shortage = Math.max(0, requiredQty - onJobQty);
          const isAvailable = shortage === 0;

          let customerGrnReceived = 0;
          let customerGrnRemaining = 0;
          let blankPoGrnRemainingQty = 0;
          let blankPoGrnReceivedQty = 0;
          let pendingBlankPoQty = 0;
          let replacementReceivedPendingAllocation = 0;
          let extraMaterialPoolQty = 0;
          let customerOwnedGrnPool: Array<{
            grnId: number;
            grnNumber: string;
            grnItemId: number;
            itemId: number;
            receivedQty: number;
            remainingQty: number;
            source: "customer_free_issue" | "blank_po_replacement";
            poNumber: string | null;
            poId: number | null;
          }> = [];
          try {
            const {
              getFreeIssueReplacementAvailability,
              getFreeIssueGrnReceivedForItem,
              getFreeIssueGrnRemainingForItem,
              resolveFreeIssueMaterialJobId,
            } = require("./freeIssueMaterialService");
            const materialJobId = await resolveFreeIssueMaterialJobId(jobId, jobRepo.manager);
            const avail = await getFreeIssueReplacementAvailability(
              jobRepo.manager,
              materialJobId,
              salesOrderItemId!,
              componentItemId
            );
            customerGrnReceived = await getFreeIssueGrnReceivedForItem(
              jobRepo.manager,
              salesOrderItemId!,
              componentItemId,
              materialJobId,
              targetJobIds
            );
            customerGrnRemaining = await getFreeIssueGrnRemainingForItem(
              jobRepo.manager,
              salesOrderItemId!,
              componentItemId,
              materialJobId,
              targetJobIds
            );
            blankPoGrnRemainingQty = avail.blankPoGrnRemaining;
            blankPoGrnReceivedQty = avail.blankPoGrnReceived;
            pendingBlankPoQty = avail.pendingBlankPoQty;
            replacementReceivedPendingAllocation = avail.replacementReceivedPendingAllocation;
            extraMaterialPoolQty = avail.extraMaterialPoolQty;
            customerOwnedGrnPool = avail.customerOwnedGrnPool || [];
          } catch {
            /* optional */
          }

          if (!isAvailable) {
            allAvailable = false;
          }

          const componentPrice =
            bomPriceMap.get(componentItemId) ??
            vendorPriceMap.get(componentItemId) ??
            demand.componentItem?.perUnitPrice ??
            demand.componentItem?.default_unit_price ??
            0;

          const openBlankPoQty = openBlankPoByItemId.get(componentItemId) || 0;
          // Vendor/normal PO incoming only — Blank PO qty is tracked separately as openBlankPoQty.
          const vendorIncomingQty = Math.max(0, incomingQty - openBlankPoQty);

          let warehouseAvailableQty = 0;
          try {
            warehouseAvailableQty = await sumWarehouseStockQty(
              jobRepo.manager,
              componentItemId,
              warehouseOnHandAllowedForJob(job),
              jobId
            );
          } catch {
            /* optional */
          }

          components.push({
            componentItemId,
            componentItemName:
              catalogDisplayNameByItemId.get(componentItemId) ||
              demand.componentItem?.itemName ||
              "Unknown",
            requiredQuantity: requiredQty,
            availableQuantity: onJobQty,
            allocatedQuantity: allocatedQty,
            isAllocated: isJobResourcesAllocated || (allocatedQty >= requiredQty && requiredQty > 0),
            shortage,
            isAvailable,
            unitOfMeasure: demand.unitOfMeasure,
            componentPrice,
            incomingQuantity: vendorIncomingQty,
            itemCategory: getItemCategoryFromTags(tagsByItemId.get(componentItemId) || []) || null,
            inventoryCategory: demand.componentItem?.inventory_category
              ? String(demand.componentItem.inventory_category).trim()
              : null,
            parentItemId: demand.componentItem?.parentItemId ?? null,
            itemImage: demand.componentItem?.itemImage || null,
            freeIssueGrnReceivedQty: customerGrnReceived,
            freeIssueGrnRemainingQty: customerGrnRemaining,
            blankPoGrnRemainingQty,
            blankPoGrnReceivedQty,
            pendingBlankPoQty,
            openBlankPoQty,
            warehouseAvailableQty,
            replacementReceivedPendingAllocation,
            extraMaterialPoolQty,
            customerOwnedGrnPool,
            availabilitySource: "customer_free_issue_grn",
          });
          continue;
        }

        // Warehouse GRN batches + unbatched on-hand. Not customer free-issue or Blank PO.
        let supplyPool = 0;
        try {
          supplyPool = await sumWarehouseStockQty(
            jobRepo.manager,
            componentItemId,
            warehouseOnHandAllowedForJob(job),
            jobId
          );
        } catch {
          supplyPool = 0;
        }

        let stillNeeded = Math.max(0, requiredQty - allocatedQty);
        let shortage = Math.max(0, stillNeeded - supplyPool);

        // availableQuantity: already secured on the job plus stock that can still be picked for this line.
        let availableQty = allocatedQty + Math.min(stillNeeded, supplyPool);
        let isAvailable = shortage === 0;

        if (!isAvailable) {
          allAvailable = false;
        }

        const componentPrice =
          bomPriceMap.get(componentItemId) ??
          vendorPriceMap.get(componentItemId) ??
          demand.componentItem?.perUnitPrice ??
          demand.componentItem?.default_unit_price ??
          0;

        components.push({
          componentItemId,
          componentItemName:
            catalogDisplayNameByItemId.get(componentItemId) ||
            demand.componentItem?.itemName ||
            "Unknown",
          requiredQuantity: requiredQty,
          availableQuantity: availableQty,
          allocatedQuantity: allocatedQty,
          isAllocated: isJobResourcesAllocated || (allocatedQty >= requiredQty && requiredQty > 0),
          shortage,
          isAvailable,
          unitOfMeasure: demand.unitOfMeasure,
          componentPrice,
          incomingQuantity: incomingQty,
          itemCategory: getItemCategoryFromTags(tagsByItemId.get(componentItemId) || []) || null,
          inventoryCategory: demand.componentItem?.inventory_category
            ? String(demand.componentItem.inventory_category).trim()
            : null,
          parentItemId: demand.componentItem?.parentItemId ?? null,
          itemImage: demand.componentItem?.itemImage || null,
          warehouseAvailableQty: supplyPool,
          availabilitySource: "warehouse",
        });
      }

      return {
        allComponentsAvailable: allAvailable,
        components,
        jobId,
        isResourcesAllocated: isJobResourcesAllocated,
      };
    } catch (error: any) {
      console.error(`[JobComponentAvailability] Error checking availability for job ${jobId}:`, error);
      throw error;
    }
  }

  /**
   * Check if all components are available (simple boolean check)
   */
  static async areAllComponentsAvailable(jobId: number): Promise<boolean> {
    const result = await this.checkComponentAvailability(jobId);
    return result.allComponentsAvailable;
  }
}

