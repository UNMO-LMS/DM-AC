import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { In } from "typeorm";
import { dispatchSalesOrderInProgressEmail, dispatchSalesOrderFeedbackEmail } from "../controllers/salesOrderEmailController";
import {
  hasActiveShopFloorForSalesOrder,
  isAssignmentTerminalForManufacturingSync,
  isStrictManufacturingJobComplete,
} from "./jobStatusSyncService";

/**
 * Sales Order Status Sync Service
 * Automatically updates sales order status based on job progress
 */
export class SalesOrderStatusSyncService {
  /**
   * Sync sales order status when first operation starts
   * Updates status from "Pending" → "In Progress"
   */
  static async syncOnOperationStart(salesOrderId: number): Promise<void> {
    try {
      const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
      
      const salesOrder = await salesOrderRepo.findOne({
        where: { id: salesOrderId },
      });

      if (!salesOrder) {
        console.warn(`[SalesOrderStatusSync] Sales Order ${salesOrderId} not found`);
        return;
      }

      // Only update if current status is "Pending"
      if (salesOrder.status === "Pending") {
        salesOrder.status = "In Progress";
        await salesOrderRepo.save(salesOrder);
        console.log(`[SalesOrderStatusSync] Sales Order ${salesOrderId} status updated: Pending → In Progress`);
      }
    } catch (error: any) {
      console.error(`[SalesOrderStatusSync] Error syncing on operation start:`, error);
      // Don't throw - this is a background sync operation
    }
  }

