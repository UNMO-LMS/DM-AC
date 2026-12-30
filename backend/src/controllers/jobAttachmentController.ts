import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  buildUnifiedAttachmentsForSalesOrderItem,
  setPrimaryAttachmentForSalesOrderItem,
  type PrimaryAttachmentRef,
} from "../services/jobAttachmentUnity";

/** Catalog item behind a sales order line: its item id, or a catalog item with the same name. */
async function resolveCatalogItemId(item: { itemId?: number | null; itemTitle?: string | null }): Promise<number | null> {
  if (item.itemId) return item.itemId;
  if (!item.itemTitle) return null;
  try {
    const { Item } = require("../entity/Item");
    const match = await AppDataSource.getRepository(Item)
      .createQueryBuilder("item")
      .where("LOWER(TRIM(item.itemName)) = LOWER(TRIM(:title))", { title: String(item.itemTitle).trim() })
      .getOne();
    return match ? match.id : null;
  } catch {
    return null;
  }
}

export async function getJobUnifiedAttachments(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    if (!jobId) return res.status(400).json({ ok: false, message: "jobId required" });

    const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
      where: { id: jobId },
      relations: ["item"],
    });
    if (!job) {
      return res.status(404).json({ ok: false, message: "Job not found" });
    }

    // Stock jobs have no sales order line: show the catalog item's files instead.
    if (!job.item?.id) {
      const result = await buildUnifiedAttachmentsForSalesOrderItem(null, {
        catalogItemId: job.catalogItemId ?? null,
        jobId,
      });
      return res.json({ ok: true, ...result });
    }

    const catalogItemId = await resolveCatalogItemId(job.item);
    const result = await buildUnifiedAttachmentsForSalesOrderItem(job.item.id, {
      catalogItemId,
      jobId,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    console.error("getJobUnifiedAttachments", err);
    const raw = err?.message || "Failed to load attachments";
    const message =
      typeof raw === "string" && raw.includes("Cannot read properties of null")
        ? "Failed to load attachments"
        : raw;
    return res.status(500).json({ ok: false, message });
  }
}

export async function setJobPrimaryAttachment(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    const { source, id, path: filePath } = req.body as PrimaryAttachmentRef;
    if (!jobId || !source) {
      return res.status(400).json({ ok: false, message: "jobId and source required" });
    }

    const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
      where: { id: jobId },
      relations: ["item"],
    });
    if (!job) {
      return res.status(404).json({ ok: false, message: "Job not found" });
    }
    if (!job.item?.id) {
      return res.status(400).json({
        ok: false,
        message: "Stock jobs use the item's cover image; change it on the item instead",
      });
    }

    await setPrimaryAttachmentForSalesOrderItem(job.item.id, {
      source,
      id: id != null ? Number(id) : undefined,
      path: filePath,
    });

    let catalogItemId = job.item.itemId || null;
    if (!catalogItemId && job.item.itemTitle) {
      try {
        const { Item } = require("../entity/Item");
        const cleanTitle = String(job.item.itemTitle).trim();
        const match = await AppDataSource.getRepository(Item)
          .createQueryBuilder("item")
          .where("LOWER(TRIM(item.itemName)) = LOWER(TRIM(:title))", { title: cleanTitle })
          .getOne();
        if (match) {
          catalogItemId = match.id;
        }
      } catch {
        /* fallback silent */
      }
    }

    const result = await buildUnifiedAttachmentsForSalesOrderItem(job.item.id, {
      catalogItemId,
      jobId,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    console.error("setJobPrimaryAttachment", err);
    if (err?.message === "DIMENSIONAL_REPORT_NOT_PRIMARY") {
      return res.status(400).json({ ok: false, message: "Inspection reports cannot be set as primary attachment" });
    }
    if (err?.message === "SO_ATTACHMENT_NOT_ALLOWED") {
      return res.status(400).json({
        ok: false,
        message: "Only catalog item files and 3D models can be set as primary on a job",
      });
    }
    return res.status(500).json({ ok: false, message: err?.message || "Failed to set primary" });
  }
}
