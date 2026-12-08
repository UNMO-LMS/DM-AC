import { api } from "../../../../lib/api";
import { logBallooningWarn } from "./ballooningDebug";

export function isPngBlobHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

/** Heuristic: server returned a valid PNG but pdfjs/canvas drew an empty page (bad cache or headless render). */
export async function isRasterBlobMostlyBlank(blob: Blob): Promise<boolean> {
  if (typeof createImageBitmap !== "function") return false;
  try {
    const bitmap = await createImageBitmap(blob);
    const sampleW = Math.min(96, bitmap.width);
    const sampleH = Math.min(96, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(bitmap, 0, 0, sampleW, sampleH);
    bitmap.close?.();
    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
    let nonWhite = 0;
    const pixels = sampleW * sampleH;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      if (r < 248 || g < 248 || b < 248) nonWhite++;
    }
    return nonWhite < pixels * 0.008;
  } catch {
    return false;
  }
}

export type RasterBlobLoadResult = {
  objectUrl: string;
  cacheHeader: string | null;
  width: number | null;
  height: number | null;
};

export async function loadRasterPreviewBlob(url: string): Promise<RasterBlobLoadResult> {
  const res = await api.get(url, {
    responseType: "blob",
    headers: { Accept: "image/png, */*" },
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Drawing preview failed (HTTP ${res.status}).`);
  }
  const ct = String(res.headers["content-type"] ?? "");
  if (ct.includes("json") || ct.includes("html")) {
    throw new Error("Server returned an error instead of a PNG preview.");
  }
  const blob =
    res.data instanceof Blob && res.data.type ? res.data : new Blob([res.data], { type: "image/png" });
  const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (!isPngBlobHeader(head) || blob.size < 64) {
    throw new Error(
      "Drawing preview is not available — the server did not return a valid PNG. Re-attach the PDF or regenerate the preview."
    );
  }
  const cacheHeader = res.headers["x-raster-cache"] != null ? String(res.headers["x-raster-cache"]) : null;
  const width = res.headers["x-raster-width"] != null ? Number(res.headers["x-raster-width"]) : null;
  const height = res.headers["x-raster-height"] != null ? Number(res.headers["x-raster-height"]) : null;
  return {
    objectUrl: URL.createObjectURL(blob),
    cacheHeader,
    width: Number.isFinite(width) ? width : null,
    height: Number.isFinite(height) ? height : null,
  };
}

export function withRasterRefreshQuery(url: string): string {
  const sep = url.includes("?") ? "&" : "?";
  if (/[?&]refresh=1(?:&|$)/.test(url)) return url;
  return `${url}${sep}refresh=1`;
}

/** Load raster PNG; if the image is nearly blank, retry once with `refresh=1` to bypass server cache. */
export async function loadRasterPreviewBlobWithRetry(
  url: string,
  meta?: { jobId?: number; versionId?: number }
): Promise<{ objectUrl: string; refreshed: boolean }> {
  const first = await loadRasterPreviewBlob(url);
  const firstBlob = await fetch(first.objectUrl).then((r) => r.blob());
  const blank = await isRasterBlobMostlyBlank(firstBlob);
  if (!blank) {
    return { objectUrl: first.objectUrl, refreshed: false };
  }
  logBallooningWarn("viewport_raster_blank_retry", {
    ...meta,
    url,
    cacheHeader: first.cacheHeader,
    width: first.width,
    height: first.height,
  });
  URL.revokeObjectURL(first.objectUrl);
  const refreshUrl = withRasterRefreshQuery(url);
  const second = await loadRasterPreviewBlob(refreshUrl);
  const secondBlob = await fetch(second.objectUrl).then((r) => r.blob());
  const stillBlank = await isRasterBlobMostlyBlank(secondBlob);
  if (stillBlank) {
    URL.revokeObjectURL(second.objectUrl);
    throw new Error(
      "Drawing preview is blank on the server (PDF raster failed). Check that @napi-rs/canvas is installed on the server, or re-attach the PDF."
    );
  }
  return { objectUrl: second.objectUrl, refreshed: true };
}
