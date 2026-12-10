import fs from "fs";
import os from "os";
import path from "path";
import {
  assertBallooningUploadLogicalPath,
  ballooningJobDrawingsLogicalDir,
  saveBallooningJobDrawingUpload,
} from "../services/dimensionalInspection/dimensionalJobDrawingUpload";
import { getUploadsRoot } from "../utils/uploadsPath";

describe("ballooning job drawing upload", () => {
  const jobId = 991;

  it("logical dir is job-scoped", () => {
    expect(ballooningJobDrawingsLogicalDir(jobId)).toBe(
      `/uploads/dimensional-inspection/job-${jobId}/drawings`
    );
  });

  it("rejects paths outside job drawings folder", () => {
    expect(() =>
      assertBallooningUploadLogicalPath(jobId, "/uploads/dimensional-inspection/job-2/drawings/x.pdf")
    ).toThrow();
    expect(() =>
      assertBallooningUploadLogicalPath(jobId, "/uploads/items and inventory/secret.pdf")
    ).toThrow();
  });

  it("accepts paths under job drawings folder", () => {
    const p = `${ballooningJobDrawingsLogicalDir(jobId)}/test.pdf`;
    expect(assertBallooningUploadLogicalPath(jobId, p)).toBe(p);
  });

  it("saveBallooningJobDrawingUpload writes under uploads root, not item attachments", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "balloon-src-"));
    const src = path.join(tmp, "src.pdf");
    fs.writeFileSync(src, Buffer.alloc(128, 0x25));
    const root = getUploadsRoot();
    fs.mkdirSync(root, { recursive: true });
    try {
      const saved = saveBallooningJobDrawingUpload(jobId, src, "drawing.pdf");
      expect(saved.drawingAttachmentRef.source).toBe("ballooning_upload");
      expect(saved.logicalPath).toContain(`job-${jobId}/drawings/`);
      expect(fs.existsSync(saved.absolutePath)).toBe(true);
      expect(saved.logicalPath).not.toContain("items and inventory");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
