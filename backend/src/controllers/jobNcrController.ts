import { Request, Response } from "express";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobNcr } from "../entity/JobNcr";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import {
  allocateNextJobNcrNumber,
  applyJobNcrFields,
  jobNcrFieldsFromBody,
  serializeJobNcr,
} from "../services/jobNcrService";

function parseJobId(req: Request): number | null {
  const jobId = Number(req.params.jobId);
  return jobId && !Number.isNaN(jobId) ? jobId : null;
}

function parseNcrId(req: Request): number | null {
  const ncrId = Number(req.params.ncrId);
  return ncrId && !Number.isNaN(ncrId) ? ncrId : null;
}

async function assertJobExists(jobId: number): Promise<SalesOrderItemJob | null> {
  return AppDataSource.getRepository(SalesOrderItemJob).findOne({ where: { id: jobId } });
}

async function broadcastJobNcrRaised(
  jobId: number,
  ncr: JobNcr,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const admins = await userRepo.find({
      where: { role: In(["admin", "director"]) },
      select: ["id", "fullName"],
    });
    const recipientIds = new Set<number>(admins.map((u) => u.id));
    if (actorId) recipientIds.add(actorId);

    let actorName = "Someone";
    if (actorId) {
      const actor = await userRepo.findOne({
        where: { id: actorId },
        select: ["id", "fullName", "email"],
      });
      actorName = actor?.fullName || actor?.email || actorName;
    }

    const jobLabel = ncr.jobNo?.trim() ? `Job ${ncr.jobNo}` : `Job #${jobId}`;
    const message = `Non-conformity report ${ncr.ncrNo} raised for ${jobLabel} by ${actorName}`;

    const payloads = [...recipientIds].map((userId) =>
      notificationRepo.create({
        userId,
        message,
        type: "job_ncr",
        icon: "⚠️",
        meta: { jobId, ncrId: ncr.id, ncrNo: ncr.ncrNo, action: "ncr_raised" },
      })
    );
    if (payloads.length) await notificationRepo.save(payloads);
  } catch (err) {
    console.error("[jobNcr] notification error:", err);
  }
}

export const jobNcrController = {
  async list(req: Request, res: Response) {
    try {
      const jobId = parseJobId(req);
      if (!jobId) return res.status(400).json({ ok: false, message: "Invalid job ID" });
      const job = await assertJobExists(jobId);
      if (!job) return res.status(404).json({ ok: false, message: "Job not found" });

      const rows = await AppDataSource.getRepository(JobNcr).find({
        where: { jobId },
        order: { createdAt: "DESC", id: "DESC" },
      });
      return res.json({ ok: true, ncrs: rows.map(serializeJobNcr) });
    } catch (err) {
      console.error("[jobNcr] list", err);
      return res.status(500).json({ ok: false, message: "Failed to list NCRs" });
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const jobId = parseJobId(req);
      const ncrId = parseNcrId(req);
      if (!jobId || !ncrId) {
        return res.status(400).json({ ok: false, message: "Invalid job or NCR ID" });
      }
      const row = await AppDataSource.getRepository(JobNcr).findOne({
        where: { id: ncrId, jobId },
      });
      if (!row) return res.status(404).json({ ok: false, message: "NCR not found" });
      return res.json({ ok: true, ncr: serializeJobNcr(row) });
    } catch (err) {
      console.error("[jobNcr] getOne", err);
      return res.status(500).json({ ok: false, message: "Failed to load NCR" });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const jobId = parseJobId(req);
      if (!jobId) return res.status(400).json({ ok: false, message: "Invalid job ID" });
      const job = await assertJobExists(jobId);
      if (!job) return res.status(404).json({ ok: false, message: "Job not found" });

      const fields = jobNcrFieldsFromBody(req.body || {});
      if (!fields.detailedDescription?.trim()) {
        return res.status(400).json({
          ok: false,
          message: "Detailed description of non-conformity is required.",
        });
      }

      const actorId =
        (req as any).userId != null && !Number.isNaN(Number((req as any).userId))
          ? Number((req as any).userId)
          : undefined;

      let actorDisplayName: string | undefined;
      if (actorId) {
        const actor = await AppDataSource.getRepository(User).findOne({
          where: { id: actorId },
          select: ["id", "fullName", "email"],
        });
        actorDisplayName = actor?.fullName || actor?.email || undefined;
      }

      const saved = await AppDataSource.transaction(async (manager) => {
        const repo = manager.getRepository(JobNcr);
        const ncrNo = await allocateNextJobNcrNumber(manager);
        const entity = repo.create({
          jobId,
          ncrNo,
          ncrType: fields.ncrType || "Internal",
          raisedByUserId: actorId ?? null,
        });
        applyJobNcrFields(entity, fields);
        if (!entity.raisedBy && actorDisplayName) {
          entity.raisedBy = actorDisplayName;
        }
        if (!entity.jobNo) {
          entity.jobNo = job.job_number ? String(job.job_number) : String(jobId);
        }
        return repo.save(entity);
      });

      void broadcastJobNcrRaised(jobId, saved, actorId);
      return res.status(201).json({ ok: true, ncr: serializeJobNcr(saved) });
    } catch (err) {
      console.error("[jobNcr] create", err);
      return res.status(500).json({ ok: false, message: "Failed to raise NCR" });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const jobId = parseJobId(req);
      const ncrId = parseNcrId(req);
      if (!jobId || !ncrId) {
        return res.status(400).json({ ok: false, message: "Invalid job or NCR ID" });
      }

      const repo = AppDataSource.getRepository(JobNcr);
      const existing = await repo.findOne({ where: { id: ncrId, jobId } });
      if (!existing) return res.status(404).json({ ok: false, message: "NCR not found" });

      const actorId =
        (req as any).userId != null && !Number.isNaN(Number((req as any).userId))
          ? Number((req as any).userId)
          : null;
      if (!actorId || existing.raisedByUserId !== actorId) {
        return res.status(403).json({
          ok: false,
          message: "Only the user who created this NCR can edit it.",
        });
      }

      const fields = jobNcrFieldsFromBody(req.body || {});
      if (fields.detailedDescription !== undefined && !fields.detailedDescription.trim()) {
        return res.status(400).json({
          ok: false,
          message: "Detailed description of non-conformity is required.",
        });
      }

      // Auto-fetched fields are immutable once an NCR is raised
      delete fields.raisedBy;
      delete fields.jobNo;
      delete fields.partDrgNo;
      delete fields.partDescription;
      delete fields.customer;
      delete fields.customerPo;
      delete fields.quantityInBatch;

      applyJobNcrFields(existing, fields);
      const saved = await repo.save(existing);
      return res.json({ ok: true, ncr: serializeJobNcr(saved) });
    } catch (err) {
      console.error("[jobNcr] update", err);
      return res.status(500).json({ ok: false, message: "Failed to update NCR" });
    }
  },
};