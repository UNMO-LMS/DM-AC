import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { openPdfDocument } from "./pdfJsLoader";
import { normalizePageRotation } from "./pdfUserSpace";
import { PdfViewBox, RasterizedPdfPage } from "./types";

export const DEFAULT_RASTER_CACHE_DIR = path.join(os.tmpdir(), "mrp-pdf-raster-cache");
export const DEFAULT_RASTER_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DEFAULT_RASTER_CACHE_MAX_FILES = 100;

export type RasterCacheCleanupOptions = {
  cacheDir?: string;
  maxAgeMs?: number;
  maxFiles?: number;
  nowMs?: number;
};

export type RasterCacheCleanupResult = {
  removedFiles: number;
  remainingFiles: number;
};

/**
 * Cleans up cached page raster PNG/meta files by TTL (`maxAgeMs`, default 24h)
 * and total count cap (`maxFiles`, default 100, oldest evicted first).
 */
export function cleanupRasterCache(
  options: RasterCacheCleanupOptions = {}
): RasterCacheCleanupResult {
  const cacheDir = options.cacheDir ?? DEFAULT_RASTER_CACHE_DIR;
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_RASTER_CACHE_MAX_AGE_MS;
  const maxFiles = options.maxFiles ?? DEFAULT_RASTER_CACHE_MAX_FILES;
  const nowMs = options.nowMs ?? Date.now();

  if (!fs.existsSync(cacheDir)) {
    return { removedFiles: 0, remainingFiles: 0 };
  }

  const entries = fs
    .readdirSync(cacheDir)
    .filter((name) => name.endsWith(".png"))
    .map((name) => {
      const pngPath = path.join(cacheDir, name);
      const metaPath = `${pngPath}.meta.json`;
      try {
        const stat = fs.statSync(pngPath);
        return { name, pngPath, metaPath, mtimeMs: stat.mtimeMs };
      } catch {
        return null;
      }
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  let removedFiles = 0;
  const survivors: typeof entries = [];

  for (const entry of entries) {
    if (nowMs - entry.mtimeMs > maxAgeMs) {
      try {
        fs.unlinkSync(entry.pngPath);
        removedFiles++;
      } catch {
        /* ignore */
      }
      try {
        if (fs.existsSync(entry.metaPath)) fs.unlinkSync(entry.metaPath);
      } catch {
        /* ignore */
      }
    } else {
      survivors.push(entry);
    }
  }

  survivors.sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (survivors.length > maxFiles) {
    const evict = survivors.splice(maxFiles);
    for (const entry of evict) {
      try {
        fs.unlinkSync(entry.pngPath);
        removedFiles++;
      } catch {
        /* ignore */
      }
      try {
        if (fs.existsSync(entry.metaPath)) fs.unlinkSync(entry.metaPath);
      } catch {
        /* ignore */
      }
    }
  }

  return { removedFiles, remainingFiles: survivors.length };
}

/** Empty white page at 300 DPI is tiny; real engineering drawings are usually hundreds of KB+. */
export function isLikelyBlankRasterPng(pngBuffer: Buffer, width: number, height: number): boolean {
  const pixels = width * height;
  if (pixels < 400_000) {
    return pngBuffer.length < 12_000;
  }
  return pngBuffer.length < 80_000;
}

export type RasterizePdfPageOptions = {
  /** Target DPI (default 300). */
  dpi?: number;
  /** 1-based page number (default 1). */
  page?: number;
  /** Directory for cached page rasters. Set `useCache: false` to bypass cache. */
  cacheDir?: string;
  /** Reuse cached PNG keyed by `<sha256>_p<page>_d<dpi>.png` (default true). */
  useCache?: boolean;
  /** Run cache cleanup after writing a new raster (default true). */
  autoCleanup?: boolean;
  maxAgeMs?: number;
  maxFiles?: number;
};

export type PdfPageRasterMeta = Omit<RasterizedPdfPage, "pngPath" | "fromCache">;

/**
 * Viewport metadata for a PDF page at a given DPI (no PNG render).
 * Matches dimensions used by `rasterizePdfPage` for overlay math.
 */
export async function readPdfPageRasterMeta(
  pdfPath: string,
  options: { page?: number; dpi?: number } = {}
): Promise<PdfPageRasterMeta> {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found for raster meta: ${pdfPath}`);
  }
  const dpi = options.dpi ?? 300;
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));
  const pdfBuffer = fs.readFileSync(pdfPath);
  if (!pdfBuffer.length) {
    throw new Error("PDF file is empty");
  }

  const doc = await openPdfDocument(pdfBuffer);
  try {
    const pageNo = Math.min(requestedPage, doc.numPages);
    const page = await doc.getPage(pageNo);
    const scale = dpi / 72;
    const viewport = page.getViewport({ scale });
    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);

    const rawView = Array.isArray(page.view) && page.view.length >= 4 ? page.view : [0, 0, 612, 792];
    const viewBox: PdfViewBox = [
      Number(rawView[0]) || 0,
      Number(rawView[1]) || 0,
      Number(rawView[2]) || 0,
      Number(rawView[3]) || 0,
    ];
    const rotationDeg = normalizePageRotation(Number(page.rotate) || 0);
    const userUnit = Number(page.userUnit) || 1;

    return {
      width,
      height,
      dpi,
      scale,
      page: pageNo,
      viewBox,
      rotationDeg,
      userUnit,
    };
  } finally {
    if (typeof doc?.destroy === "function") {
      await doc.destroy().catch(() => undefined);
    }
  }
}

/**
 * Rasterizes a single PDF page to PNG using `pdfjs-dist` + `@napi-rs/canvas`
 * (works identically on macOS and Linux headless servers without Chrome PDF viewer UI).
 */
export async function rasterizePdfPage(
  pdfPath: string,
  options: RasterizePdfPageOptions = {}
): Promise<RasterizedPdfPage> {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found for rasterize: ${pdfPath}`);
  }
  const dpi = options.dpi ?? 300;
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));
  const useCache = options.useCache ?? true;
  const cacheDir = options.cacheDir ?? DEFAULT_RASTER_CACHE_DIR;

  const pdfBuffer = fs.readFileSync(pdfPath);
  if (!pdfBuffer.length) {
    throw new Error("PDF file is empty");
  }

  const fileHash = crypto.createHash("sha256").update(pdfBuffer).digest("hex").slice(0, 24);
  fs.mkdirSync(cacheDir, { recursive: true });
  const pngPath = path.join(cacheDir, `${fileHash}_p${requestedPage}_d${dpi}.png`);
  const metaPath = `${pngPath}.meta.json`;

  if (useCache && fs.existsSync(pngPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      const cachedBuf = fs.readFileSync(pngPath);
      const w = Number(meta.width);
      const h = Number(meta.height);
      if (isLikelyBlankRasterPng(cachedBuf, w, h)) {
        try {
          fs.unlinkSync(pngPath);
          fs.unlinkSync(metaPath);
        } catch {
          /* ignore */
        }
        throw new Error("cached blank raster discarded");
      }
      const now = new Date();
      fs.utimesSync(pngPath, now, now);
      return {
        pngPath,
        width: w,
        height: h,
        dpi: Number(meta.dpi),
        scale: Number(meta.scale),
        page: Number(meta.page),
        viewBox: meta.viewBox as PdfViewBox,
        rotationDeg: Number(meta.rotationDeg),
        userUnit: Number(meta.userUnit ?? 1),
        fromCache: true,
      };
    } catch {
      /* regenerate if meta corrupted */
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createCanvas } = require("@napi-rs/canvas");
  const doc = await openPdfDocument(pdfBuffer);

  try {
    const pageNo = Math.min(requestedPage, doc.numPages);
    const page = await doc.getPage(pageNo);
    const scale = dpi / 72;
    const viewport = page.getViewport({ scale });
    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx as any, viewport, canvas: canvas as any }).promise;

    const pngBuffer: Buffer = canvas.toBuffer("image/png");
    if (isLikelyBlankRasterPng(pngBuffer, width, height)) {
      throw new Error(
        `Rasterized page appears blank (${pngBuffer.length} bytes @ ${width}x${height}). ` +
          "Install @napi-rs/canvas for your OS/CPU and ensure pdfjs-dist is available on the server."
      );
    }
    fs.writeFileSync(pngPath, pngBuffer);

    const rawView = Array.isArray(page.view) && page.view.length >= 4 ? page.view : [0, 0, 612, 792];
    const viewBox: PdfViewBox = [
      Number(rawView[0]) || 0,
      Number(rawView[1]) || 0,
      Number(rawView[2]) || 0,
      Number(rawView[3]) || 0,
    ];
    const rotationDeg = normalizePageRotation(Number(page.rotate) || 0);
    const userUnit = Number(page.userUnit) || 1;

    const meta = {
      width,
      height,
      dpi,
      scale,
      page: pageNo,
      viewBox,
      rotationDeg,
      userUnit,
    };
    fs.writeFileSync(metaPath, JSON.stringify(meta));

    if (options.autoCleanup ?? true) {
      cleanupRasterCache({
        cacheDir,
        maxAgeMs: options.maxAgeMs,
        maxFiles: options.maxFiles,
      });
    }

    return {
      pngPath,
      width,
      height,
      dpi,
      scale,
      page: pageNo,
      viewBox,
      rotationDeg,
      userUnit,
      fromCache: false,
    };
  } finally {
    if (typeof doc?.destroy === "function") {
      await doc.destroy().catch(() => undefined);
    }
  }
}

