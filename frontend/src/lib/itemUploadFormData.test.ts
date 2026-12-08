import { describe, expect, it, vi } from "vitest";
import { normalizeUploadResponsePath, uploadFilesForNewInventoryItem } from "./itemUploadFormData";

describe("itemUploadFormData", () => {
  it("normalizes upload API paths", () => {
    expect(normalizeUploadResponsePath({ filePath: "/uploads/items and inventory/a.png" })).toBe(
      "/uploads/items and inventory/a.png"
    );
    expect(normalizeUploadResponsePath({ path: "misc/x.jpg" })).toBe("/uploads/misc/x.jpg");
  });

  it("uploads files and picks cover by selected index", async () => {
    const postUpload = vi.fn(async () => ({ filePath: "/uploads/items and inventory/cover.png" }));
    const file = new File(["x"], "cover.png", { type: "image/png" });
    const result = await uploadFilesForNewInventoryItem([file], 0, null, postUpload);
    expect(result.attachments).toHaveLength(1);
    expect(result.itemImage).toBe("/uploads/items and inventory/cover.png");
    expect(postUpload).toHaveBeenCalledTimes(1);
  });

  it("picks PDF as cover when no image is present", async () => {
    const postUpload = vi.fn(async (fd: FormData) => {
      const f = fd.get("file") as File;
      return { filePath: `/uploads/items and inventory/${f.name}` };
    });
    const pdf = new File(["pdf"], "drawing.pdf", { type: "application/pdf" });
    const result = await uploadFilesForNewInventoryItem([pdf], null, null, postUpload);
    expect(result.attachments).toEqual(["/uploads/items and inventory/drawing.pdf"]);
    expect(result.itemImage).toBe("/uploads/items and inventory/drawing.pdf");
  });

  it("prefers image over PDF as default cover when neither is explicitly selected", async () => {
    const postUpload = vi.fn(async (fd: FormData) => {
      const f = fd.get("file") as File;
      return { filePath: `/uploads/items and inventory/${f.name}` };
    });
    const pdf = new File(["pdf"], "spec.pdf", { type: "application/pdf" });
    const img = new File(["img"], "part.png", { type: "image/png" });
    const result = await uploadFilesForNewInventoryItem([pdf, img], null, null, postUpload);
    expect(result.itemImage).toBe("/uploads/items and inventory/part.png");
  });

  it("honors selectedCoverIndex even if it is a PDF when an image is also uploaded", async () => {
    const postUpload = vi.fn(async (fd: FormData) => {
      const f = fd.get("file") as File;
      return { filePath: `/uploads/items and inventory/${f.name}` };
    });
    const pdf = new File(["pdf"], "spec.pdf", { type: "application/pdf" });
    const img = new File(["img"], "part.png", { type: "image/png" });
    const result = await uploadFilesForNewInventoryItem([pdf, img], 0, null, postUpload);
    expect(result.itemImage).toBe("/uploads/items and inventory/spec.pdf");
  });
});
