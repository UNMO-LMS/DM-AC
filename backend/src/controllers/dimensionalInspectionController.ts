import path from "path";
import { Request, Response } from "express";
import {
  addPlanRow,
  createPlanVersion,
  deletePlanRow,
  finalizePlanVersion,
  getPlanSummary,
  getVersionDetail,
  patchPlanVersion,
  replaceVersionRows,
} from "../services/dimensionalInspection/dimensionalInspectionPlanService";
import {
  getVersionExtractionRun,
  getVersionPageRasterMeta,
  getVersionPageRasterPng,
  getVersionSourceDrawingPdfPath,
  listVersionExtractionRuns,
  startVersionExtractionRun,
} from "../services/dimensionalInspection/dimensionalExtractionService";
import { DimensionalInspectionError } from "../services/dimensionalInspection/dimensionalInspectionErrors";
import { saveBallooningJobDrawingUpload } from "../services/dimensionalInspection/dimensionalJobDrawingUpload";
import {
  attachDimensionalReportToItem,
  ensureDimensionalReportPdf,
  suggestedDimensionalReportFilenameForVersion,
} from "../services/dimensionalInspection/dimensionalReportPdfService";
import { buildBalloonedDrawingPdf } from "../services/dimensionalInspection/balloonedDrawingPdfService";
import {
  extractRegionMeasurement,
  reextractMarkedRow,
} from "../services/dimensionalInspection/regionExtractService";
import {
  applyMeasurementLinks,
  listRowChangeHistory,
} from "../services/dimensionalInspection/rowChangeHistoryService";

function userId(req: Request): number | null {
  const id = Number((req as any).userId);
  return Number.isFinite(id) ? id : null;
}

function rejectClientDrawingFilePath(body: Record<string, unknown>): void {
  if (body?.drawingFilePath !== undefined && body?.drawingFilePath !== null) {
    throw new DimensionalInspectionError(
      "drawingFilePath is not accepted; use drawingAttachmentRef from the job attachments list",
      400,
      "DRAWING_FILE_PATH_REJECTED"
    );
  }
}

