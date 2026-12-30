import crypto from "crypto";
import fs from "fs";
import path from "path";
import { AppDataSource } from "../../config/data-source";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";
import type { DimensionalDrawingAttachmentRef } from "../../entity/dimensionalInspection.types";
import {
  buildUnifiedAttachmentsForSalesOrderItem,
  type UnifiedAttachment,
} from "../jobAttachmentUnity";
import {
  assertResolvedPathWithinUploadRoots,
  normalizeUploadUrlPath,
  resolveUploadOnDisk,
} from "../../utils/uploadsPath";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { assertBallooningUploadLogicalPath } from "./dimensionalJobDrawingUpload";

function safePathWithinUploadRoots(resolvedFilePath: string): string {
  try {
    return assertResolvedPathWithinUploadRoots(resolvedFilePath);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "UPLOAD_FILE_UNRESOLVABLE") {
      throw new DimensionalInspectionError("Drawing file could not be resolved", 404, "DRAWING_NOT_FOUND");
    }
    throw new DimensionalInspectionError(
      "Drawing path is outside the allowed uploads directory",
      400,
      "DRAWING_PATH_FORBIDDEN"
    );
  }
}

function normalizeRefPath(p: string): string {
  return normalizeUploadUrlPath(p.replace(/\\/g, "/"));
}

export function assertSafeDrawingAttachmentRef(ref: DimensionalDrawingAttachmentRef): void {
  const { source, path: refPath } = ref;
  if (
    source !== "item_file" &&
    source !== "so_attachment" &&
    source !== "cad_model" &&
    source !== "ballooning_upload"
  ) {
    throw new DimensionalInspectionError("Invalid drawing attachment source", 400, "INVALID_ATTACHMENT_REF");
  }
  if (source === "ballooning_upload" && !refPath?.trim()) {
    throw new DimensionalInspectionError("Ballooning upload ref requires path", 400, "INVALID_ATTACHMENT_REF");
  }
  if (refPath != null) {
    const trimmed = String(refPath).trim();
    if (!trimmed) return;
    if (trimmed.includes("..") || trimmed.includes("\0")) {
      throw new DimensionalInspectionError("Invalid attachment path", 400, "INVALID_ATTACHMENT_PATH");
    }
    if (/^https?:\/\//i.test(trimmed)) {
      throw new DimensionalInspectionError("Remote URLs are not allowed as drawings", 400, "INVALID_ATTACHMENT_PATH");
    }
    if (path.isAbsolute(trimmed) && !trimmed.replace(/\\/g, "/").startsWith("/uploads/")) {
      throw new DimensionalInspectionError("Invalid attachment path", 400, "INVALID_ATTACHMENT_PATH");
    }
  }
}

function attachmentMatchesRef(
  att: UnifiedAttachment,
  ref: DimensionalDrawingAttachmentRef
): boolean {
  if (ref.source === "so_attachment") {
    if (att.source === "item_file" && ref.path && att.path) {
      return normalizeRefPath(ref.path) === normalizeRefPath(att.path);
    }
    return false;
  }
  if (ref.source !== att.source) return false;
  if (ref.source === "item_file") {
    return Boolean(ref.path && att.path && normalizeRefPath(ref.path) === normalizeRefPath(att.path));
  }
  return ref.id != null && att.id != null && Number(ref.id) === Number(att.id);
}

export type ResolvedJobDrawing = {
  logicalPath: string;
  absolutePath: string;
  sha256: string;
  attachmentRef: DimensionalDrawingAttachmentRef;
};

