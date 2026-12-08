import { Request, Response } from "express";
import { IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { BOMExplosionService } from "../services/bomExplosionService";
import { ItemInventory } from "../entity/ItemInventory";
import { Item } from "../entity/Item";
import { assertFreeIssueJobProgressReady } from "../services/freeIssueMaterialService";

/**
 * Production Job Controller
 * Handles Production Jobs (MRP jobs) - separate from Scheduling Jobs
 */
export const productionJobController = {
  /**
   * List all Production Jobs (filtered by job_type = "Production")
   */
  async listAll(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      let jobs: SalesOrderItemJob[] = [];
      try {
        // Query Production jobs from sales_order_item_jobs table
        // Filter by job_type = "Production"
        jobs = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.customer", "customer")
          .where("job.job_type = :jobType", { jobType: "Production" })
          .orderBy("job.created_at", "DESC")
          .getMany();
      } catch (err: any) {
        // If job_type column doesn't exist yet, try to get all jobs and filter in memory
        console.warn("[ProductionJobs] job_type column may not exist, trying fallback:", err.message);
        try {
          const allJobs = await repo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "item")
            .leftJoinAndSelect("item.salesOrder", "order")
            .leftJoinAndSelect("order.customer", "customer")
            .orderBy("job.created_at", "DESC")
            .getMany();

          // Filter in memory if job_type property exists
          if (allJobs.length > 0 && 'job_type' in allJobs[0]) {
            jobs = allJobs.filter(job => (job as any).job_type === "Production");
          } else {
            // If column doesn't exist, return empty array (user needs to run migration)
            console.warn("[ProductionJobs] job_type column does not exist. Please run database migration.");
            jobs = [];
          }
        } catch (fallbackErr: any) {
          console.error("[ProductionJobs] Error in fallback query:", fallbackErr.message);
          jobs = [];
        }
      }

      const formatted = jobs.map((job) => ({
        id: job.id,
        job_number: job.job_number,
        status: job.status,
        priority: job.priority,
        due_date: job.due_date,
        ordered_qty: job.ordered_qty,
        produced_qty: job.produced_qty,
        shipped_qty: job.shipped_qty,
        job_notes: job.job_notes,
        job_type: job.job_type,
        created_at: job.created_at,
        updated_at: job.updated_at,
        item_id: job.item?.id || null,
        item_title: job.item?.itemTitle || null,
        item_subtitle: job.item?.itemSubtitle || null,
        item_id_catalog: job.item?.itemId || null,
        sales_order_id: job.item?.salesOrder?.id || null,
        sales_order_number: job.item?.salesOrder?.sales_order_number || null,
        customer_name: job.item?.salesOrder?.customer_name || null,
      }));

      console.log(`[ProductionJobs] Found ${formatted.length} Production job(s)`);
      if (formatted.length === 0) {
        // Log diagnostic info to help troubleshoot
        try {
          const totalJobs = await repo.count();
          const productionJobsCount = await repo
            .createQueryBuilder("job")
            .where("job.job_type = :jobType", { jobType: "Production" })
            .getCount()
            .catch(() => null);
          console.log(`[ProductionJobs] Diagnostic: Total jobs in DB: ${totalJobs}, Production jobs: ${productionJobsCount ?? 'unknown (column may not exist)'}`);
        } catch (diagErr) {
          // Ignore diagnostic errors
        }
      }

      return res.json({ ok: true, jobs: formatted });
    } catch (err: any) {
      console.error("[ProductionJobs] listAll error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Get Production Job by ID with BOM explosion and inventory data
   */
  async getById(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);

      let job;
      try {
        job = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.customer", "customer")
          .where("job.id = :jobId", { jobId })
          .andWhere("job.job_type = :jobType", { jobType: "Production" })
          .getOne();
      } catch (err: any) {
        // If job_type column doesn't exist, try without the filter
        console.warn("[ProductionJobs] job_type column may not exist:", err.message);
        job = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.customer", "customer")
          .where("job.id = :jobId", { jobId })
          .getOne();
        // If job exists but column doesn't, it's not a production job
        if (job) {
          return res.status(404).json({ ok: false, message: "Production Job not found" });
        }
      }

      if (!job) {
        return res.status(404).json({ ok: false, message: "Production Job not found" });
      }

      // Get BOM explosion for this job
      const bomComponents = await BOMExplosionService.explodeBOMForJob(job.id);
      const inventoryRepo = AppDataSource.getRepository(ItemInventory);
      const itemRepo = AppDataSource.getRepository(Item);

      // Enrich BOM components with inventory data
      const componentsWithInventory = await Promise.all(
        bomComponents.map(async (component) => {
          // Get inventory for this component
          const inventory = await inventoryRepo.findOne({
            where: { itemId: component.componentItemId, locationId: IsNull() },
          });

          // Get item details
          const item = await itemRepo.findOne({
            where: { id: component.componentItemId },
          });

          const onHand = inventory?.quantityOnHand || 0;
          const requiredQty = component.totalDemand;
          const shortage = Math.max(0, requiredQty - onHand);

          return {
            componentItemId: component.componentItemId,
            componentItem: {
              id: item?.id || null,
              itemId: item?.itemId || null,
              itemName: item?.itemName || null,
              itemSubtitle: item?.itemSubtitle || null,
              unit_of_measure: item?.unit_of_measure || null,
            },
            quantityPerUnit: component.quantityPerUnit,
            totalDemand: requiredQty,
            unitOfMeasure: component.unitOfMeasure,
            onHand: onHand,
            shortage: shortage,
          };
        })
      );

      const payload = {
        id: job.id,
        job_number: job.job_number,
        status: job.status,
        priority: job.priority,
        due_date: job.due_date,
        ordered_qty: job.ordered_qty,
        produced_qty: job.produced_qty,
        shipped_qty: job.shipped_qty,
        job_notes: job.job_notes,
        job_type: job.job_type,
        created_at: job.created_at,
        updated_at: job.updated_at,
        item_id: job.item?.id || null,
        item_title: job.item?.itemTitle || null,
        item_subtitle: job.item?.itemSubtitle || null,
        item_id_catalog: job.item?.itemId || null,
        sales_order_id: job.item?.salesOrder?.id || null,
        sales_order_number: job.item?.salesOrder?.sales_order_number || null,
        customer_name: job.item?.salesOrder?.customer_name || null,
        bom_components: componentsWithInventory,
      };

      return res.json({ ok: true, job: payload });
    } catch (err: any) {
      console.error("[ProductionJobs] getById error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },



  async update(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const {
        job_number,
        status,
        priority,
        due_date,
        produced_qty,
        shipped_qty,
        job_notes,
      } = req.body;
      const reserveFromStock = Boolean(req.body?.reserve_from_stock);

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const repo = transactionalEntityManager.getRepository(SalesOrderItemJob);

        // Find job within transaction
        let job = await repo.findOne({
          where: { id: jobId },
          relations: ["item"] // Needed for inventory update
        });

        if (!job) {
          throw new Error("Production Job not found");
        }

        if (status !== undefined) {
          const isFreeIssue = job.sourceType === "free_issue" || Boolean(job.item?.free_issue);
          const freeIssueReceived =
            Boolean(job.freeIssueReceivedDate) ||
            Number(job.item?.received_qty || 0) >= Math.max(1, Number(job.item?.quantity || 0));
          const isAdvancingStatus =
            status === "Active" ||
            status === "In Progress" ||
            status === "Completed" ||
            String(status).toLowerCase().includes("complet");

          if (isFreeIssue && !freeIssueReceived && isAdvancingStatus) {
            throw new Error("Cannot start, progress, or complete job until Free Issue material is received.");
          }
          job.status = status;
        }
        if (priority !== undefined) job.priority = priority;
        if (due_date !== undefined) job.due_date = due_date;
        if (produced_qty !== undefined) {
          const nextProducedQty = Number(produced_qty);
          const isFreeIssue = job.sourceType === "free_issue" || Boolean(job.item?.free_issue);
          if (nextProducedQty > Number(job.produced_qty || 0)) {
            await assertFreeIssueJobProgressReady(transactionalEntityManager, job.id, isFreeIssue);
          }
          job.produced_qty = nextProducedQty;
        }
        if (shipped_qty !== undefined) job.shipped_qty = Number(shipped_qty);
        if (job_notes !== undefined) job.job_notes = job_notes;

        await repo.save(job);

        // If job is completed, await explicit finished-goods reserve (no silent auto-reserve)
        if (
          job.status === "Completed" &&
          job.inventory_reserved_at == null
        ) {
          const { markProductionJobAwaitingFinishedGoodsReserve } = require("../services/finishedGoodsAwaitingReserve");
          await markProductionJobAwaitingFinishedGoodsReserve(job.id, transactionalEntityManager);
        }
      });

      // Fetch updated job to return
      const updatedJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({ where: { id: jobId } });
      return res.json({ ok: true, message: "Production Job updated", job: updatedJob });

    } catch (err: any) {
      console.error("[ProductionJobs] update error", err);
      const status = err.message === "Production Job not found" ? 404 : 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /**
   * Update inventory when production job is completed
   * ordered_qty = newly manufactured; produced_qty = total allocated to order
   * Net: add manufactured, deduct allocated -> available for new jobs = 0 when order fulfilled
   */
  async updateInventoryOnCompletion(job: SalesOrderItemJob) {
    try {
      if (!job.item?.itemId) {
        return;
      }

      await AppDataSource.transaction(async (tx) => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { InventoryService } = require("../services/InventoryService");
        const freshJob = await tx.findOne(SalesOrderItemJob, {
          where: { id: job.id },
          relations: ["item", "item.salesOrder"],
        });
        if (freshJob) {
          await InventoryService.reserveFinishedGoodsForJob(tx, freshJob, { fromStock: false });
        }
      });
    } catch (err: any) {
      console.error("[ProductionJobs] Inventory update on completion failed:", err);
    }
  },
};

