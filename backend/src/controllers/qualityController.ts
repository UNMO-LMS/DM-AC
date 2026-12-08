import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { QualityInspection } from "../entity/QualityInspection";
import { QualityInspectionChecklist } from "../entity/QualityInspectionChecklist";
import { QualityInspectionTest } from "../entity/QualityInspectionTest";
import { QualityNonConformance } from "../entity/QualityNonConformance";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Item } from "../entity/Item";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { Like, In } from "typeorm";
import { logRecordHistory, resolveActorName } from "../services/recordHistoryService";
import {
  allocateNextInspectionNumber,
  withCollisionRetry,
} from "../utils/sequenceGenerator";

type QualityAction = "created" | "updated" | "deleted" | "approved" | "rejected";

async function broadcastQualityNotification(
  inspection: any,
  action: QualityAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = inspection.inspectionNumber || "Inspection";
    let message = "";
    switch (action) {
      case "created":
        message = `🔍 New quality inspection created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔍 Quality inspection updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔍 Quality inspection deleted by ${actorName}: ${identifier}`;
        break;
      case "approved":
        message = `✅ Quality inspection approved by ${actorName}: ${identifier}`;
        break;
      case "rejected":
        message = `❌ Quality inspection rejected by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "quality_inspection",
        icon: "🔍",
        meta: { inspectionId: inspection.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Quality inspection notification error:", err);
  }
}

function generateInspectionNumber(year: number, sequence: number): string {
  return `QC-${year}-${String(sequence).padStart(4, "0")}`;
}

async function getNextInspectionNumber(): Promise<string> {
  return await allocateNextInspectionNumber();
}

export const qualityController = {
  async getNextInspectionNumber(_req: Request, res: Response) {
    try {
      const nextNumber = await getNextInspectionNumber();
      return res.json({ ok: true, nextNumber });
    } catch (err: any) {
      console.error("Error fetching next inspection number:", err);
      return res.status(500).json({ ok: false, message: err.message || "Error fetching next inspection number" });
    }
  },
  async createInspection(req: Request, res: Response) {
    try {
      const body = req.body;
      let inspectionId: number = 0;
      const isCustom = Boolean(body.is_custom_number);
      const requestedNumber = (body.inspection_number || "").trim() || null;

      try {
        await withCollisionRetry(async (attempt) => {
          await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
            const repo = transactionalEntityManager.getRepository(QualityInspection);
            const checklistRepo = transactionalEntityManager.getRepository(QualityInspectionChecklist);
            const testRepo = transactionalEntityManager.getRepository(QualityInspectionTest);
            const ncrRepo = transactionalEntityManager.getRepository(QualityNonConformance);

            const inspectionNumber = await allocateNextInspectionNumber({
              manager: transactionalEntityManager,
              requestedNumber: attempt === 1 ? requestedNumber : null,
              isCustom,
            });

            const inspection = repo.create({
              inspectionNumber,
          inspectionType: body.inspection_type || "Incoming",
          status: body.status || "Draft",
          priority: body.priority || "Medium",
          inspectorName: body.inspector_name || "",
          inspectedByUserId: body.inspected_by_user_id || null,
          inspectionDate: body.inspection_date ? new Date(body.inspection_date) : new Date(),
          scheduledDate: body.scheduled_date ? new Date(body.scheduled_date) : null,
          completionDate: body.completion_date ? new Date(body.completion_date) : null,
          relatedPurchaseOrderId: body.related_purchase_order_id || null,
          relatedPurchaseOrderItemId: body.related_purchase_order_item_id || null,
          relatedJobId: body.related_job_id || null,
          relatedSalesOrderId: body.related_sales_order_id || null,
          relatedSalesOrderItemId: body.related_sales_order_item_id || null,
          relatedItemId: body.related_item_id || null,
          itemNumber: body.item_number || "",
          itemDescription: body.item_description || null,
          batchNumber: body.batch_number || null,
          lotNumber: body.lot_number || null,
          quantityInspected: Number(body.quantity_inspected || 0),
          quantityPassed: Number(body.quantity_passed || 0),
          quantityFailed: Number(body.quantity_failed || 0),
          sampleSize: Number(body.sample_size || 0),
          sampleMethod: body.sample_method || null,
          overallResult: body.overall_result || null,
          defectCount: Number(body.defect_count || 0),
          criticalDefects: Number(body.critical_defects || 0),
          majorDefects: Number(body.major_defects || 0),
          minorDefects: Number(body.minor_defects || 0),
          notes: body.notes || null,
          recommendations: body.recommendations || null,
          correctiveActions: body.corrective_actions || null,
          attachments: body.attachments ? JSON.stringify(body.attachments) : null,
        });

        await repo.save(inspection);
        inspectionId = inspection.id;

        if (Array.isArray(body.checklist_items)) {
          const checklistItems = body.checklist_items.map((item: any, index: number) =>
            checklistRepo.create({
              inspectionId: inspection.id,
              checklistItemName: item.checklist_item_name || "",
              checklistItemType: item.checklist_item_type || "Yes/No",
              requirement: item.requirement || null,
              result: item.result || null,
              passed: Boolean(item.passed || false),
              notes: item.notes || null,
              sequence: item.sequence !== undefined ? Number(item.sequence) : index,
            })
          );
          await checklistRepo.save(checklistItems);
        }

        if (Array.isArray(body.tests)) {
          const tests = body.tests.map((test: any, index: number) =>
            testRepo.create({
              inspectionId: inspection.id,
              testName: test.test_name || "",
              testType: test.test_type || null,
              specification: test.specification || null,
              measuredValue: test.measured_value || null,
              unit: test.unit || null,
              tolerance: test.tolerance || null,
              result: test.result || null,
              notes: test.notes || null,
              sequence: test.sequence !== undefined ? Number(test.sequence) : index,
            })
          );
          await testRepo.save(tests);
        }

        if (Array.isArray(body.non_conformances)) {
          const ncrs = body.non_conformances.map((ncr: any) =>
            ncrRepo.create({
              inspectionId: inspection.id,
              defectType: ncr.defect_type || "Minor",
              defectDescription: ncr.defect_description || "",
              defectLocation: ncr.defect_location || null,
              quantityAffected: Number(ncr.quantity_affected || 0),
              rootCause: ncr.root_cause || null,
              correctiveAction: ncr.corrective_action || null,
              status: ncr.status || "Open",
              assignedTo: ncr.assigned_to || null,
              resolutionDate: ncr.resolution_date ? new Date(ncr.resolution_date) : null,
            })
          );
          await ncrRepo.save(ncrs);
        }

        // In-app broadcast runs AFTER commit (see below).
          });
        });
      } catch (allocErr: any) {
        if (allocErr.isCustomDuplicate || allocErr.message === "Inspection number already exists") {
          return res.status(400).json({ ok: false, message: "Inspection number already exists" });
        }
        throw allocErr;
      }

      const inspection = await AppDataSource.getRepository(QualityInspection).findOne({
        where: { id: inspectionId },
      });

      if (inspection) {
        try {
          const userId = (req as any).userId || null;
          await broadcastQualityNotification(inspection, "created", userId);
        } catch (broadcastErr) {
          console.error(
            "[Quality] create in-app broadcast failed (inspection exists):",
            broadcastErr
          );
        }

        const actorUserId = (req as any).userId || body.inspected_by_user_id || null;
        const actorName = await resolveActorName(actorUserId, null);
        await logRecordHistory({
          recordType: "quality-inspection",
          recordId: inspection.id,
          action: "created",
          userId: actorUserId,
          fallbackName: actorName || null,
        });
      }

      return res.json({
        success: true,
        message: "Quality inspection created",
        data: { id: inspection?.id, inspectionNumber: inspection?.inspectionNumber },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async getAllInspections(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(QualityInspection);
      const {
        status,
        inspection_type,
        inspector,
        item,
        start_date,
        end_date,
        search,
        limit,
        offset,
      } = req.query;

      const queryBuilder = repo
        .createQueryBuilder("inspection")
        .leftJoinAndSelect("inspection.relatedPurchaseOrder", "po")
        .leftJoinAndSelect("po.vendor", "vendor")
        .leftJoinAndSelect("inspection.relatedJob", "job")
        .leftJoinAndSelect("inspection.relatedSalesOrder", "so")
        .leftJoinAndSelect("inspection.relatedItem", "item")
        .leftJoinAndSelect("inspection.inspectedByUser", "user")
        .orderBy("inspection.createdAt", "DESC");

      if (status) {
        queryBuilder.andWhere("inspection.status = :status", { status });
      }

      if (inspection_type) {
        queryBuilder.andWhere("inspection.inspectionType = :inspection_type", {
          inspection_type,
        });
      }

      if (inspector) {
        queryBuilder.andWhere("inspection.inspectorName LIKE :inspector", {
          inspector: `%${inspector}%`,
        });
      }

      if (item) {
        queryBuilder.andWhere(
          "(inspection.itemNumber LIKE :item OR inspection.itemDescription LIKE :item)",
          { item: `%${item}%` }
        );
      }

      if (start_date) {
        queryBuilder.andWhere("inspection.inspectionDate >= :start_date", {
          start_date: new Date(start_date as string),
        });
      }

      if (end_date) {
        queryBuilder.andWhere("inspection.inspectionDate <= :end_date", {
          end_date: new Date(end_date as string),
        });
      }

      if (search) {
        queryBuilder.andWhere(
          "(inspection.inspectionNumber LIKE :search OR inspection.itemNumber LIKE :search OR inspection.batchNumber LIKE :search OR inspection.lotNumber LIKE :search)",
          { search: `%${search}%` }
        );
      }

      const total = await queryBuilder.getCount();

      if (limit) {
        queryBuilder.limit(Number(limit));
      }
      if (offset) {
        queryBuilder.offset(Number(offset));
      }

      const inspections = await queryBuilder.getMany();

      const formattedInspections = inspections.map((insp) => {
        let relatedDocument = null;
        if (insp.relatedPurchaseOrder) {
          relatedDocument = {
            type: "Purchase Order",
            id: insp.relatedPurchaseOrder.id,
            number: insp.relatedPurchaseOrder.poNumber,
          };
        } else if (insp.relatedJob) {
          relatedDocument = {
            type: "Job",
            id: insp.relatedJob.id,
            number: `Job #${insp.relatedJob.id}`,
          };
        } else if (insp.relatedSalesOrder) {
          relatedDocument = {
            type: "Sales Order",
            id: insp.relatedSalesOrder.id,
            number: insp.relatedSalesOrder.sales_order_number,
          };
        }

        return {
          ...insp,
          relatedDocument,
          inspected_by_user_name: insp.inspectedByUser?.fullName || null,
        };
      });

      return res.json({
        success: true,
        data: formattedInspections,
        total,
        limit: limit ? Number(limit) : null,
        offset: offset ? Number(offset) : null,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async getInspectionById(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspection = await repo.findOne({
        where: { id },
        relations: [
          "relatedPurchaseOrder",
          "relatedPurchaseOrderItem",
          "relatedJob",
          "relatedSalesOrder",
          "relatedSalesOrderItem",
          "relatedItem",
          "inspectedByUser",
          "checklistItems",
          "tests",
          "nonConformances",
        ],
      });

      if (!inspection) {
        return res.status(404).json({ success: false, message: "Inspection not found" });
      }

      let relatedDocument = null;
      if (inspection.relatedPurchaseOrder) {
        relatedDocument = {
          type: "Purchase Order",
          id: inspection.relatedPurchaseOrder.id,
          number: inspection.relatedPurchaseOrder.poNumber,
        };
      } else if (inspection.relatedJob) {
        relatedDocument = {
          type: "Job",
          id: inspection.relatedJob.id,
          number: `Job #${inspection.relatedJob.id}`,
        };
      } else if (inspection.relatedSalesOrder) {
        relatedDocument = {
          type: "Sales Order",
          id: inspection.relatedSalesOrder.id,
          number: inspection.relatedSalesOrder.sales_order_number,
        };
      }

      const attachments = inspection.attachments
        ? JSON.parse(inspection.attachments)
        : [];

      return res.json({
        success: true,
        data: {
          ...inspection,
          relatedDocument,
          attachments,
          inspected_by_user_name: inspection.inspectedByUser?.fullName || null,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async updateInspection(req: Request, res: Response) {
    try {
      const inspectionId = Number(req.params.id);

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const repo = transactionalEntityManager.getRepository(QualityInspection);
        const checklistRepo = transactionalEntityManager.getRepository(QualityInspectionChecklist);
        const testRepo = transactionalEntityManager.getRepository(QualityInspectionTest);
        const ncrRepo = transactionalEntityManager.getRepository(QualityNonConformance);

        const inspection = await repo.findOne({ where: { id: inspectionId } });
        if (!inspection) throw new Error("Inspection not found");

        const body = req.body;

        repo.merge(inspection, {
          inspectionType: body.inspection_type ?? inspection.inspectionType,
          status: body.status ?? inspection.status,
          priority: body.priority ?? inspection.priority,
          inspectorName: body.inspector_name ?? inspection.inspectorName,
          inspectedByUserId: body.inspected_by_user_id ?? inspection.inspectedByUserId,
          inspectionDate: body.inspection_date
            ? new Date(body.inspection_date)
            : inspection.inspectionDate,
          scheduledDate: body.scheduled_date
            ? new Date(body.scheduled_date)
            : inspection.scheduledDate,
          completionDate: body.completion_date
            ? new Date(body.completion_date)
            : inspection.completionDate,
          relatedPurchaseOrderId: body.related_purchase_order_id ?? inspection.relatedPurchaseOrderId,
          relatedPurchaseOrderItemId:
            body.related_purchase_order_item_id ?? inspection.relatedPurchaseOrderItemId,
          relatedJobId: body.related_job_id ?? inspection.relatedJobId,
          relatedSalesOrderId: body.related_sales_order_id ?? inspection.relatedSalesOrderId,
          relatedSalesOrderItemId:
            body.related_sales_order_item_id ?? inspection.relatedSalesOrderItemId,
          relatedItemId: body.related_item_id ?? inspection.relatedItemId,
          itemNumber: body.item_number ?? inspection.itemNumber,
          itemDescription: body.item_description ?? inspection.itemDescription,
          batchNumber: body.batch_number ?? inspection.batchNumber,
          lotNumber: body.lot_number ?? inspection.lotNumber,
          quantityInspected:
            body.quantity_inspected !== undefined
              ? Number(body.quantity_inspected)
              : inspection.quantityInspected,
          quantityPassed:
            body.quantity_passed !== undefined
              ? Number(body.quantity_passed)
              : inspection.quantityPassed,
          quantityFailed:
            body.quantity_failed !== undefined
              ? Number(body.quantity_failed)
              : inspection.quantityFailed,
          sampleSize:
            body.sample_size !== undefined ? Number(body.sample_size) : inspection.sampleSize,
          sampleMethod: body.sample_method ?? inspection.sampleMethod,
          overallResult: body.overall_result ?? inspection.overallResult,
          defectCount:
            body.defect_count !== undefined ? Number(body.defect_count) : inspection.defectCount,
          criticalDefects:
            body.critical_defects !== undefined
              ? Number(body.critical_defects)
              : inspection.criticalDefects,
          majorDefects:
            body.major_defects !== undefined ? Number(body.major_defects) : inspection.majorDefects,
          minorDefects:
            body.minor_defects !== undefined
              ? Number(body.minor_defects)
              : inspection.minorDefects,
          notes: body.notes !== undefined ? body.notes : inspection.notes,
          recommendations:
            body.recommendations !== undefined
              ? body.recommendations
              : inspection.recommendations,
          correctiveActions:
            body.corrective_actions !== undefined
              ? body.corrective_actions
              : inspection.correctiveActions,
          attachments: body.attachments
            ? JSON.stringify(body.attachments)
            : inspection.attachments,
        });

        await repo.save(inspection);

        if (Array.isArray(body.checklist_items)) {
          const existingItems = await checklistRepo.find({
            where: { inspectionId: inspection.id },
          });
          await checklistRepo.remove(existingItems);

          const checklistItems = body.checklist_items.map((item: any, index: number) =>
            checklistRepo.create({
              inspectionId: inspection.id,
              checklistItemName: item.checklist_item_name || "",
              checklistItemType: item.checklist_item_type || "Yes/No",
              requirement: item.requirement || null,
              result: item.result || null,
              passed: Boolean(item.passed || false),
              notes: item.notes || null,
              sequence: item.sequence !== undefined ? Number(item.sequence) : index,
            })
          );
          await checklistRepo.save(checklistItems);
        }

        if (Array.isArray(body.tests)) {
          const existingTests = await testRepo.find({ where: { inspectionId: inspection.id } });
          await testRepo.remove(existingTests);

          const tests = body.tests.map((test: any, index: number) =>
            testRepo.create({
              inspectionId: inspection.id,
              testName: test.test_name || "",
              testType: test.test_type || null,
              specification: test.specification || null,
              measuredValue: test.measured_value || null,
              unit: test.unit || null,
              tolerance: test.tolerance || null,
              result: test.result || null,
              notes: test.notes || null,
              sequence: test.sequence !== undefined ? Number(test.sequence) : index,
            })
          );
          await testRepo.save(tests);
        }

        if (Array.isArray(body.non_conformances)) {
          const existingNcrs = await ncrRepo.find({ where: { inspectionId: inspection.id } });
          await ncrRepo.remove(existingNcrs);

          const ncrs = body.non_conformances.map((ncr: any) =>
            ncrRepo.create({
              inspectionId: inspection.id,
              defectType: ncr.defect_type || "Minor",
              defectDescription: ncr.defect_description || "",
              defectLocation: ncr.defect_location || null,
              quantityAffected: Number(ncr.quantity_affected || 0),
              rootCause: ncr.root_cause || null,
              correctiveAction: ncr.corrective_action || null,
              status: ncr.status || "Open",
              assignedTo: ncr.assigned_to || null,
              resolutionDate: ncr.resolution_date ? new Date(ncr.resolution_date) : null,
            })
          );
          await ncrRepo.save(ncrs);
        }

        // In-app broadcast runs AFTER commit (see below).
      });

      const updatedInspection = await AppDataSource.getRepository(QualityInspection).findOne({
        where: { id: inspectionId },
      });

      if (updatedInspection) {
        try {
          const userId = (req as any).userId || null;
          await broadcastQualityNotification(updatedInspection, "updated", userId);
        } catch (broadcastErr) {
          console.error(
            "[Quality] update in-app broadcast failed (inspection update committed):",
            broadcastErr
          );
        }
      }
      if (updatedInspection) {
        const actorUserId = (req as any).userId || req.body.inspected_by_user_id || null;
        const actorName = await resolveActorName(actorUserId, null);
        await logRecordHistory({
          recordType: "quality-inspection",
          recordId: updatedInspection.id,
          action: "updated",
          userId: actorUserId,
          fallbackName: actorName || null,
        });
      }

      return res.json({
        success: true,
        message: "Quality inspection updated",
        data: updatedInspection,
      });
    } catch (err: any) {
      const status = err.message === "Inspection not found" ? 404 : 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  },

  async deleteInspection(req: Request, res: Response) {
    try {
      const inspectionId = Number(req.params.id);

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const repo = transactionalEntityManager.getRepository(QualityInspection);
        const inspection = await repo.findOne({ where: { id: inspectionId } });
        if (!inspection) throw new Error("Inspection not found");

        const userId = (req as any).userId || null;
        await broadcastQualityNotification(inspection, "deleted", userId);
        await repo.delete(inspectionId);
      });

      return res.json({ success: true, message: "Quality inspection deleted" });
    } catch (err: any) {
      const status = err.message === "Inspection not found" ? 404 : 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  },

  async getInspectionSummary(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(QualityInspection);

      const [total, pending, inProgress, passed, failed] = await Promise.all([
        repo.count(),
        repo.count({ where: { status: "Pending" } }),
        repo.count({ where: { status: "In Progress" } }),
        repo.count({ where: { status: "Passed" } }),
        repo.count({ where: { status: In(["Failed", "Rejected"]) } }),
      ]);

      return res.json({
        ok: true,
        summary: {
          total,
          pending,
          inProgress,
          passed,
          failed,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getInspectionsByPurchaseOrder(req: Request, res: Response) {
    try {
      const poId = Number(req.params.poId);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspections = await repo.find({
        where: { relatedPurchaseOrderId: poId },
        relations: ["inspectedByUser", "checklistItems", "tests", "nonConformances"],
        order: { createdAt: "DESC" },
      });

      return res.json({ success: true, data: inspections });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async getInspectionsByJob(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspections = await repo.find({
        where: { relatedJobId: jobId },
        relations: ["inspectedByUser", "checklistItems", "tests", "nonConformances"],
        order: { createdAt: "DESC" },
      });

      return res.json({ success: true, data: inspections });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async getInspectionsBySalesOrder(req: Request, res: Response) {
    try {
      const soId = Number(req.params.soId);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspections = await repo.find({
        where: { relatedSalesOrderId: soId },
        relations: ["inspectedByUser", "checklistItems", "tests", "nonConformances"],
        order: { createdAt: "DESC" },
      });

      return res.json({ success: true, data: inspections });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async getInspectionsByItem(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspections = await repo.find({
        where: { relatedItemId: itemId },
        relations: ["inspectedByUser", "checklistItems", "tests", "nonConformances"],
        order: { createdAt: "DESC" },
      });

      return res.json({ success: true, data: inspections });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async approveInspection(req: Request, res: Response) {
    try {
      const inspectionId = Number(req.params.id);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspection = await repo.findOne({ where: { id: inspectionId } });

      if (!inspection) {
        return res.status(404).json({ success: false, message: "Inspection not found" });
      }

      inspection.status = "Passed";
      inspection.overallResult = "Pass";
      inspection.completionDate = new Date();
      await repo.save(inspection);

      const userId = (req as any).userId || null;
      await broadcastQualityNotification(inspection, "approved", userId);

      return res.json({
        success: true,
        message: "Inspection approved",
        data: inspection,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async rejectInspection(req: Request, res: Response) {
    try {
      const inspectionId = Number(req.params.id);
      const repo = AppDataSource.getRepository(QualityInspection);
      const inspection = await repo.findOne({ where: { id: inspectionId } });

      if (!inspection) {
        return res.status(404).json({ success: false, message: "Inspection not found" });
      }

      inspection.status = "Failed";
      inspection.overallResult = "Fail";
      inspection.completionDate = new Date();
      await repo.save(inspection);

      const userId = (req as any).userId || null;
      await broadcastQualityNotification(inspection, "rejected", userId);

      return res.json({
        success: true,
        message: "Inspection rejected",
        data: inspection,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