export async function resolveJobDrawingAttachment(
  salesOrderItemJobId: number,
  ref: DimensionalDrawingAttachmentRef
): Promise<ResolvedJobDrawing> {
  assertSafeDrawingAttachmentRef(ref);

  if (ref.source === "ballooning_upload") {
    const logicalPath = assertBallooningUploadLogicalPath(salesOrderItemJobId, ref.path!);
    const onDisk = resolveUploadOnDisk(logicalPath);
    if (!onDisk) {
      throw new DimensionalInspectionError("Drawing file not found on server", 404, "DRAWING_NOT_FOUND");
    }
    const safeAbsolute = safePathWithinUploadRoots(onDisk);
    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(safeAbsolute)).digest("hex");
    return {
      logicalPath,
      absolutePath: safeAbsolute,
      sha256,
      attachmentRef: { source: "ballooning_upload", path: logicalPath },
    };
  }

  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: salesOrderItemJobId },
    relations: ["item"],
  });
  if (!job || (!job.item?.id && !job.catalogItemId)) {
    throw new DimensionalInspectionError("Job not found", 404, "JOB_NOT_FOUND");
  }

  // Stock jobs have no sales order line: their drawings come from the catalog item.
  const unified = job.item?.id
    ? await buildUnifiedAttachmentsForSalesOrderItem(job.item.id)
    : await buildUnifiedAttachmentsForSalesOrderItem(null, { catalogItemId: job.catalogItemId });
  const match = unified.attachments.find((a) => attachmentMatchesRef(a, ref));
  if (!match) {
    throw new DimensionalInspectionError(
      "Drawing attachment not found on this job",
      404,
      "DRAWING_ATTACHMENT_NOT_ON_JOB"
    );
  }

  if (match.previewKind !== "pdf") {
    throw new DimensionalInspectionError(
      "Dimensional drawing must be a PDF attachment (image attachments are not supported by extraction)",
      400,
      "DRAWING_UNSUPPORTED_TYPE"
    );
  }
  if (match.source === "cad_model") {
    throw new DimensionalInspectionError(
      "Dimensional drawing must be a PDF attachment (image attachments are not supported by extraction)",
      400,
      "DRAWING_UNSUPPORTED_TYPE"
    );
  }

  const logicalPath = match.path ? normalizeRefPath(match.path) : null;
  if (!logicalPath || !logicalPath.startsWith("/uploads/")) {
    throw new DimensionalInspectionError("Drawing attachment has no resolvable uploads path", 400, "DRAWING_PATH_INVALID");
  }

  const onDisk = resolveUploadOnDisk(logicalPath);
  if (!onDisk) {
    throw new DimensionalInspectionError("Drawing file not found on server", 404, "DRAWING_NOT_FOUND");
  }

  const safeAbsolute = safePathWithinUploadRoots(onDisk);
  const sha256 = crypto.createHash("sha256").update(fs.readFileSync(safeAbsolute)).digest("hex");

  const storedRef: DimensionalDrawingAttachmentRef =
    ref.source === "so_attachment"
      ? { source: "item_file", path: logicalPath }
      : {
          source: ref.source,
          ...(ref.id != null ? { id: ref.id } : {}),
          ...(ref.path ? { path: normalizeRefPath(ref.path) } : logicalPath ? { path: logicalPath } : {}),
        };

  return {
    logicalPath,
    absolutePath: safeAbsolute,
    sha256,
    attachmentRef: storedRef,
  };
}

/** Re-resolve SHA from a server-stored uploads logical path (no client input). */
export async function sha256FromStoredUploadLogicalPath(
  logicalPath: string | null | undefined
): Promise<string | null> {
  if (!logicalPath?.trim()) return null;
  const normalized = normalizeRefPath(logicalPath);
  if (!normalized.startsWith("/uploads/") || normalized.includes("..")) {
    throw new DimensionalInspectionError("Stored drawing path is invalid", 400, "DRAWING_PATH_INVALID");
  }
  const onDisk = resolveUploadOnDisk(normalized);
  if (!onDisk) return null;
  const safeAbsolute = safePathWithinUploadRoots(onDisk);
  return crypto.createHash("sha256").update(fs.readFileSync(safeAbsolute)).digest("hex");
}