/** Resolve job id from nested router params (mergeParams) or URL fallback. */
function jobIdFromRequest(req: Request): number {
  const direct = Number(req.params.jobId);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const url = req.originalUrl || req.url || "";
  const match = url.match(/\/jobs\/(\d+)\/dimensional-inspection/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  throw new DimensionalInspectionError("Invalid job id", 400, "INVALID_JOB_ID");
}

function handleError(res: Response, err: unknown) {
  if (err instanceof DimensionalInspectionError) {
    return res.status(err.statusCode).json({ ok: false, message: err.message, code: err.code });
  }
  console.error("[DimensionalInspection]", err);
  return res.status(500).json({ ok: false, message: "Server error" });
}

export const dimensionalInspectionController = {
  async uploadJobDrawing(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file?.path) {
        return res.status(400).json({ ok: false, message: "No PDF file uploaded", code: "UPLOAD_MISSING" });
      }
      const saved = saveBallooningJobDrawingUpload(jobId, file.path, file.originalname || "drawing.pdf");
      return res.status(201).json({
        ok: true,
        data: {
          path: saved.logicalPath,
          drawingAttachmentRef: saved.drawingAttachmentRef,
          fileName: path.basename(saved.logicalPath),
        },
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getSummary(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const data = await getPlanSummary(jobId, userId(req));
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async createVersion(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const body = req.body || {};
      rejectClientDrawingFilePath(body);
      const data = await createPlanVersion(jobId, userId(req), {
        fromVersionId: body.fromVersionId ? Number(body.fromVersionId) : undefined,
        drawingAttachmentRef: body.drawingAttachmentRef,
        drawingPage: body.drawingPage != null ? Number(body.drawingPage) : undefined,
        headerSnapshotJson: body.headerSnapshotJson,
        units: body.units,
      });
      return res.status(201).json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getVersion(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const data = await getVersionDetail(jobId, versionId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async patchVersion(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const body = req.body || {};
      rejectClientDrawingFilePath(body);
      const data = await patchPlanVersion(jobId, versionId, {
        units: body.units,
        drawingAttachmentRef: body.drawingAttachmentRef,
        drawingPage: body.drawingPage != null ? Number(body.drawingPage) : undefined,
        headerSnapshotJson: body.headerSnapshotJson,
      });
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async putRows(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : req.body;
      if (!Array.isArray(rows)) {
        return res.status(400).json({ ok: false, message: "Expected { rows: [...] }" });
      }
      const data = await replaceVersionRows(jobId, versionId, rows);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async postRow(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const data = await addPlanRow(jobId, versionId, req.body || {});
      return res.status(201).json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async deleteRow(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const rowId = Number(req.params.rowId);
      const data = await deletePlanRow(jobId, versionId, rowId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async finalize(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const data = await finalizePlanVersion(jobId, versionId, userId(req));
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async startExtract(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const run = await startVersionExtractionRun(jobId, versionId);
      return res.status(202).json({
        ok: true,
        runId: run.id,
        data: run,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async listExtractionRuns(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const data = await listVersionExtractionRuns(jobId, versionId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getExtractionRun(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const runId = Number(req.params.runId);
      const data = await getVersionExtractionRun(jobId, versionId, runId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getVersionPdf(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const { buffer, cached } = await ensureDimensionalReportPdf(jobId, versionId);
      const filename = await suggestedDimensionalReportFilenameForVersion(jobId, versionId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("X-Dimensional-Pdf-Cache", cached ? "HIT" : "MISS");
      return res.send(buffer);
    } catch (err) {
      return handleError(res, err);
    }
  },

  async attachVersionPdfToJob(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const data = await attachDimensionalReportToItem(jobId, versionId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getRasterMeta(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const pageParam = req.query.page != null ? Number(req.query.page) : undefined;
      const data = await getVersionPageRasterMeta(jobId, versionId, pageParam);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getVersionDrawing(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const { absolutePath, downloadName } = await getVersionSourceDrawingPdfPath(jobId, versionId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${downloadName}"`);
      return res.sendFile(absolutePath);
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getBalloonedDrawingPdf(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const { buffer, filename } = await buildBalloonedDrawingPdf(jobId, versionId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(buffer);
    } catch (err) {
      return handleError(res, err);
    }
  },

  async extractRegion(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const body = req.body || {};
      const data = await extractRegionMeasurement(jobId, versionId, {
        x: Number(body.x),
        y: Number(body.y),
        width: Number(body.width),
        height: Number(body.height),
        page: Number(body.page) || 1,
      });
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async reextractMarkedRows(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const rowIds = Array.isArray(req.body?.rowIds)
        ? (req.body.rowIds as unknown[]).map((n) => Number(n)).filter((n) => Number.isFinite(n))
        : [];
      if (!rowIds.length) {
        throw new DimensionalInspectionError("rowIds required", 400);
      }
      const data = [];
      for (const rowId of rowIds) {
        data.push(await reextractMarkedRow(jobId, versionId, rowId));
      }
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async applyLinks(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const data = await applyMeasurementLinks(jobId, versionId, userId(req), entries);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async listChangeHistory(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const rowId = req.query.rowId != null ? Number(req.query.rowId) : undefined;
      const data = await listRowChangeHistory(jobId, versionId, rowId);
      return res.json({ ok: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getRaster(req: Request, res: Response) {
    try {
      const jobId = jobIdFromRequest(req);
      const versionId = Number(req.params.versionId);
      const pageParam = req.query.page != null ? Number(req.query.page) : undefined;
      const refresh =
        req.query.refresh === "1" || String(req.query.refresh).toLowerCase() === "true";
      const raster = await getVersionPageRasterPng(jobId, versionId, pageParam, {
        useCache: !refresh,
      });
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Raster-Width", String(raster.width));
      res.setHeader("X-Raster-Height", String(raster.height));
      res.setHeader("X-Raster-Dpi", String(raster.dpi));
      res.setHeader("X-Raster-Page", String(raster.page));
      res.setHeader("X-Raster-Cache", raster.fromCache ? "HIT" : "MISS");
      return res.sendFile(raster.pngPath);
    } catch (err) {
      return handleError(res, err);
    }
  },
};
