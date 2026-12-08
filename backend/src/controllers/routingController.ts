import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Routing } from "../entity/Routing";
import { OperationTemplate } from "../entity/OperationTemplate";
import { Item } from "../entity/Item";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { RoutingService } from "../services/routingService";
import { routingTemplateService } from "../services/routingTemplateService";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import fs from "fs";
import { normalizeWholeMinutes } from "../utils/timeInputUtils";
import path from "path";
import { isItemLike } from "../constants/inventoryCategories";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import {
  applyRoutingResourceFields,
  assertCategoryExists,
  parseCategoryIdFromBody,
  resolveHourlyCostForRoutingResource,
  validateRoutingMachineOrCategoryXor,
} from "../shared/routingMachineAssignment";

export const routingController = {
  /**
   * True when routing structure (reorder / delete / machine change) must stay locked because
   * shop-floor work is in flight. Completed and cancelled jobs do not block; queued jobs that
   * have not started setup also do not block (routing template applies to future work).
   */
  async hasJobsAssignedToMachine(itemId: number): Promise<boolean> {
    try {
      const assignments = await AppDataSource.getRepository(JobScheduleAssignment)
        .createQueryBuilder("assignment")
        .innerJoin("assignment.job", "job")
        .innerJoin("job.item", "soItem")
        .where("soItem.itemId = :itemId", { itemId })
        .select([
          "assignment.id",
          "assignment.schedulingStatus",
          "assignment.actualSetupStartTime",
          "assignment.actualStartTime",
          "assignment.actualOperationStartTime",
        ])
        .getMany();

      const idleQueue = new Set(["pending", "scheduled", "setup_pending"]);
      const terminal = new Set(["cancelled", "completed"]);
      const activeRun = new Set(["running", "paused"]);

      for (const a of assignments) {
        const status = String(a.schedulingStatus || "pending").toLowerCase();
        if (terminal.has(status) || idleQueue.has(status)) continue;
        if (activeRun.has(status)) return true;
        if (status === "setup_ready") {
          if (a.actualSetupStartTime || a.actualStartTime || a.actualOperationStartTime) {
            return true;
          }
          continue;
        }
        // Unknown non-terminal status — treat as blocking to stay safe
        if (!terminal.has(status)) return true;
      }
      return false;
    } catch (err) {
      console.error("[Routing] Error checking assignments:", err);
      return false;
    }
  },

  /**
   * Get all routing operations for an item
   */
  async getByItem(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      if (!itemId || isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Invalid item ID" });
      }

      console.log(`[Routing] Fetching operations for item ID: ${itemId}`);

      const routingRepo = AppDataSource.getRepository(Routing);

      // Try to query the operations using createQueryBuilder for more control
      let routings;
      try {
        // Use query builder to avoid relation loading issues
        routings = await routingRepo
          .createQueryBuilder("routing")
          .where("routing.itemId = :itemId", { itemId })
          .orderBy("routing.operationSequence", "ASC")
          .getMany();

        console.log(`[Routing] Found ${routings.length} operations for item ${itemId}`);
      } catch (queryErr: any) {
        console.error("[Routing] Database query error:", queryErr);
        console.error("[Routing] Error details:", {
          message: queryErr.message,
          code: queryErr.code,
          sqlMessage: queryErr.sqlMessage,
        });

        // If table doesn't exist, return empty array
        if (queryErr.message && (
          queryErr.message.includes("doesn't exist") ||
          queryErr.message.includes("Unknown table") ||
          queryErr.code === "ER_NO_SUCH_TABLE"
        )) {
          console.warn("[Routing] Operations table doesn't exist yet");
          return res.json({
            ok: true,
            routing: [],
            message: "Operations table not found. Please run the database migration.",
          });
        }
        throw queryErr;
      }

      // Overlay current machine rate (always use live rate, not stored historical)
      const machineRepo = AppDataSource.getRepository(Machine);
      const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
      const machineTypes = [...new Set((routings || []).map((r) => r.machineType).filter(Boolean))] as string[];
      const machineCostByType: Record<string, number> = {};
      for (const mt of machineTypes) {
        const machine = await machineRepo.findOne({ where: [{ name: mt }, { code: mt }] });
        if (machine) {
          const vars = await costVarRepo.find({ where: { machineId: machine.id } });
          const total = vars.reduce((s, v) => s + Number(v.price || 0), 0);
          machineCostByType[mt] = Math.round(total * 100) / 100;
        }
      }

      const { getOrAssignRoutingColorIndex } = await import("../services/routingColorService");
      const paletteByRoutingId = new Map<number, number>();
      for (const r of routings || []) {
        paletteByRoutingId.set(r.id, await getOrAssignRoutingColorIndex(r.id));
      }

      const categoryRepo = AppDataSource.getRepository(MachineWorkCategory);
      const allCategories = await categoryRepo.find({ order: { name: "ASC" } });
      const categoryNameById = new Map(allCategories.map((c) => [c.id, c.name]));
      const shopMachines = await machineRepo.find({
        where: { category: "machine" },
        select: ["id", "workCategoryId"],
      });
      const machineCountByCategoryId = new Map<number, number>();
      for (const m of shopMachines) {
        if (m.workCategoryId != null) {
          machineCountByCategoryId.set(
            m.workCategoryId,
            (machineCountByCategoryId.get(m.workCategoryId) ?? 0) + 1
          );
        }
      }

      let routingWithStatus = (routings || []).map((r) => {
        const currentRate =
          r.machineWorkCategoryId && !r.isSubcontracted
            ? r.hourlyCostPerHour != null
              ? Number(r.hourlyCostPerHour)
              : null
            : r.machineType && !r.isSubcontracted && machineCostByType[r.machineType] != null
              ? machineCostByType[r.machineType]
              : r.hourlyCostPerHour != null
                ? Number(r.hourlyCostPerHour)
                : null;
        return {
          id: r.id,
          itemId: r.itemId,
          colorPaletteIndex: paletteByRoutingId.get(r.id) ?? null,
          operationName: r.operationName,
          operationSequence: r.operationSequence,
          workCenterId: r.workCenterId,
          machineType: r.machineType,
          machineWorkCategoryId: r.machineWorkCategoryId ?? null,
          machineWorkCategoryName: r.machineWorkCategoryId
            ? categoryNameById.get(r.machineWorkCategoryId) ?? null
            : null,
          setupTimeMinutes: r.setupTimeMinutes,
          runtimePerUnitMinutes: r.runtimePerUnitMinutes,
          firstOffRequired: Boolean(r.firstOffRequired),
          firstOffDurationMinutes: Number(r.firstOffDurationMinutes || 0),
          firstOffCost: Number(r.firstOffCost || 0),
          notes: r.notes,
          imageUrl: r.imageUrl,
          isSubcontracted: r.isSubcontracted,
          vendorId: r.vendorId,
          expectedLeadTimeDays: r.expectedLeadTimeDays,
          assignedMachinistId: r.assignedMachinistId,
          assignedMachinistName: r.assignedMachinistName,
          hourlyCostPerHour: currentRate,
          operationStatus: null as "pending" | "in-progress" | "completed" | null,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      });

      // Operation status (Completed/In Progress) is job-specific; item routing is used by multiple jobs.
      // We no longer include operationStatus to avoid confusion - status is hidden from routing view.
      const includeStatus = false; // Disabled: was req.query.includeStatus === 'true';
      if (includeStatus && routings && routings.length > 0) {
        try {
          const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
          const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
          const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

          // Get all SalesOrderItems linked to this catalog item (limit to prevent huge queries)
          const soItems = await soItemRepo.find({
            where: { itemId: itemId },
            take: 100,
          });

          // Get all operation jobs for these SalesOrderItems
          let operationJobs: SalesOrderItemJob[] = [];
          if (soItems.length > 0) {
            const soItemIds = soItems.map(item => item.id);
            // Use query builder for better control - use relation path for where clause
            operationJobs = await jobRepo
              .createQueryBuilder("job")
              .leftJoinAndSelect("job.item", "item")
              .where("item.id IN (:...ids)", { ids: soItemIds })
              .andWhere("job.job_type = :jobType", { jobType: "Scheduling" })
              .andWhere("job.job_notes LIKE :pattern", { pattern: "%Operation:%" })
              .take(500) // Limit to prevent huge queries
              .getMany();
          }

          // Get assignments for operation jobs (with job relation loaded)
          let assignments: JobScheduleAssignment[] = [];
          if (operationJobs.length > 0) {
            const jobIds = operationJobs.map(j => j.id);
            assignments = await assignmentRepo
              .createQueryBuilder("assignment")
              .leftJoinAndSelect("assignment.job", "job")
              .where("assignment.job_id IN (:...ids)", { ids: jobIds })
              .take(1000) // Limit to prevent huge queries
              .getMany();
          }

          // Create a map of job IDs to assignments for faster lookup
          const assignmentsByJobId = new Map<number, JobScheduleAssignment[]>();
          assignments.forEach(a => {
            const jobId = a.job?.id;
            if (jobId) {
              if (!assignmentsByJobId.has(jobId)) {
                assignmentsByJobId.set(jobId, []);
              }
              assignmentsByJobId.get(jobId)!.push(a);
            }
          });

          // Map routing operations with status
          routingWithStatus = routingWithStatus.map((r) => {
            let operationStatus: "pending" | "in-progress" | "completed" | null = null;

            // Find matching operation jobs
            const matchingJobs = operationJobs.filter(job => {
              if (!job.job_notes?.includes("Operation:")) return false;
              const operationMatch = job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
              const operationName = operationMatch ? operationMatch[1].trim() : null;
              return operationName === r.operationName;
            });

            if (matchingJobs.length > 0) {
              // Get assignments for matching jobs using the map
              const jobAssignments: JobScheduleAssignment[] = [];
              matchingJobs.forEach(job => {
                const jobAssigns = assignmentsByJobId.get(job.id) || [];
                jobAssignments.push(...jobAssigns);
              });

              if (jobAssignments.length > 0) {
                const allCompleted = jobAssignments.every(a =>
                  a.schedulingStatus === "completed" || a.schedulingStatus === "cancelled"
                );
                const anyRunning = jobAssignments.some(a =>
                  a.schedulingStatus === "running" || a.schedulingStatus === "setup_ready"
                );

                if (allCompleted) {
                  operationStatus = "completed";
                } else if (anyRunning) {
                  operationStatus = "in-progress";
                } else {
                  operationStatus = "pending";
                }
              } else {
                operationStatus = "pending"; // Jobs exist but no assignments
              }
            }

            return {
              ...r,
              operationStatus,
            };
          });
        } catch (statusErr: any) {
          // If status calculation fails, log but don't break the endpoint
          console.warn(`[Routing] Error calculating operation status for item ${itemId}:`, statusErr);
          // Continue with routing data without status
        }
      }

      return res.json({
        ok: true,
        routing: routingWithStatus,
        workCategories: allCategories.map((c) => {
          const machineCount = machineCountByCategoryId.get(c.id) ?? 0;
          return {
            id: c.id,
            name: c.name,
            machineCount,
            displayName: machineCount === 0 ? `${c.name} (no machines)` : c.name,
          };
        }),
      });
    } catch (err: any) {
      console.error("[Routing] Error getting routing by item:", err);
      console.error("[Routing] Error stack:", err.stack);
      return res.status(500).json({
        ok: false,
        message: err.message || "Error fetching routing operations",
        details: process.env.NODE_ENV === 'development' ? err.stack : undefined
      });
    }
  },

  /**
   * Create a new routing operation
   */
  async create(req: Request, res: Response) {
    try {
      const {
        itemId,
        operationName,
        operationSequence,
        workCenterId,
        machineType,
        setupTimeMinutes,
        runtimePerUnitMinutes,
        notes,
      } = req.body;

      if (!itemId || operationSequence === undefined) {
        return res.status(400).json({
          ok: false,
          message: "itemId and operationSequence are required",
        });
      }
      const finalOperationName = (operationName && String(operationName).trim()) || `Operation ${operationSequence}`;

      // Check if currently has jobs assigned to machine
      const hasAssignments = await routingController.hasJobsAssignedToMachine(itemId);
      if (hasAssignments) {
        return res.status(400).json({
          ok: false,
          message: "Cannot add routing operation because this item currently has jobs assigned to machines.",
        });
      }

      // Validate item exists and is a Make item
      const itemRepo = AppDataSource.getRepository(Item);
      const item = await itemRepo.findOne({ where: { id: itemId } });
      if (!item) {
        return res.status(404).json({ ok: false, message: "Item not found" });
      }

      if (!isItemLike(item)) {
        return res.status(400).json({
          ok: false,
          message: "Routing can only be defined for Make items or Assemblies Component",
        });
      }

      const routingRepo = AppDataSource.getRepository(Routing);

      // Check if sequence already exists for this item
      const existing = await routingRepo.findOne({
        where: { itemId, operationSequence },
      });
      if (existing) {
        return res.status(400).json({
          ok: false,
          message: `Operation sequence ${operationSequence} already exists for this item`,
        });
      }

      const categoryIdFromBody = parseCategoryIdFromBody(req.body);
      const resourceForCreate = {
        workCenterId: workCenterId || null,
        machineType: machineType || null,
        machineWorkCategoryId: categoryIdFromBody === undefined ? null : categoryIdFromBody,
        isSubcontracted: Boolean(req.body.isSubcontracted),
      };
      const xorErrCreate = validateRoutingMachineOrCategoryXor(resourceForCreate);
      if (xorErrCreate) {
        return res.status(400).json({ ok: false, message: xorErrCreate });
      }
      if (resourceForCreate.machineWorkCategoryId) {
        await assertCategoryExists(resourceForCreate.machineWorkCategoryId);
      }

      let hourlyCostPerHour: number | null = null;
      if (!resourceForCreate.isSubcontracted) {
        hourlyCostPerHour = await resolveHourlyCostForRoutingResource(resourceForCreate);
      }

      const assignedMachinistId = req.body.assignedMachinistId ? Number(req.body.assignedMachinistId) : null;
      const assignedMachinistName = req.body.assignedMachinistName || null;

      const normalizedSetup = normalizeWholeMinutes(setupTimeMinutes);
      const normalizedRuntime = normalizeWholeMinutes(runtimePerUnitMinutes);
      const isSubcontractedCreate = Boolean(req.body.isSubcontracted);

      if (!isSubcontractedCreate) {
        const draftPayload = {
          machineType: resourceForCreate.machineType,
          machineWorkCategoryId: resourceForCreate.machineWorkCategoryId,
          setupTimeMinutes: normalizedSetup,
          runtimePerUnitMinutes: normalizedRuntime,
          isSubcontracted: false,
        };
        if (RoutingService.isBlankInHouseRoutingDraft(draftPayload)) {
          return res.status(400).json({
            ok: false,
            message:
              "Complete machine/process or work category, setup time, and runtime before saving this routing step.",
          });
        }
        if (!RoutingService.isInHouseRoutingOperationComplete(draftPayload)) {
          return res.status(400).json({
            ok: false,
            message:
              "Complete machine/process or work category, setup time, and runtime before saving this routing step.",
          });
        }
      }

      const routing = routingRepo.create({
        itemId,
        operationName: finalOperationName,
        operationSequence,
        workCenterId: resourceForCreate.machineWorkCategoryId ? null : workCenterId || null,
        machineType: resourceForCreate.machineWorkCategoryId ? null : machineType || null,
        machineWorkCategoryId: resourceForCreate.machineWorkCategoryId,
        setupTimeMinutes: normalizedSetup,
        runtimePerUnitMinutes: normalizedRuntime,
        firstOffRequired: Boolean(req.body.firstOffRequired || false),
        firstOffDurationMinutes: Number(req.body.firstOffDurationMinutes || 0),
        firstOffCost: Number(req.body.firstOffCost || 0),
        notes: notes || null,
        assignedMachinistId,
        assignedMachinistName,
        isSubcontracted: isSubcontractedCreate,
        vendorId: req.body.vendorId || null,
        expectedLeadTimeDays: req.body.expectedLeadTimeDays || null,
        hourlyCostPerHour,
      });

      await routingRepo.save(routing);
      const { defaultRoutingColorIndex } = await import("../services/routingColorService");
      if (routing.colorPaletteIndex == null) {
        routing.colorPaletteIndex = defaultRoutingColorIndex(routing.id);
        await routingRepo.save(routing);
      }

      if (assignedMachinistId) {
        try {
          const userRepo = AppDataSource.getRepository(User);
          const targetUser = await userRepo.findOne({ where: { id: assignedMachinistId } });
          if (targetUser) {
            const notifRepo = AppDataSource.getRepository(Notification);
            await notifRepo.save(
              notifRepo.create({
                userId: targetUser.id,
                message: `You have been assigned to routing operation "${finalOperationName}" for item "${item.itemName || item.itemId || 'Item'}".`,
                type: "routing_assignment",
                icon: "user-check",
                meta: {
                  itemId,
                  routingId: routing.id,
                  operationName: finalOperationName,
                },
                isRead: 0,
              })
            );
          }
        } catch (notifErr) {
          console.error("[Routing] Error sending machinist notification on create:", notifErr);
        }
      }

      return res.json({
        ok: true,
        routing,
        message: "Routing operation created successfully",
      });
    } catch (err: any) {
      console.error("[Routing] Error creating routing:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Update a routing operation
   */
  async update(req: Request, res: Response) {
    try {
      const routingId = Number(req.params.id);
      if (!routingId || isNaN(routingId)) {
        return res.status(400).json({ ok: false, message: "Invalid routing ID" });
      }

      const routingRepo = AppDataSource.getRepository(Routing);
      const routing = await routingRepo.findOne({ where: { id: routingId } });

      if (!routing) {
        return res.status(404).json({ ok: false, message: "Routing not found" });
      }

      const categoryIdFromBody = parseCategoryIdFromBody(req.body);
      // Check if currently has jobs assigned to machine only if resource or sequence is changing
      const isStructureChange =
        (req.body.machineType !== undefined && routing.machineType !== req.body.machineType) ||
        (categoryIdFromBody !== undefined &&
          (routing.machineWorkCategoryId ?? null) !== categoryIdFromBody) ||
        (req.body.operationSequence !== undefined && routing.operationSequence !== req.body.operationSequence);

      if (isStructureChange) {
        const hasAssignments = await routingController.hasJobsAssignedToMachine(routing.itemId);
        if (hasAssignments) {
          return res.status(400).json({
            ok: false,
            message: "Cannot change machine type or sequence because this item currently has active jobs assigned to machines.",
          });
        }
      }

      const {
        operationName,
        operationSequence,
        workCenterId,
        machineType,
        setupTimeMinutes,
        runtimePerUnitMinutes,
        notes,
      } = req.body;

      if (operationName !== undefined) routing.operationName = (operationName && String(operationName).trim()) || `Operation ${routing.operationSequence}`;
      if (operationSequence !== undefined) routing.operationSequence = operationSequence;

      const resourceBefore = {
        workCenterId: routing.workCenterId,
        machineType: routing.machineType,
        machineWorkCategoryId: routing.machineWorkCategoryId,
        isSubcontracted: routing.isSubcontracted,
      };

      if (req.body.isSubcontracted !== undefined) routing.isSubcontracted = req.body.isSubcontracted;

      const resourceInput: {
        workCenterId?: number | null;
        machineType?: string | null;
        machineWorkCategoryId?: number | null;
        isSubcontracted?: boolean;
      } = {
        workCenterId: workCenterId !== undefined ? workCenterId || null : routing.workCenterId,
        machineType: machineType !== undefined ? machineType || null : routing.machineType,
        machineWorkCategoryId:
          categoryIdFromBody !== undefined ? categoryIdFromBody : routing.machineWorkCategoryId,
        isSubcontracted: routing.isSubcontracted,
      };

      const xorErrUpdate = validateRoutingMachineOrCategoryXor(resourceInput);
      if (xorErrUpdate) {
        return res.status(400).json({ ok: false, message: xorErrUpdate });
      }
      if (resourceInput.machineWorkCategoryId) {
        await assertCategoryExists(resourceInput.machineWorkCategoryId);
      }

      applyRoutingResourceFields(routing, {
        workCenterId: resourceInput.workCenterId,
        machineType: resourceInput.machineType,
        machineWorkCategoryId: resourceInput.machineWorkCategoryId,
        isSubcontracted: resourceInput.isSubcontracted,
      });

      const machineTypeChanged =
        machineType !== undefined && resourceBefore.machineType !== routing.machineType;
      const categoryChanged =
        categoryIdFromBody !== undefined &&
        (resourceBefore.machineWorkCategoryId ?? null) !== (routing.machineWorkCategoryId ?? null);
      if (setupTimeMinutes !== undefined) routing.setupTimeMinutes = normalizeWholeMinutes(setupTimeMinutes);
      if (runtimePerUnitMinutes !== undefined) {
        routing.runtimePerUnitMinutes = normalizeWholeMinutes(runtimePerUnitMinutes);
      }
      if (req.body.firstOffRequired !== undefined) routing.firstOffRequired = Boolean(req.body.firstOffRequired);
      if (req.body.firstOffDurationMinutes !== undefined) routing.firstOffDurationMinutes = Number(req.body.firstOffDurationMinutes || 0);
      if (req.body.firstOffCost !== undefined) routing.firstOffCost = Number(req.body.firstOffCost || 0);
      if (notes !== undefined) routing.notes = notes;
      
      if (req.body.assignedMachinistId !== undefined) {
        const newMachinistId = req.body.assignedMachinistId ? Number(req.body.assignedMachinistId) : null;
        const isNewAssignment = newMachinistId && routing.assignedMachinistId !== newMachinistId;
        routing.assignedMachinistId = newMachinistId;

        if (newMachinistId) {
          try {
            const userRepo = AppDataSource.getRepository(User);
            const targetUser = await userRepo.findOne({ where: { id: newMachinistId } });
            if (targetUser) {
              routing.assignedMachinistName = req.body.assignedMachinistName || targetUser.fullName || targetUser.email;
              if (isNewAssignment) {
                const itemRepo = AppDataSource.getRepository(Item);
                const targetItem = await itemRepo.findOne({ where: { id: routing.itemId } });
                const notifRepo = AppDataSource.getRepository(Notification);
                await notifRepo.save(
                  notifRepo.create({
                    userId: targetUser.id,
                    message: `You have been assigned to routing operation "${routing.operationName}" for item "${targetItem?.itemName || targetItem?.itemId || 'Item'}".`,
                    type: "routing_assignment",
                    icon: "user-check",
                    meta: {
                      itemId: routing.itemId,
                      routingId: routing.id,
                      operationName: routing.operationName,
                    },
                    isRead: 0,
                  })
                );
              }
            }
          } catch (notifErr) {
            console.error("[Routing] Error updating machinist assignment:", notifErr);
          }
        } else {
          routing.assignedMachinistName = null;
        }
      } else if (req.body.assignedMachinistName !== undefined) {
        routing.assignedMachinistName = req.body.assignedMachinistName || null;
      }
      if (req.body.vendorId !== undefined) routing.vendorId = req.body.vendorId;
      if (req.body.expectedLeadTimeDays !== undefined) routing.expectedLeadTimeDays = req.body.expectedLeadTimeDays;

      // Set hourly cost: when null + resource set, resource changed, or refreshHourlyCost=true
      const refreshRequested = req.body.refreshHourlyCost === true || req.body.refreshHourlyCost === "true";
      const hasCodingResource =
        Boolean(routing.machineType) ||
        (routing.machineWorkCategoryId != null && Number(routing.machineWorkCategoryId) > 0);
      const shouldRefreshCost =
        !routing.isSubcontracted &&
        hasCodingResource &&
        (routing.hourlyCostPerHour == null ||
          machineTypeChanged ||
          categoryChanged ||
          refreshRequested);
      if (shouldRefreshCost) {
        routing.hourlyCostPerHour = await resolveHourlyCostForRoutingResource({
          workCenterId: routing.workCenterId,
          machineType: routing.machineType,
          machineWorkCategoryId: routing.machineWorkCategoryId,
          isSubcontracted: routing.isSubcontracted,
        });
      }

      const updateFieldValidation = RoutingService.validateRoutingTimeFieldsInRequest({
        setupTimeMinutes: setupTimeMinutes !== undefined ? routing.setupTimeMinutes : undefined,
        runtimePerUnitMinutes:
          runtimePerUnitMinutes !== undefined ? routing.runtimePerUnitMinutes : undefined,
      });
      if (!updateFieldValidation.valid) {
        return res.status(400).json({
          ok: false,
          message: updateFieldValidation.errors[0] || "Invalid routing operation",
          errors: updateFieldValidation.errors,
        });
      }

      await routingRepo.save(routing);

      return res.json({
        ok: true,
        routing,
        message: "Routing operation updated successfully",
      });
    } catch (err: any) {
      console.error("[Routing] Error updating routing:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Delete a routing operation
   */
  async delete(req: Request, res: Response) {
    try {
      const routingId = Number(req.params.id);
      if (!routingId || isNaN(routingId)) {
        return res.status(400).json({ ok: false, message: "Invalid routing ID" });
      }

      const routingRepo = AppDataSource.getRepository(Routing);
      const routing = await routingRepo.findOne({ where: { id: routingId } });

      if (!routing) {
        return res.status(404).json({ ok: false, message: "Routing not found" });
      }

      // Check if currently has jobs assigned to machine
      const hasAssignments = await routingController.hasJobsAssignedToMachine(routing.itemId);
      if (hasAssignments) {
        return res.status(400).json({
          ok: false,
          message: "Cannot delete routing operation because this item currently has jobs assigned to machines.",
        });
      }

      const itemId = routing.itemId;
      await routingRepo.remove(routing);

      // Reorder remaining operations to fill gaps
      const remaining = await routingRepo.find({
        where: { itemId },
        order: { operationSequence: "ASC" },
      });

      for (let i = 0; i < remaining.length; i++) {
        remaining[i].operationSequence = i + 1;
        await routingRepo.save(remaining[i]);
      }

      return res.json({
        ok: true,
        message: "Routing operation deleted successfully",
      });
    } catch (err: any) {
      console.error("[Routing] Error deleting routing:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Reorder routing operations
   */
  async reorder(req: Request, res: Response) {
    try {
      const { itemId, operations } = req.body;

      if (!itemId) {
        return res.status(400).json({
          ok: false,
          message: "itemId is required",
        });
      }

      // Check if currently has jobs assigned to machine
      const hasAssignments = await routingController.hasJobsAssignedToMachine(itemId);
      if (hasAssignments) {
        return res.status(400).json({
          ok: false,
          message:
            "Cannot reorder routing while a job for this item is running, paused, or in active setup on a machine. Completed jobs keep their original sequence.",
        });
      }

      // Allow empty operations array (user might want to clear all routing)
      if (!Array.isArray(operations)) {
        return res.status(400).json({
          ok: false,
          message: "operations must be an array",
        });
      }

      // Only validate sequence if there are operations
      if (operations.length > 0) {
        const validation = await RoutingService.validateRoutingSequence(itemId, operations);
        if (!validation.valid) {
          return res.status(400).json({
            ok: false,
            message: "Invalid routing sequence",
            errors: validation.errors,
          });
        }
      }

      const routingRepo = AppDataSource.getRepository(Routing);
      const { defaultRoutingColorIndex, resolveRoutingSequenceColorCollisions } = await import(
        "../services/routingColorService"
      );

      const existing = await routingRepo.find({ where: { itemId } });
      const existingById = new Map(existing.map((r) => [r.id, r]));
      const incomingIds = new Set(
        operations.filter((op: any) => op.id != null).map((op: any) => Number(op.id))
      );

      for (const row of existing) {
        if (!incomingIds.has(row.id)) {
          await routingRepo.delete(row.id);
        }
      }

      const saved: Routing[] = [];
      for (const op of operations) {
        const paletteRaw = op.colorPaletteIndex ?? op.color_palette_index;
        const paletteIndex =
          paletteRaw != null && paletteRaw !== ""
            ? Number(paletteRaw) % 8
            : null;

        const hasCategoryField =
          Object.prototype.hasOwnProperty.call(op, "machineWorkCategoryId") ||
          Object.prototype.hasOwnProperty.call(op, "machine_work_category_id");
        const categoryIdRaw = hasCategoryField
          ? op.machineWorkCategoryId ?? op.machine_work_category_id
          : undefined;
        const categoryId =
          categoryIdRaw != null && categoryIdRaw !== ""
            ? Number(categoryIdRaw)
            : categoryIdRaw === null || categoryIdRaw === ""
              ? null
              : undefined;
        const useCategory =
          categoryId != null && categoryId !== undefined && Number.isFinite(categoryId) && categoryId > 0;
        const hasMachineField =
          Object.prototype.hasOwnProperty.call(op, "machineType") ||
          Object.prototype.hasOwnProperty.call(op, "workCenterId");
        const machineTypeVal = hasMachineField ? op.machineType || null : undefined;
        const workCenterVal = hasMachineField ? op.workCenterId || null : undefined;

        if (op.id != null && existingById.has(Number(op.id))) {
          const row = existingById.get(Number(op.id))!;
          const nextCategoryId = hasCategoryField
            ? useCategory
              ? categoryId
              : null
            : row.machineWorkCategoryId;
          const nextMachineType = hasCategoryField && useCategory
            ? null
            : hasMachineField
              ? machineTypeVal
              : row.machineType;
          const nextWorkCenter = hasCategoryField && useCategory
            ? null
            : hasMachineField
              ? workCenterVal
              : row.workCenterId;
          routingRepo.merge(row, {
            operationName: op.operationName,
            operationSequence: op.operationSequence,
            workCenterId: nextWorkCenter,
            machineType: nextMachineType,
            machineWorkCategoryId: nextCategoryId,
            setupTimeMinutes: op.setupTimeMinutes || 0,
            runtimePerUnitMinutes: op.runtimePerUnitMinutes || 0,
            firstOffRequired: op.firstOffRequired || false,
            firstOffDurationMinutes: op.firstOffDurationMinutes || 0,
            firstOffCost: op.firstOffCost || 0,
            notes: op.notes || null,
            imageUrl: op.imageUrl || null,
            isSubcontracted: op.isSubcontracted || false,
            vendorId: op.vendorId || null,
            expectedLeadTimeDays: op.expectedLeadTimeDays || null,
            hourlyCostPerHour: op.hourlyCostPerHour ?? null,
            assignedMachinistId: op.assignedMachinistId ?? null,
            assignedMachinistName: op.assignedMachinistName ?? null,
            colorPaletteIndex:
              paletteIndex ??
              (row.colorPaletteIndex != null ? row.colorPaletteIndex : defaultRoutingColorIndex(row.id)),
          });
          saved.push(await routingRepo.save(row));
        } else {
          const newCategoryId = hasCategoryField && useCategory ? categoryId : hasCategoryField ? null : null;
          const newMachineType =
            hasCategoryField && useCategory ? null : hasMachineField ? machineTypeVal : op.machineType || null;
          const newWorkCenter =
            hasCategoryField && useCategory ? null : hasMachineField ? workCenterVal : op.workCenterId || null;
          const created = routingRepo.create({
            itemId,
            operationName: op.operationName,
            operationSequence: op.operationSequence,
            workCenterId: newWorkCenter,
            machineType: newMachineType,
            machineWorkCategoryId: newCategoryId,
            setupTimeMinutes: op.setupTimeMinutes || 0,
            runtimePerUnitMinutes: op.runtimePerUnitMinutes || 0,
            firstOffRequired: op.firstOffRequired || false,
            firstOffDurationMinutes: op.firstOffDurationMinutes || 0,
            firstOffCost: op.firstOffCost || 0,
            notes: op.notes || null,
            imageUrl: op.imageUrl || null,
            isSubcontracted: op.isSubcontracted || false,
            vendorId: op.vendorId || null,
            expectedLeadTimeDays: op.expectedLeadTimeDays || null,
            hourlyCostPerHour: op.hourlyCostPerHour ?? null,
            assignedMachinistId: op.assignedMachinistId ?? null,
            assignedMachinistName: op.assignedMachinistName ?? null,
            colorPaletteIndex: paletteIndex,
          });
          const row = await routingRepo.save(created);
          if (row.colorPaletteIndex == null) {
            row.colorPaletteIndex = defaultRoutingColorIndex(row.id);
            await routingRepo.save(row);
          }
          saved.push(row);
        }
      }

      await resolveRoutingSequenceColorCollisions(
        itemId,
        req.body.movedRoutingId != null ? Number(req.body.movedRoutingId) : null
      );

      const routing = await routingRepo.find({ where: { itemId }, order: { operationSequence: "ASC" } });

      return res.json({
        ok: true,
        routing,
        message: "Routing operations reordered successfully",
      });
    } catch (err: any) {
      console.error("[Routing] Error reordering routing:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Get all operation templates (system defaults + user created + scheduling processes)
   */
  async getTemplates(req: Request, res: Response) {
    try {
      const templateRepo = AppDataSource.getRepository(OperationTemplate);
      const machineRepo = AppDataSource.getRepository(Machine);

      // Check if table exists by trying to count
      try {
        await templateRepo.count();
      } catch (tableErr: any) {
        console.error("[Routing] Table operation_templates might not exist:", tableErr.message);
        return res.json({
          ok: true,
          templates: [],
          message: "Templates table not found. Please run the database migration.",
        });
      }

      // Fetch all active machines/processes/subcontractors from scheduling
      const allMachines = await machineRepo.find({
        where: { isActive: true },
        order: { name: "ASC" },
      });

      // Machines
      const machineItems = allMachines
        .filter((m) => m.category === "machine")
        .map((m) => ({
          id: `machine-${m.id}`,
          operationName: m.name,
          machineType: m.name,
          defaultSetupTimeMinutes: m.setupTimeMinutes || 0,
          defaultRuntimePerUnitMinutes: 0,
          isSystemDefault: false,
          _category: "machines",
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        }));

      // Processes (from scheduling) + saved operation templates
      const savedTemplates = await templateRepo
        .createQueryBuilder("template")
        .orderBy("template.isSystemDefault", "DESC")
        .addOrderBy("template.operationName", "ASC")
        .getMany();

      const processItems = allMachines
        .filter((m) => m.category === "process")
        .map((m) => ({
          id: `process-${m.id}`,
          operationName: m.name,
          machineType: m.name,
          defaultSetupTimeMinutes: m.setupTimeMinutes || 0,
          defaultRuntimePerUnitMinutes: 0,
          isSystemDefault: false,
          _category: "processes",
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        }));

      // Merge saved operation templates into processes (avoid name duplicates)
      const processNames = new Set(processItems.map((p) => p.operationName.toLowerCase()));
      const templateProcesses = savedTemplates
        .filter((t) => !processNames.has(t.operationName.toLowerCase()))
        .map((t) => ({ ...t, _category: "processes" }));

      // Subcontractors
      const subcontractorItems = allMachines
        .filter((m) => m.category === "subcontractor")
        .map((m) => ({
          id: `sub-${m.id}`,
          operationName: m.name,
          machineType: m.name,
          defaultSetupTimeMinutes: m.setupTimeMinutes || 0,
          defaultRuntimePerUnitMinutes: 0,
          isSystemDefault: false,
          _category: "subcontractors",
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        }));

      return res.json({
        ok: true,
        templates: [...machineItems, ...processItems, ...templateProcesses, ...subcontractorItems],
      });
    } catch (err: any) {
      console.error("[Routing] Error getting templates:", err);
      return res.status(500).json({
        ok: false,
        message: err.message || "Error loading templates. Please ensure the operation_templates table exists."
      });
    }
  },


  /**
   * Create a new operation template
   */
  async createTemplate(req: Request, res: Response) {
    try {
      const {
        operationName,
        machineType,
        defaultSetupTimeMinutes,
        defaultRuntimePerUnitMinutes,
      } = req.body;

      if (!operationName) {
        return res.status(400).json({
          ok: false,
          message: "operationName is required",
        });
      }

      const userId = (req as any).userId || null;
      const templateRepo = AppDataSource.getRepository(OperationTemplate);

      const template = templateRepo.create({
        operationName,
        machineType: machineType || null,
        defaultSetupTimeMinutes: defaultSetupTimeMinutes || 0,
        defaultRuntimePerUnitMinutes: defaultRuntimePerUnitMinutes || 0,
        createdBy: userId,
        isSystemDefault: false,
      });

      await templateRepo.save(template);

      return res.json({
        ok: true,
        template,
        message: "Operation template created successfully",
      });
    } catch (err: any) {
      console.error("[Routing] Error creating template:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** List saved full routing sequence templates */
  async listSequenceTemplates(_req: Request, res: Response) {
    try {
      const templates = await routingTemplateService.list();
      return res.json({ ok: true, templates });
    } catch (err: any) {
      console.error("[Routing] Error listing sequence templates:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Get one routing sequence template */
  async getSequenceTemplate(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id || isNaN(id)) {
        return res.status(400).json({ ok: false, message: "Invalid template ID" });
      }
      const template = await routingTemplateService.getById(id);
      return res.json({ ok: true, template });
    } catch (err: any) {
      const status = err.message === "Routing template not found" ? 404 : 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /** Create a routing sequence template from explicit steps */
  async createSequenceTemplate(req: Request, res: Response) {
    try {
      const { name, description, routingNotes, steps } = req.body;
      const template = await routingTemplateService.create({
        name,
        description,
        routingNotes,
        steps: Array.isArray(steps) ? steps : [],
        createdBy: (req as any).userId || null,
      });
      return res.json({ ok: true, template, message: "Routing template saved" });
    } catch (err: any) {
      const status = err.statusCode === 409 ? 409 : 400;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /** Save the current item's routing as a reusable template */
  async saveSequenceTemplateFromItem(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      if (!itemId || isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Invalid item ID" });
      }
      const { name, description, includeRoutingNotes } = req.body;
      const template = await routingTemplateService.saveFromItem(itemId, {
        name,
        description,
        includeRoutingNotes: Boolean(includeRoutingNotes),
        createdBy: (req as any).userId || null,
      });
      return res.json({ ok: true, template, message: "Routing saved as template" });
    } catch (err: any) {
      const status = err.statusCode === 409 ? 409 : 400;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /** Apply a saved routing template to an item */
  async applySequenceTemplate(req: Request, res: Response) {
    try {
      const templateId = Number(req.params.templateId);
      const itemId = Number(req.params.itemId);
      if (!templateId || isNaN(templateId) || !itemId || isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Invalid template or item ID" });
      }

      const hasAssignments = await routingController.hasJobsAssignedToMachine(itemId);
      if (hasAssignments) {
        return res.status(400).json({
          ok: false,
          message:
            "Cannot apply routing template because this item currently has jobs assigned to machines.",
        });
      }

      const mode = req.body?.mode === "append" ? "append" : "replace";
      const result = await routingTemplateService.applyToItem(templateId, itemId, mode, {
        applyRoutingNotes: Boolean(req.body?.applyRoutingNotes),
      });
      return res.json({
        ok: true,
        ...result,
        message: `Applied ${result.appliedSteps} operation(s) from template`,
      });
    } catch (err: any) {
      const status = err.message === "Routing template not found" ? 404 : 400;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /** Delete a routing sequence template */
  async deleteSequenceTemplate(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id || isNaN(id)) {
        return res.status(400).json({ ok: false, message: "Invalid template ID" });
      }
      await routingTemplateService.delete(id);
      return res.json({ ok: true, message: "Routing template deleted" });
    } catch (err: any) {
      const status = err.message === "Routing template not found" ? 404 : 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  /**
   * Upload image for a routing operation
   */
  async uploadImage(req: Request, res: Response) {
    try {
      const routingId = Number(req.params.id);
      const file = (req as any).file;

      if (!routingId || isNaN(routingId)) {
        return res.status(400).json({ ok: false, message: "Invalid routing ID" });
      }

      if (!file) {
        return res.status(400).json({ ok: false, message: "No file uploaded" });
      }

      const routingRepo = AppDataSource.getRepository(Routing);
      const routing = await routingRepo.findOne({ where: { id: routingId } });

      if (!routing) {
        return res.status(404).json({ ok: false, message: "Routing operation not found" });
      }

      // Delete old image if exists
      if (routing.imageUrl) {
        const oldImagePath = path.join(__dirname, "../..", routing.imageUrl);
        if (fs.existsSync(oldImagePath)) {
          try {
            fs.unlinkSync(oldImagePath);
          } catch (err) {
            console.warn(`[Routing] Failed to delete old image: ${oldImagePath}`, err);
          }
        }
      }

      // Save new image path
      const filePath = `/uploads/routing-images/${file.filename}`;
      routing.imageUrl = filePath;
      await routingRepo.save(routing);

      return res.json({
        ok: true,
        message: "Image uploaded successfully",
        image_url: filePath,
        routing,
      });
    } catch (err: any) {
      console.error("[Routing] Error uploading image:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};