  /**
   * Check if all jobs for a sales order are complete
   * Returns true if all Production Jobs are "Completed" and all Operation Jobs have completed assignments
   */
  static async areAllJobsComplete(salesOrderId: number): Promise<boolean> {
    try {
      const salesOrderItemRepo = AppDataSource.getRepository(SalesOrderItem);
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      // Get all items for this sales order
      const items = await salesOrderItemRepo.find({
        where: { salesOrder: { id: salesOrderId } },
      });

      if (!items || items.length === 0) {
        return false;
      }

      // Check items for stock fulfillment
      const itemsNeedingJobs = items.filter((i) => {
        const qty = Number(i.quantity || 0);
        if (qty <= 0) return false;
        const mode = String(i.fulfillment_mode || "").toUpperCase();
        const reserved = Number(i.reserve_qty || 0);
        const isStockFulfilled = mode === "STOCK_RESERVED" || (reserved >= qty && qty > 0);
        return !isStockFulfilled;
      });

      if (itemsNeedingJobs.length === 0) {
        // All items are stock-fulfilled
        return true;
      }

      if (await hasActiveShopFloorForSalesOrder(salesOrderId)) {
        return false;
      }

      const itemIdsNeedingJobs = itemsNeedingJobs.map((i) => i.id);

      // Get all jobs for items that need jobs
      const allJobs = await jobRepo.find({
        where: { item: { id: In(itemIdsNeedingJobs) } },
        relations: ["item"],
      });

      if (!allJobs || allJobs.length === 0) {
        return false;
      }

      // Check Production / Main Jobs (strictly Production jobs or non-scheduling parent rows)
      const mainJobs = allJobs.filter(
        (j) => j.job_type === "Production" || (!(j as any).parent_job_id && j.job_type !== "Scheduling")
      );

      const jobsToVerify = mainJobs.length > 0 ? mainJobs : allJobs.filter((j) => j.job_type !== "Scheduling");

      if (jobsToVerify.length === 0) {
        return false;
      }

      // Check if every item needing a job has at least one completed main job
      for (const item of itemsNeedingJobs) {
        const itemJobs = jobsToVerify.filter((j) => j.item?.id === item.id);
        if (itemJobs.length === 0) {
          return false;
        }

        for (const job of itemJobs) {
          if (!isStrictManufacturingJobComplete(job.status, job)) {
            return false;
          }
          const { isFinishedGoodsReservedForSalesOrder } = require("./jobFinishedGoodsReservation");
          if (
            (job.is_fully_subcontracted || (job as any).sourceType === "subcontract_full") &&
            !isFinishedGoodsReservedForSalesOrder(job)
          ) {
            return false;
          }
        }
      }

      // If all main jobs are completed, verify operation sub-jobs
      const opJobs = allJobs.filter(
        (j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:")
      );

      if (opJobs.length > 0) {
        const opJobIds = opJobs.map((j) => j.id);
        const assignments = await assignmentRepo.find({
          where: { job: { id: In(opJobIds) } },
          relations: ["job"],
        });

        const assignmentMap = new Map<number, JobScheduleAssignment[]>();
        for (const ass of assignments) {
          if (!ass.job?.id) continue;
          const list = assignmentMap.get(ass.job.id) || [];
          list.push(ass);
          assignmentMap.set(ass.job.id, list);
        }

        for (const op of opJobs) {
          const opStatus = String(op.status || "").toLowerCase().trim();
          const opDone =
            opStatus === "cancelled" ||
            opStatus === "canceled" ||
            isStrictManufacturingJobComplete(op.status, op);

          if (opDone) continue;

          // Check assignments for this op job — open cards mean manufacturing is not finished.
          const assList = assignmentMap.get(op.id) || [];
          if (assList.length > 0) {
            const allAssDone = assList.every((ass) =>
              isAssignmentTerminalForManufacturingSync(ass.schedulingStatus)
            );
            if (allAssDone) continue;
          }

          return false;
        }
      }

      return true;
    } catch (error: any) {
      console.error(`[SalesOrderStatusSync] Error checking if all jobs complete:`, error);
      return false;
    }
  }

  /**
   * Check if all jobs for a Blank Sales Order are complete AND released into the warehouse pool.
   */
  static async areAllBlankSoJobsReleased(salesOrderId: number): Promise<boolean> {
    try {
      const allComplete = await this.areAllJobsComplete(salesOrderId);
      if (!allComplete) return false;

      const salesOrderItemRepo = AppDataSource.getRepository(SalesOrderItem);
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

      const items = await salesOrderItemRepo.find({
        where: { salesOrder: { id: salesOrderId } },
      });
      if (!items || items.length === 0) return false;

      const itemIds = items.map((i) => i.id);
      const allJobs = await jobRepo.find({
        where: { item: { id: In(itemIds) } },
        relations: ["item"],
      });
      if (!allJobs || allJobs.length === 0) return false;

      const mainJobs = allJobs.filter(
        (j) => j.job_type === "Production" || (!(j as any).parent_job_id && j.job_type !== "Scheduling")
      );
      const jobsToVerify = mainJobs.length > 0 ? mainJobs : allJobs.filter((j) => j.job_type !== "Scheduling");
      if (jobsToVerify.length === 0) return false;

      for (const job of jobsToVerify) {
        const notesLower = String(job.job_notes || "").toLowerCase();
        const alreadyReleased =
          (notesLower.includes("placed ") && notesLower.includes("general unreserved warehouse stock pool")) ||
          notesLower.includes("left unreserved for this sales order") ||
          notesLower.includes("released into warehouse");

        if (!alreadyReleased) {
          return false;
        }
      }

      return true;
    } catch (err: any) {
      console.error(`[SalesOrderStatusSync] Error checking if blank SO jobs released:`, err);
      return false;
    }
  }

  /**
   * Sync sales order status when all jobs are complete.
   * For Blank SO: Completed once all jobs are completed and released into warehouse.
   * For Standard SO: Completed is set only when the order is fully shipped; otherwise stay In Progress.
   */
  static async syncOnAllJobsComplete(salesOrderId: number): Promise<boolean> {
    try {
      if (!salesOrderId) return false;

      const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
      const salesOrder = await salesOrderRepo.findOne({
        where: { id: salesOrderId },
        relations: ["items"],
      });

      if (!salesOrder) {
        console.warn(`[SalesOrderStatusSync] Sales Order ${salesOrderId} not found`);
        return false;
      }

      const currentStatus = String(salesOrder.status || "").toLowerCase().trim();

      // Blank SO flow: sub-assemblies produced for warehouse stock.
      // Once released into warehouse, the Blank SO completes without customer shipment.
      if (salesOrder.is_blank_so) {
        const allReleased = await this.areAllBlankSoJobsReleased(salesOrderId);
        if (allReleased) {
          if (currentStatus !== "completed" && currentStatus !== "cancelled" && currentStatus !== "canceled") {
            const previousStatus = salesOrder.status;
            salesOrder.status = "Completed";
            await salesOrderRepo.save(salesOrder);
            console.log(
              `[SalesOrderStatusSync] Blank Sales Order ${salesOrderId} status updated: ${previousStatus} → Completed (all units released into warehouse)`
            );
            return true;
          }
          return false;
        } else {
          return false;
        }
      }

      const allComplete = await this.areAllJobsComplete(salesOrderId);

      if (!allComplete) {
        return false;
      }

      const { isSalesOrderFullyShipped, normalizeShipStatusKey } = await import(
        "./salesOrderShipmentService"
      );
      const fullyShipped = await isSalesOrderFullyShipped(AppDataSource.manager, salesOrder);
      const shipKey = normalizeShipStatusKey(salesOrder.shipped_status);

      if (fullyShipped) {
        if (currentStatus !== "completed" && currentStatus !== "cancelled") {
          const previousStatus = salesOrder.status;
          salesOrder.status = "Completed";
          await salesOrderRepo.save(salesOrder);
          console.log(
            `[SalesOrderStatusSync] Sales Order ${salesOrderId} status updated: ${previousStatus} → Completed (fully shipped)`
          );
          dispatchSalesOrderFeedbackEmail(salesOrderId).catch((err) =>
            console.error("[SalesOrderStatusSync] Email error:", err)
          );
          const { completeWonQuotationForSalesOrder } = await import("./quotationWonSalesOrderSync");
          await completeWonQuotationForSalesOrder(salesOrderId);
          return true;
        }
        const { completeWonQuotationForSalesOrder } = await import("./quotationWonSalesOrderSync");
        await completeWonQuotationForSalesOrder(salesOrderId);
        return false;
      }

      // All jobs done but dispatch incomplete — never keep Completed.
      const completedLike =
        currentStatus === "completed" ||
        currentStatus === "deliver" ||
        currentStatus === "delivered";
      if (completedLike || shipKey === "partial" || shipKey === "not_shipped") {
        const inProgress =
          currentStatus === "in progress" ||
          currentStatus === "in_progress" ||
          currentStatus === "active" ||
          currentStatus === "processing";
        if (!inProgress && currentStatus !== "cancelled" && currentStatus !== "canceled") {
          // Issue 126: never In Progress without a live job.
          const { salesOrderHasLiveJob } = await import("./salesOrderInProgressRule");
          if (!(await salesOrderHasLiveJob(salesOrderId))) return false;
          const previousStatus = salesOrder.status;
          salesOrder.status = "In Progress";
          await salesOrderRepo.save(salesOrder);
          console.log(
            `[SalesOrderStatusSync] Sales Order ${salesOrderId} status updated: ${previousStatus} → In Progress (dispatch incomplete)`
          );
          return true;
        }
      }
      return false;
    } catch (error: any) {
      console.error(`[SalesOrderStatusSync] Error syncing on all jobs complete:`, error);
      return false;
    }
  }

  /**
   * Same early result as areAllJobsComplete, using rows already loaded.
   * Returns true when the order might finish, so the original sync still runs.
   * Returns false only when that sync would not change anything.
   */
  private static orderCouldCompleteFromPrefetch(
    items: SalesOrderItem[],
    jobsByItemId: Map<number, SalesOrderItemJob[]>,
    assignmentsByJobId: Map<number, JobScheduleAssignment[]>
  ): boolean {
    if (!items || items.length === 0) return false;

    const itemsNeedingJobs = items.filter((i) => {
      const qty = Number(i.quantity || 0);
      if (qty <= 0) return false;
      const mode = String(i.fulfillment_mode || "").toUpperCase();
      const reserved = Number(i.reserve_qty || 0);
      const isStockFulfilled = mode === "STOCK_RESERVED" || (reserved >= qty && qty > 0);
      return !isStockFulfilled;
    });

    if (itemsNeedingJobs.length === 0) return true;

    const needingIds = new Set(itemsNeedingJobs.map((i) => i.id));
    const allJobs = itemsNeedingJobs.flatMap((item) => jobsByItemId.get(item.id) || []);
    if (allJobs.some((job) => !job.item?.id || !needingIds.has(job.item.id))) return true;
    if (allJobs.length === 0) return false;

    const mainJobs = allJobs.filter(
      (j) => j.job_type === "Production" || (!(j as any).parent_job_id && j.job_type !== "Scheduling")
    );
    const jobsToVerify = mainJobs.length > 0 ? mainJobs : allJobs.filter((j) => j.job_type !== "Scheduling");
    if (jobsToVerify.length === 0) return false;

    for (const item of itemsNeedingJobs) {
      const itemJobs = jobsToVerify.filter((j) => j.item?.id === item.id);
      if (itemJobs.length === 0) return false;
      for (const job of itemJobs) {
        if (!isStrictManufacturingJobComplete(job.status, job)) return false;
      }
    }

    const opJobs = allJobs.filter(
      (j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:")
    );
    for (const op of opJobs) {
      const opStatus = String(op.status || "").toLowerCase().trim();
      const opDone =
        opStatus === "cancelled" ||
        opStatus === "canceled" ||
        isStrictManufacturingJobComplete(op.status, op);
      if (opDone) continue;

      const assList = assignmentsByJobId.get(op.id) || [];
      if (assList.length > 0) {
        const allAssDone = assList.every((ass) =>
          isAssignmentTerminalForManufacturingSync(ass.schedulingStatus)
        );
        if (allAssDone) continue;
      }
      return false;
    }

    return true;
  }

  /**
   * Scan all non-completed Sales Orders and automatically complete any SO whose jobs are all finished.
   */
  static async syncAllSalesOrders(): Promise<number> {
    try {
      const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
      const openOrders = await salesOrderRepo
        .createQueryBuilder("so")
        .where("LOWER(COALESCE(so.status, '')) NOT IN ('completed', 'cancelled')")
        .getMany();

      let ordersToSync = openOrders;
      try {
        const openIds = openOrders.map((order) => order.id);
        if (openIds.length > 0) {
          const itemRepo = AppDataSource.getRepository(SalesOrderItem);
          const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
          const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
          const items: SalesOrderItem[] = [];
          const jobs: SalesOrderItemJob[] = [];
          for (let i = 0; i < openIds.length; i += 400) {
            const idChunk = openIds.slice(i, i + 400);
            items.push(
              ...(await itemRepo
                .createQueryBuilder("item")
                .innerJoinAndSelect("item.salesOrder", "so")
                .where("so.id IN (:...ids)", { ids: idChunk })
                .getMany())
            );
          }
          const itemIds = items.map((item) => item.id);
          for (let i = 0; i < itemIds.length; i += 400) {
            const idChunk = itemIds.slice(i, i + 400);
            if (idChunk.length === 0) continue;
            jobs.push(
              ...(await jobRepo.find({
                where: { item: { id: In(idChunk) } },
                relations: ["item"],
              }))
            );
          }
          const opJobIds = jobs
            .filter(
              (job) =>
                job.job_type === "Scheduling" || !!(job as any).parent_job_id || job.job_notes?.includes("Operation:")
            )
            .map((job) => job.id);
          const assignments: JobScheduleAssignment[] = [];
          for (let i = 0; i < opJobIds.length; i += 400) {
            const idChunk = opJobIds.slice(i, i + 400);
            if (idChunk.length === 0) continue;
            assignments.push(
              ...(await assignmentRepo.find({
                where: { job: { id: In(idChunk) } },
                relations: ["job"],
              }))
            );
          }

          if (items.some((item) => !item.salesOrder?.id) || jobs.some((job) => !job.item?.id)) {
            throw new Error("Prefetch rows were missing their parent link");
          }

          const itemsByOrderId = new Map<number, SalesOrderItem[]>();
          for (const item of items) {
            const orderId = item.salesOrder?.id;
            if (!orderId) continue;
            const list = itemsByOrderId.get(orderId) || [];
            list.push(item);
            itemsByOrderId.set(orderId, list);
          }
          const jobsByItemId = new Map<number, SalesOrderItemJob[]>();
          for (const job of jobs) {
            const itemId = job.item?.id;
            if (!itemId) continue;
            const list = jobsByItemId.get(itemId) || [];
            list.push(job);
            jobsByItemId.set(itemId, list);
          }
          const assignmentsByJobId = new Map<number, JobScheduleAssignment[]>();
          for (const assignment of assignments) {
            const jobId = assignment.job?.id;
            if (!jobId) continue;
            const list = assignmentsByJobId.get(jobId) || [];
            list.push(assignment);
            assignmentsByJobId.set(jobId, list);
          }

          ordersToSync = openOrders.filter(
            (order) =>
              Boolean(order.is_blank_so) ||
              this.orderCouldCompleteFromPrefetch(
                itemsByOrderId.get(order.id) || [],
                jobsByItemId,
                assignmentsByJobId
              )
          );
        }
      } catch (prefetchErr) {
        console.warn("[SalesOrderStatusSync] Prefetch skipped, checking every open order:", prefetchErr);
        ordersToSync = openOrders;
      }

      let completedCount = 0;
      for (const order of ordersToSync) {
        const autoCompleted = await this.syncOnAllJobsComplete(order.id);
        if (autoCompleted) completedCount++;
      }
      if (completedCount > 0) {
        console.log(`[SalesOrderStatusSync] Auto-completed ${completedCount} Sales Orders whose jobs were all finished.`);
      }
      return completedCount;
    } catch (err: any) {
      console.error("[SalesOrderStatusSync] syncAllSalesOrders error:", err);
      return 0;
    }
  }
}
