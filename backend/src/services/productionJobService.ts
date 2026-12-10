import { In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { isLineSubcontracted } from "../utils/subcontractFlags";
import {
  buildSubcontractVendorSourcedNote,
  deriveJobSourceType,
} from "../types/jobSourceType";
import { generateNextProductionJobNumber } from "../utils/jobNumberGenerator";
import { withCollisionRetry } from "../utils/sequenceGenerator";
import { isItemLike } from "../constants/inventoryCategories";

/**
 * Production Job Service
 * Handles auto-generation of Production Jobs from Sales Orders
 */
export class ProductionJobService {
  /**
   * Create Production Job for a Sales Order Item if there's a shortage
   */
  static async createProductionJobForShortage(
    salesOrderItem: SalesOrderItem,
    shortageQty: number
  ): Promise<SalesOrderItemJob | null> {
    if (shortageQty <= 0) {
      return null;
    }

    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    // Check if job already exists for this item
    const existingJob = await jobRepo.findOne({
      where: { item: { id: salesOrderItem.id } },
    });

    if (existingJob) {
      // Update existing job quantity if needed
      if (existingJob.ordered_qty < shortageQty) {
        existingJob.ordered_qty = shortageQty;
        await jobRepo.save(existingJob);
        return existingJob;
      }
      return existingJob;
    }

    // Create new job
    const isFreeIssue = Boolean(salesOrderItem.free_issue);
    const isSubcontracted = isLineSubcontracted({
      is_subcontracted: !!salesOrderItem.is_subcontracted,
      pricing_mode: (salesOrderItem as any).pricing_mode,
    });
    const parentSo = salesOrderItem.salesOrder;
    const inheritedPriority = (salesOrderItem as any).priority || parentSo?.priority || "Medium";
    const freeIssueReceived = Number(salesOrderItem.received_qty || 0) >= Math.max(1, Number(salesOrderItem.quantity || 0));
    const sourceType = deriveJobSourceType({
      freeIssue: isFreeIssue,
      fulfillmentMode: salesOrderItem.fulfillment_mode,
      reserveQty: Number(salesOrderItem.reserve_qty || 0),
      soQuantity: Number(salesOrderItem.quantity || 0),
      isFullySubcontracted: isSubcontracted,
      isLineSubcontracted: isSubcontracted,
    });
    const initialStatus = isSubcontracted
      ? "Subcontracted Work"
      : isFreeIssue && !freeIssueReceived
        ? "Waiting for Free Issue Material"
        : parentSo?.status || "Active";

    const job = jobRepo.create({
      item: salesOrderItem,
      status: initialStatus,
      priority: inheritedPriority,
      ordered_qty: shortageQty,
      produced_qty: 0,
      shipped_qty: 0,
      due_date: salesOrderItem.production_due_date || null,
      job_notes: isSubcontracted
        ? buildSubcontractVendorSourcedNote()
        : isFreeIssue
          ? `Free Issue Material (Customer Supplied)`
          : `Auto-generated from Sales Order shortage`,
      job_type: "Production",
      is_fully_subcontracted: isSubcontracted,
      fully_subcontracted_at: isSubcontracted ? new Date() : null,
      vendor_id: salesOrderItem.vendor_id ? Number(salesOrderItem.vendor_id) : null,
      sourceType,
      freeIssueExpectedDate: salesOrderItem.free_issue_eta || null,
    });

    await withCollisionRetry(async () => {
      await AppDataSource.transaction(async (manager) => {
        const jobNumber = await generateNextProductionJobNumber(manager);
        job.job_number = jobNumber;
        await manager.save(job);
      });
    });
    console.log(`[ProductionJob] Auto-created job ${job.id} (Job #${job.job_number}) for SO item ${salesOrderItem.id}, shortage: ${shortageQty}`);
    return job;
  }

  /**
   * Calculate and create Production Jobs for a Sales Order
   * Updated to check BOM component availability and create operation jobs when materials are available
   */
  static async calculateAndCreateProductionJobs(salesOrderId: number): Promise<void> {
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BOMExplosionService } = require("./bomExplosionService");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { RoutingService } = require("./routingService");

    // Get all items in the sales order
    const soItems = await soItemRepo.find({
      where: { salesOrder: { id: salesOrderId } },
    });

    for (const soItem of soItems) {
      // Only process if itemId is linked to master catalog
      if (!soItem.itemId) {
        continue;
      }

      // Fully subcontracted lines use the SO→Job subcontract flow (PO), not internal production/ops.
      if (
        isLineSubcontracted({
          is_subcontracted: !!soItem.is_subcontracted,
          pricing_mode: (soItem as any).pricing_mode,
        })
      ) {
        continue;
      }

      // Get item from catalog
      const item = await itemRepo.findOne({
        where: { id: soItem.itemId },
      });

      if (!item) {
        continue;
      }

      // Only create jobs for Make items / Assemblies Component
      if (!isItemLike(item)) {
        continue;
      }

      // ✅ NEW: Check BOM component availability, not just finished item
      const bomComponents = await BOMExplosionService.explodeBOMForItem(
        item.id,
        soItem.quantity
      );

      let allMaterialsAvailable = true;
      let hasShortage = false;

      if (soItem.free_issue) {
        allMaterialsAvailable = true;
        hasShortage = false;
      } else if (bomComponents.length > 0) {
        // Check each BOM component
        for (const component of bomComponents) {
          const inventory = await inventoryRepo.findOne({
            where: { itemId: component.componentItemId, locationId: IsNull() },
          });
          const available = inventory?.quantityOnHand || 0;
          if (available < component.totalDemand) {
            allMaterialsAvailable = false;
            hasShortage = true;
            break;
          }
        }
      } else {
        // No BOM defined - check finished item inventory (legacy behavior)
        const inventory = await inventoryRepo.findOne({
          where: { itemId: item.id, locationId: IsNull() },
        });
        const onHand = inventory?.quantityOnHand || 0;
        const soQuantity = soItem.quantity || 0;
        const shortage = Math.max(0, soQuantity - onHand);
        if (shortage > 0) {
          hasShortage = true;
          allMaterialsAvailable = false;
        }
      }

      if (allMaterialsAvailable && bomComponents.length > 0) {
        // ✅ Materials available → Create operation jobs directly from routing
        try {
          const hasRouting = await RoutingService.checkRoutingExists(item.id);
          if (hasRouting) {
            // Check if we already have a production job to act as parent
            let parentJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
              where: { item: { id: soItem.id }, job_type: "Production" }
            });

            if (!parentJob) {
                // If no production job exists yet, create one as the parent header
                parentJob = await this.createProductionJobForShortage(soItem, soItem.quantity);
                console.log(`[ProductionJob] Creating header job for routing because no production job existed.`);
            }

            if (parentJob) {
               await RoutingService.createOperationJobsFromRouting(soItem.id, soItem.quantity, parentJob);
               console.log(`[ProductionJob] Created operation jobs directly for SO item ${soItem.id} (materials available) linked to parent ${parentJob.id}`);
            }
          } else {
            console.warn(`[ProductionJob] Materials available but no routing defined for item ${item.id}`);
          }
        } catch (err: any) {
          console.error(`[ProductionJob] Error creating operation jobs:`, err);
          // Continue - don't fail the whole process
        }
      } else if (hasShortage) {
        // ❌ Materials NOT available → Create Production Job
        const shortage = soItem.quantity; // Or calculate more precisely
        const job = await this.createProductionJobForShortage(soItem, shortage);
        
        // If we created a production job and it has routing, we might want to also create the operation jobs as "sub-jobs" 
        // even if materials aren't all available yet (so they are visible in the plan)
        if (job) {
             const hasRouting = await RoutingService.checkRoutingExists(item.id);
             if (hasRouting && !soItem.is_subcontracted) {
                 await RoutingService.createOperationJobsFromRouting(soItem.id, soItem.quantity, job);
             }
        }
      }

    }
  }

  /**
   * Update Production Jobs for a Sales Order
   * Recalculates shortages and updates/creates jobs as needed
   */
  static async updateProductionJobsForSalesOrder(salesOrderId: number): Promise<void> {
    await this.calculateAndCreateProductionJobs(salesOrderId);
  }

  /**
   * Recalculate all Production Jobs when inventory changes
   */
  static async recalculateProductionJobs(): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const soRepo = require("../entity/SalesOrder");
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const salesOrderRepo = AppDataSource.getRepository(soRepo.SalesOrder);

    // Get all active sales orders
    const activeSalesOrders = await salesOrderRepo.find({
      where: {
        status: In(["Pending", "In Progress", "Ordered"]),
      },
    });

    for (const so of activeSalesOrders) {
      await this.calculateAndCreateProductionJobs(so.id);
    }
  }
}

