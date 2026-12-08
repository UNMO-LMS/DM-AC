import { describe, expect, it } from "vitest";
import { isPngBlobHeader, withRasterRefreshQuery } from "./ballooningRasterLoad";

describe("raster preview blob validation", () => {
  it("accepts PNG signature", () => {
    expect(isPngBlobHeader(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
  });

  it("rejects HTML error bodies", () => {
    const html = new TextEncoder().encode("<!DOCTYPE");
    expect(isPngBlobHeader(html)).toBe(false);
  });

  it("appends refresh query", () => {
    expect(withRasterRefreshQuery("/api/jobs/1/raster")).toBe("/api/jobs/1/raster?refresh=1");
    expect(withRasterRefreshQuery("/api/jobs/1/raster?page=2")).toBe("/api/jobs/1/raster?page=2&refresh=1");
  });
});
