import { AppDataSource } from "../../config/data-source";
import { Item } from "../../entity/Item";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";
import { buildDimensionalReportDisplayFilename } from "./dimensionalReportNaming";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { ensureDimensionalReportPdf } from "./dimensionalReportPdfService";

export type JobFinalDimensionalReport = {
  versionId: number;
  versionNo: number;
  finalizedAt: string | null;
  pdfGeneratedAt: string | null;
  displayFileName: string;
  pdfPath: string | null;
};

export async function resolveJobContext(jobId: number): Promise<{
  jobNumber: string;
  itemCode: string;
}> {
  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job) return { jobNumber: String(jobId), itemCode: "Item" };
  const jobNumber = String(job.job_number || jobId);
  let itemCode = "";
  const catalogId = job.item?.itemId ?? null;
  if (catalogId) {
    const catalog = await AppDataSource.getRepository(Item).findOne({
      where: { id: catalogId },
      select: ["id", "itemId", "itemName"],
    });
    itemCode = catalog?.itemId?.trim() || catalog?.itemName?.trim() || "";
  }
  if (!itemCode) itemCode = job.item?.itemTitle?.trim() || "Item";
  return { jobNumber, itemCode };
}

export async function listFinalDimensionalReportsForJob(
  jobId: number
): Promise<JobFinalDimensionalReport[]> {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) return [];

  const finals = await AppDataSource.getRepository(JobDimensionalPlanVersion).find({
    where: { planId: plan.id, status: "final" },
    order: { versionNo: "ASC" },
  });
  if (!finals.length) return [];

  const ctx = await resolveJobContext(jobId);
  return finals.map((v) => ({
    versionId: v.id,
    versionNo: v.versionNo,
    finalizedAt: v.finalizedAt ? v.finalizedAt.toISOString() : null,
    pdfGeneratedAt: v.pdfGeneratedAt ? v.pdfGeneratedAt.toISOString() : null,
    pdfPath: v.pdfPath,
    displayFileName: buildDimensionalReportDisplayFilename({
      jobNumber: ctx.jobNumber,
      itemCode: ctx.itemCode,
      versionNo: v.versionNo,
      finalizedAt: v.finalizedAt,
      pdfGeneratedAt: v.pdfGeneratedAt,
    }),
  }));
}

export async function loadFinalReportPdfBuffersInOrder(
  jobId: number,
  versionIds: number[]
): Promise<Buffer[]> {
  if (!versionIds.length) return [];
  const finals = await listFinalDimensionalReportsForJob(jobId);
  const allowed = new Set(finals.map((f) => f.versionId));
  const buffers: Buffer[] = [];
  for (const id of versionIds) {
    if (!allowed.has(id)) {
      throw new DimensionalInspectionError(
        `Inspection report version ${id} is not finalized for this job`,
        400,
        "INVALID_APPEND_VERSION"
      );
    }
    const { buffer } = await ensureDimensionalReportPdf(jobId, id);
    buffers.push(buffer);
  }
  return buffers;
}
