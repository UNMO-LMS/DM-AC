import React, { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { fetchAuthenticatedArrayBuffer } from "../../lib/fetchAuthenticatedBlob";

if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

const pdfDataUrlCache = new Map<string, string>();
const pdfBufferCache = new Map<string, Promise<ArrayBuffer>>();
const pdfRenderCache = new Map<string, Promise<string>>();

export function getPdfThumbnailDataUrl(url: string): string | null {
  const clean = (url || "").split("#")[0];
  return pdfDataUrlCache.get(clean) || null;
}

export async function getCachedPdfArrayBuffer(url: string): Promise<ArrayBuffer> {
  const clean = url.split("#")[0];
  if (!pdfBufferCache.has(clean)) {
    const promise = fetchAuthenticatedArrayBuffer(clean).catch((err) => {
      pdfBufferCache.delete(clean);
      throw err;
    });
    pdfBufferCache.set(clean, promise);
  }
  return pdfBufferCache.get(clean)!;
}

async function renderPdfFirstPageToDataUrl(url: string, width: number): Promise<string> {
  const clean = url.split("#")[0];
  const cached = pdfDataUrlCache.get(clean);
  if (cached) return cached;

  if (pdfRenderCache.has(clean)) {
    return pdfRenderCache.get(clean)!;
  }

  const task = (async () => {
    const data = await getCachedPdfArrayBuffer(clean);
    const uint8Data = new Uint8Array(data);
    const loadingTask = pdfjsLib.getDocument({ data: uint8Data });
    try {
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const targetW = Math.max(width * (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1), 400);
      const scale = targetW / viewport.width;
      const vp = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2d unavailable");

      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const dataUrl = canvas.toDataURL("image/png");
      pdfDataUrlCache.set(clean, dataUrl);
      return dataUrl;
    } finally {
      try {
        loadingTask.destroy?.();
      } catch {
        /* ignore */
      }
    }
  })();

  pdfRenderCache.set(clean, task);
  try {
    return await task;
  } catch (err) {
    pdfRenderCache.delete(clean);
    throw err;
  }
}

interface Props {
  url: string;
  width?: number;
  height?: number;
  className?: string;
  fit?: "contain" | "cover";
}

export const PdfThumbnail: React.FC<Props> = ({
  url,
  width = 120,
  height: _height = 120,
  className = "",
  fit = "contain",
}) => {
  const cleanUrl = (url || "").split("#")[0];
  const [dataUrl, setDataUrl] = useState<string | null>(() => getPdfThumbnailDataUrl(cleanUrl));
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(!getPdfThumbnailDataUrl(cleanUrl));

  useEffect(() => {
    if (!cleanUrl) return;

    const existing = getPdfThumbnailDataUrl(cleanUrl);
    if (existing) {
      setDataUrl(existing);
      setLoading(false);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFailed(false);

    renderPdfFirstPageToDataUrl(cleanUrl, width)
      .then((result) => {
        if (!cancelled) {
          setDataUrl(result);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn("PdfThumbnail render failed", err, { url: cleanUrl });
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleanUrl, width]);

  const fitClass = fit === "cover" ? "object-cover" : "object-contain";

  if (dataUrl) {
    return (
      <img
        src={dataUrl}
        alt="PDF Preview"
        className={`${className} ${fitClass}`.trim()}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          borderRadius: "inherit",
          background: "#fff",
        }}
      />
    );
  }

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-white ${className}`}
        style={{ width: "100%", height: "100%" }}
      >
        <FileText className="w-5 h-5 text-gray-400" />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center bg-white ${className}`}
      style={{ width: "100%", height: "100%" }}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin text-[#A00000]" />}
    </div>
  );
};

export default PdfThumbnail;
