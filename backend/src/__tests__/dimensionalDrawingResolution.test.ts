import fs from "fs";
import os from "os";
import path from "path";
import {
  assertResolvedPathWithinUploadRoots,
  getUploadReadRoots,
} from "../utils/uploadsPath";
import { assertSafeDrawingAttachmentRef } from "../services/dimensionalInspection/dimensionalDrawingResolution";
import { DimensionalInspectionError } from "../services/dimensionalInspection/dimensionalInspectionErrors";

describe("dimensional drawing resolution security", () => {
  it("assertSafeDrawingAttachmentRef rejects path traversal in ref", () => {
    expect(() =>
      assertSafeDrawingAttachmentRef({
        source: "item_file",
        path: "/uploads/items and inventory/../../etc/passwd",
      })
    ).toThrow(DimensionalInspectionError);
  });

  it("assertSafeDrawingAttachmentRef rejects absolute non-uploads paths", () => {
    expect(() =>
      assertSafeDrawingAttachmentRef({
        source: "item_file",
        path: "/etc/passwd",
      })
    ).toThrow(DimensionalInspectionError);
  });

  it("assertSafeDrawingAttachmentRef accepts ballooning_upload with job-scoped path", () => {
    expect(() =>
      assertSafeDrawingAttachmentRef({
        source: "ballooning_upload",
        path: "/uploads/dimensional-inspection/job-5/drawings/file.pdf",
      })
    ).not.toThrow();
  });

  it("assertSafeDrawingAttachmentRef rejects http URLs", () => {
    expect(() =>
      assertSafeDrawingAttachmentRef({
        source: "item_file",
        path: "https://evil.example/drawing.pdf",
      })
    ).toThrow(DimensionalInspectionError);
  });

  it("assertResolvedPathWithinUploadRoots rejects paths outside upload roots", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dim-outside-"));
    const file = path.join(tmp, "secret.pdf");
    fs.writeFileSync(file, "x");
    expect(() => assertResolvedPathWithinUploadRoots(file)).toThrow("UPLOAD_PATH_OUTSIDE_ROOTS");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("assertResolvedPathWithinUploadRoots accepts a file under the uploads root", () => {
    const root = getUploadReadRoots()[0];
    fs.mkdirSync(root, { recursive: true });
    const relDir = path.join(root, "dimensional-test-safe");
    fs.mkdirSync(relDir, { recursive: true });
    const file = path.join(relDir, "drawing.pdf");
    fs.writeFileSync(file, "pdf-bytes");
    const real = assertResolvedPathWithinUploadRoots(file);
    expect(real).toContain("dimensional-test-safe");
    fs.unlinkSync(file);
    fs.rmdirSync(relDir);
  });

  it("assertResolvedPathWithinUploadRoots rejects symlink escaping uploads root", () => {
    const root = getUploadReadRoots()[0];
    fs.mkdirSync(root, { recursive: true });
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "dim-outside-root-"));
    const outsideFile = path.join(outside, "leak.pdf");
    fs.writeFileSync(outsideFile, "x");

    const linkDir = path.join(root, "dimensional-symlink-test");
    fs.mkdirSync(linkDir, { recursive: true });
    const linkPath = path.join(linkDir, "via-link.pdf");
    try {
      fs.symlinkSync(outsideFile, linkPath);
      expect(() => assertResolvedPathWithinUploadRoots(linkPath)).toThrow("UPLOAD_PATH_OUTSIDE_ROOTS");
    } finally {
      try {
        fs.unlinkSync(linkPath);
      } catch {
        /* */
      }
      try {
        fs.rmdirSync(linkDir);
      } catch {
        /* */
      }
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});
