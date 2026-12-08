import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

type Props = {
  data: ArrayBuffer | null;
  className?: string;
  fitWidth?: boolean;
  zoom?: number;
  onZoomChange?: (updater: number | ((prev: number) => number)) => void;
};

/** Renders quotation PDF pages edge-to-edge (no browser thumbnail sidebar). */
export const QuotationPdfCanvasPreview: React.FC<Props> = ({
  data,
  className = "",
  fitWidth = false,
  zoom = 1,
  onZoomChange,
}) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    const el = shellRef.current;
    if (!el || !onZoomChange) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        onZoomChange((prev) => Math.min(2.5, Math.max(0.5, Math.round((prev + delta) * 100) / 100)));
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [onZoomChange]);

  useEffect(() => {
    const node = shellRef.current;
    if (!node) return;
    const measure = () => {
      const w = node.clientWidth;
      if (w > 0) {
        setBoxWidth((prev) => (Math.abs(prev - w) > 2 ? w : prev));
      }
    };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!data) {
      pdfRef.current = null;
      setPageCount(0);
      setError(null);
      return;
    }

    let cancelled = false;
    let loadingTask: { destroy?: () => Promise<void> } | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      const task = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
      loadingTask = task;
      try {
        const pdf = await task.promise;
        if (cancelled) return;
        pdfRef.current = pdf;
        setPageCount(pdf.numPages);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not display this PDF.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      pdfRef.current = null;
      void loadingTask?.destroy?.();
    };
  }, [data]);

  useEffect(() => {
    const pdf = pdfRef.current;
    const host = pagesRef.current;
    if (!pdf || !host || boxWidth < 80 || pageCount < 1) return;

    let cancelled = false;
    const renderTasks: Array<{ cancel: () => void }> = [];

    const draw = async () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const effectiveZoom = zoom > 0 ? zoom : 1;
      const baseTargetWidth = Math.max(boxWidth - 16, 280);
      const targetWidth = baseTargetWidth * effectiveZoom;
      const currentHeight = shellRef.current?.clientHeight || 0;
      const maxPageHeight = Math.max(currentHeight - 24, 320);
      const newSheets: HTMLDivElement[] = [];

      for (let index = 1; index <= pdf.numPages; index += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(index);
        const base = page.getViewport({ scale: 1 });
        let scale = (targetWidth / base.width) * dpr;
        const cssHeight = (base.height * scale) / dpr;
        if (!fitWidth && pdf.numPages === 1 && cssHeight > maxPageHeight && effectiveZoom <= 1) {
          scale = (maxPageHeight / base.height) * effectiveZoom * dpr;
        }
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;
        canvas.className = "q-quotation-pdf-canvas-preview__page";
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        renderTasks.push(renderTask);
        await renderTask.promise;
        if (cancelled) return;
        const sheet = document.createElement("div");
        sheet.className = "q-quotation-pdf-canvas-preview__sheet";
        sheet.appendChild(canvas);
        newSheets.push(sheet);
      }

      if (cancelled) return;
      host.replaceChildren(...newSheets);
    };

    void draw().catch(() => {
      /* replaced by a newer draw */
    });

    return () => {
      cancelled = true;
      renderTasks.forEach((task) => {
        try {
          task.cancel();
        } catch {
          /* finished */
        }
      });
    };
  }, [boxWidth, pageCount, data, fitWidth, zoom]);

  return (
    <div
      ref={shellRef}
      className={`q-quotation-pdf-canvas-preview${pageCount === 1 ? " is-single-page" : ""} ${className}`.trim()}
    >
      {loading ? (
        <div className="q-quotation-pdf-canvas-preview__state">
          <Loader2 className="w-7 h-7 animate-spin text-[#A00000]" aria-hidden />
          <span>Loading PDF…</span>
        </div>
      ) : error ? (
        <div className="q-quotation-pdf-canvas-preview__state">
          <span>{error}</span>
        </div>
      ) : !data ? (
        <div className="q-quotation-pdf-canvas-preview__state">
          <span>PDF preview unavailable.</span>
        </div>
      ) : (
        <div ref={pagesRef} className="q-quotation-pdf-canvas-preview__pages" />
      )}
    </div>
  );
};