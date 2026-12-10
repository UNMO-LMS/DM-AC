import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { fetchAuthenticatedArrayBuffer } from "../../../../lib/fetchAuthenticatedBlob";
import { logBallooning, logBallooningWarn } from "./ballooningDebug";
import { isRasterBlobMostlyBlank } from "./ballooningRasterLoad";

if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

/**
 * Fallback when server raster is blank/missing (e.g. production without @napi-rs/canvas).
 * Renders at the same DPI used for overlay meta (typically 300).
 */
export async function rasterizeDrawingPdfInBrowser(
  drawingUrl: string,
  page: number,
  dpi: number,
  meta?: { jobId?: number; versionId?: number }
): Promise<string> {
  logBallooning("viewport_client_raster_start", { ...meta, drawingUrl, page, dpi });
  const data = await fetchAuthenticatedArrayBuffer(drawingUrl);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });
  try {
    const pdf = await loadingTask.promise;
    const pageNo = Math.min(Math.max(1, page), pdf.numPages);
    const pdfPage = await pdf.getPage(pageNo);
    const scale = dpi / 72;
    const viewport = pdfPage.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not allocate canvas for PDF preview.");
    await pdfPage.render({ canvasContext: ctx, viewport, canvas }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not encode PDF page to PNG."))),
        "image/png"
      );
    });
    if (await isRasterBlobMostlyBlank(blob)) {
      throw new Error("Browser PDF render produced a blank page.");
    }
    logBallooning("viewport_client_raster_ok", {
      ...meta,
      width: canvas.width,
      height: canvas.height,
    });
    return URL.createObjectURL(blob);
  } catch (err) {
    logBallooningWarn("viewport_client_raster_failed", {
      ...meta,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  } finally {
    void loadingTask.destroy?.();
  }
}