/**
 * Crops, optionally rotates (0/90/180/270), and upscales a region of a PNG using `@napi-rs/canvas`
 * (cross-platform; no macOS `sips` dependency).
 */
export function cropRotateScalePng(
  srcPngPath: string,
  box: { x: number; y: number; width: number; height: number },
  options: { rotateDeg?: 0 | 90 | 180 | 270; scale?: number; maxDimensionPx?: number; maxPixels?: number } = {}
): Buffer {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createCanvas, Image } = require("@napi-rs/canvas");
  const srcBuf = fs.readFileSync(srcPngPath);
  const img = new Image();
  img.src = srcBuf;

  const imgW = Number(img.width) || 1;
  const imgH = Number(img.height) || 1;

  const sx = Math.max(0, Math.min(imgW - 1, Math.round(box.x)));
  const sy = Math.max(0, Math.min(imgH - 1, Math.round(box.y)));
  let sw = Math.max(24, Math.min(imgW - sx, Math.round(box.width)));
  let sh = Math.max(24, Math.min(imgH - sy, Math.round(box.height)));

  const maxDim = options.maxDimensionPx ?? 700;
  let baseScale = 1;
  if (sw > maxDim || sh > maxDim) {
    baseScale = maxDim / Math.max(sw, sh);
  }

  const requestedScale = Math.max(1, options.scale ?? 1) * baseScale;
  const maxPixels = options.maxPixels ?? 4_000_000;
  const safeScale =
    sw * sh * requestedScale * requestedScale > maxPixels
      ? Math.sqrt(maxPixels / (sw * sh))
      : requestedScale;

  const scaledW = Math.max(24, Math.round(sw * safeScale));
  const scaledH = Math.max(24, Math.round(sh * safeScale));
  const rot = normalizePageRotation(options.rotateDeg ?? 0);

  const outW = rot === 90 || rot === 270 ? scaledH : scaledW;
  const outH = rot === 90 || rot === 270 ? scaledW : scaledH;

  const canvas = createCanvas(outW, outH);
  const ctx = canvas.getContext("2d");

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  if (rot !== 0) {
    ctx.rotate((rot * Math.PI) / 180);
  }
  ctx.drawImage(img, sx, sy, sw, sh, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
  ctx.restore();

  return canvas.toBuffer("image/png");
}
