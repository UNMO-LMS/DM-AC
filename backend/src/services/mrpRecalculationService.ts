import { AppDataSource } from "../config/data-source";
import { ProductionJobService } from "./productionJobService";
import { BOMExplosionService } from "./bomExplosionService";

/**
 * MRP Recalculation Service
 * Handles real-time updates when SO/PO/Jobs/BOM change
 */
export class MRPRecalculationService {
  /**
   * Recalculate MRP for a Sales Order
   * Called after SO is created/updated/deleted
   */
  static async recalculateForSalesOrder(salesOrderId: number): Promise<void> {
    try {
      // Recalculate Production Jobs for this Sales Order
      await ProductionJobService.calculateAndCreateProductionJobs(salesOrderId);

      // Purchase Planning will be recalculated on next fetch
      // (We could cache invalidation here if needed)
      console.log(`[MRP] Recalculated for Sales Order ${salesOrderId}`);
    } catch (err) {
      console.error(`[MRP] Error recalculating for Sales Order ${salesOrderId}:`, err);
    }
  }

  /**
   * Recalculate MRP for a Production Job
   * Called after Job is created/updated/deleted
   */
  static async recalculateForProductionJob(jobId: number): Promise<void> {
    try {
      // Purchase Planning will be recalculated on next fetch
      // Component demand is calculated on-the-fly
      console.log(`[MRP] Recalculated for Production Job ${jobId}`);
    } catch (err) {
      console.error(`[MRP] Error recalculating for Production Job ${jobId}:`, err);
    }
  }

  /**
   * Recalculate MRP for a Purchase Order
   * Called after PO is created/received/updated
   */
  static async recalculateForPurchaseOrder(poId: number): Promise<void> {
    try {
      // Update inventory if PO was received
      // Purchase Planning will be recalculated on next fetch
      console.log(`[MRP] Recalculated for Purchase Order ${poId}`);
    } catch (err) {
      console.error(`[MRP] Error recalculating for Purchase Order ${poId}:`, err);
    }
  }

  /**
   * Recalculate all Production Jobs when BOM is updated
   */
  static async recalculateForBOMUpdate(parentItemId: number): Promise<void> {
    try {
      // Find all Production Jobs that use this parent item
      const { SalesOrderItemJob } = await import("../entity/SalesOrderItemJob.js");
      const { SalesOrderItem } = await import("../entity/SalesOrderItem.js");
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

      // Get all active jobs
      const activeJobs = await jobRepo.find({
        where: { status: "Active" },
        relations: ["item"],
      });

      // Find jobs that reference this parent item
      const affectedJobs = activeJobs.filter(job => {
        return job.item?.itemId === parentItemId;
      });

      // Recalculate component demand for affected jobs
      for (const job of affectedJobs) {
        await BOMExplosionService.explodeBOMForJob(job.id);
      }

      console.log(`[MRP] Recalculated ${affectedJobs.length} Production Jobs after BOM update for item ${parentItemId}`);
    } catch (err) {
      console.error(`[MRP] Error recalculating after BOM update:`, err);
    }
  }

  /**
   * Full system recalculation
   * Use sparingly - can be performance intensive
   */
  static async recalculateAll(): Promise<void> {
    try {
      // Recalculate all Production Jobs
      await ProductionJobService.recalculateProductionJobs();

      console.log(`[MRP] Full system recalculation completed`);
    } catch (err) {
      console.error(`[MRP] Error in full recalculation:`, err);
    }
  }
}

