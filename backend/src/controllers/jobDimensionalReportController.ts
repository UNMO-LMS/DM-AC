import { Request, Response } from "express";
import { DimensionalInspectionError } from "../services/dimensionalInspection/dimensionalInspectionErrors";
import { listFinalDimensionalReportsForJob } from "../services/dimensionalInspection/dimensionalFinalReportsService";
import { ensureDimensionalReportPdf } from "../services/dimensionalInspection/dimensionalReportPdfService";
import { buildDimensionalReportDisplayFilename } from "../services/dimensionalInspection/dimensionalReportNaming";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobDimensionalPlanVersion } from "../entity/JobDimensionalPlanVersion";
import { Item } from "../entity/Item";

function handleError(res: Response, err: unknown) {
  if (err instanceof DimensionalInspectionError) {
    return res.status(err.statusCode).json({ ok: false, message: err.message, code: err.code });
  }
  console.error("[jobDimensionalReport]", err);
  return res.status(500).json({ ok: false, message: "Request failed" });
}

async function filenameForVersion(jobId: number, versionId: number): Promise<string> {
  const reports = await listFinalDimensionalReportsForJob(jobId);
  const hit = reports.find((r) => r.versionId === versionId);
  if (hit) return hit.displayFileName;

  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId },
  });
  let itemCode = "Item";
  const catalogId = job?.item?.itemId;
  if (catalogId) {
    const catalog = await AppDataSource.getRepository(Item).findOne({
      where: { id: catalogId },
      select: ["id", "itemId", "itemName"],
    });
    itemCode = catalog?.itemId?.trim() || catalog?.itemName?.trim() || itemCode;
  }
  return buildDimensionalReportDisplayFilename({
    jobNumber: job?.job_number || String(jobId),
    itemCode,
    versionNo: version?.versionNo ?? versionId,
    finalizedAt: version?.finalizedAt,
    pdfGeneratedAt: version?.pdfGeneratedAt,
  });
}

export async function listJobFinalDimensionalReports(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    if (!jobId || Number.isNaN(jobId)) {
      return res.status(400).json({ ok: false, message: "Invalid job ID" });
    }
    const reports = await listFinalDimensionalReportsForJob(jobId);
    return res.json({ ok: true, reports });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function getJobFinalDimensionalReportPdf(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    const versionId = Number(req.params.versionId);
    if (!jobId || !versionId) {
      return res.status(400).json({ ok: false, message: "Invalid job or version ID" });
    }
    const { buffer } = await ensureDimensionalReportPdf(jobId, versionId);
    const filename = await filenameForVersion(jobId, versionId);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, max-age=60");
    return res.send(buffer);
  } catch (err) {
    return handleError(res, err);
  }
}
