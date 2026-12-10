import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { DimensionalDrawingAttachmentRef } from "../../entity/dimensionalInspection.types";
import { assertResolvedPathWithinUploadRoots, getUploadsRoot } from "../../utils/uploadsPath";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";

const MAX_BYTES = 25 * 1024 * 1024;

export function ballooningJobDrawingsLogicalDir(jobId: number): string {
  return `/uploads/dimensional-inspection/job-${jobId}/drawings`;
}

export function assertBallooningUploadLogicalPath(jobId: number, logicalPath: string): string {
  const norm = logicalPath.trim().replace(/\\/g, "/");
  const prefix = `${ballooningJobDrawingsLogicalDir(jobId)}/`;
  if (!norm.startsWith(prefix) || norm.includes("..")) {
    throw new DimensionalInspectionError(
      "Drawing path is not a job ballooning upload",
      400,
      "DRAWING_PATH_FORBIDDEN"
    );
  }
  if (!norm.toLowerCase().endsWith(".pdf")) {
    throw new DimensionalInspectionError(
      "Dimensional drawing must be a PDF attachment",
      400,
      "DRAWING_UNSUPPORTED_TYPE"
    );
  }
  return norm;
}

/**
 * Persist an uploaded PDF under the job's ballooning drawings folder (not catalog item attachments).
 */
export function saveBallooningJobDrawingUpload(
  jobId: number,
  tempFilePath: string,
  originalName: string
): { logicalPath: string; absolutePath: string; drawingAttachmentRef: DimensionalDrawingAttachmentRef } {
  if (!fs.existsSync(tempFilePath)) {
    throw new DimensionalInspectionError("Upload file missing", 400, "UPLOAD_MISSING");
  }
  const stat = fs.statSync(tempFilePath);
  if (stat.size > MAX_BYTES) {
    throw new DimensionalInspectionError("PDF must be 25 MB or smaller", 400, "UPLOAD_TOO_LARGE");
  }
  if (stat.size < 64) {
    throw new DimensionalInspectionError("Upload file is empty", 400, "UPLOAD_EMPTY");
  }
  const ext = path.extname(originalName || "").toLowerCase();
  if (ext !== ".pdf") {
    throw new DimensionalInspectionError(
      "Dimensional drawing must be a PDF attachment",
      400,
      "DRAWING_UNSUPPORTED_TYPE"
    );
  }

  const uploadsRoot = getUploadsRoot();
  const relDir = path.join("dimensional-inspection", `job-${jobId}`, "drawings");
  const absDir = path.join(uploadsRoot, relDir);
  fs.mkdirSync(absDir, { recursive: true });

  const safeBase = (originalName || "drawing.pdf")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 120);
  const unique = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeBase}`;
  const absDest = path.join(absDir, unique);
  try {
    fs.renameSync(tempFilePath, absDest);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "EXDEV") throw err;
    fs.copyFileSync(tempFilePath, absDest);
    fs.unlinkSync(tempFilePath);
  }
  const safeAbsolute = assertResolvedPathWithinUploadRoots(absDest);
  const logicalPath = `${ballooningJobDrawingsLogicalDir(jobId)}/${unique}`;

  return {
    logicalPath,
    absolutePath: safeAbsolute,
    drawingAttachmentRef: { source: "ballooning_upload", path: logicalPath },
  };
}
