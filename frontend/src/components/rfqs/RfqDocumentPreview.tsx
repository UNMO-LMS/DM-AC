import React, { useEffect, useRef, useState } from "react";
import { FileText, Loader2, ZoomIn, ZoomOut } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { fetchAuthenticatedArrayBuffer, fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";

if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

type PreviewKind = "image" | "pdf" | "video" | "audio" | "file";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

function previewKind(path: string, name: string): PreviewKind {
  const file = (path || name).split(/[?#]/)[0].toLowerCase();
  if (/\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/.test(file)) return "image";
  if (/\.pdf$/.test(file)) return "pdf";
  if (/\.(mp4|webm|ogg|mov|m4v)$/.test(file)) return "video";
  if (/\.(mp3|wav|m4a|aac|flac)$/.test(file)) return "audio";
  return "file";
}

interface Props {
  url: string;
  name: string;
}

export const RfqDocumentPreview: React.FC<Props> = ({ url, name }) => {
  const kind = previewKind(url, name);
  const shellRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const [zoom, setZoom] = useState(1);
  const [boxWidth, setBoxWidth] = useState(0);
  const [loading, setLoading] = useState(kind === "pdf");
  const [error, setError] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [imageSrc, setImageSrc] = useState<string | null>(null);

  useEffect(() => {
    setZoom(1);
    setError(null);
    setPageCount(0);
    setImageSrc(null);
    setLoading(kind === "pdf" || kind === "image");
  }, [url, kind]);

  useEffect(() => {
    if (kind !== "image") return;
    let cancelled = false;
    let revoke = () => {};
    fetchAuthenticatedBlobUrl(url.split("#")[0])
      .then((result) => {
        revoke = result.revoke;
        if (!cancelled) setImageSrc(result.objectUrl);
      })
      .catch(() => {
        if (!cancelled) setImageSrc(url);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      revoke();
    };
  }, [kind, url]);

  useEffect(() => {
    const node = shellRef.current;
    if (!node) return;
    const measure = () => {
      const next = node.clientWidth;
      setBoxWidth((prev) => (Math.abs(prev - next) < 8 ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [url]);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      setZoom((value) => clampZoom(value * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [url]);

  useEffect(() => {
    if (kind !== "pdf") return;
    let cancelled = false;
    let loadingTask: { destroy?: () => Promise<void> } | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      const data = await fetchAuthenticatedArrayBuffer(url.split("#")[0]);
      if (cancelled) return;
      const task = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
      loadingTask = task;
      const pdf = await task.promise;
      if (cancelled) return;
      pdfRef.current = pdf;
      setPageCount(pdf.numPages);
      setLoading(false);
    };

    void load().catch((err: unknown) => {
      if (!cancelled) {
        setLoading(false);
        setError(err instanceof Error ? err.message : "Could not display this PDF.");
      }
    });

    return () => {
      cancelled = true;
      pdfRef.current = null;
      void loadingTask?.destroy?.();
    };
  }, [kind, url]);

  useEffect(() => {
    const pdf = pdfRef.current;
    const host = pagesRef.current;
    if (kind !== "pdf" || !pdf || !host || boxWidth < 80 || pageCount < 1) return;
    let cancelled = false;
    const renderTasks: Array<{ cancel: () => void }> = [];

    const draw = async () => {
      host.replaceChildren();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(boxWidth - 48, 240);
      for (let index = 1; index <= pdf.numPages; index += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(index);
        const base = page.getViewport({ scale: 1 });
        const scale = (targetWidth / base.width) * zoom * dpr;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;
        canvas.className = "block bg-white shadow-md";
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        renderTasks.push(renderTask);
        await renderTask.promise;
        if (cancelled) return;
        const sheet = document.createElement("div");
        sheet.className = "mx-auto mb-4 w-fit";
        sheet.appendChild(canvas);
        host.appendChild(sheet);
      }
    };

    void draw().catch(() => {
      /* A newer zoom or size replaced this draw. */
    });

    return () => {
      cancelled = true;
      renderTasks.forEach((task) => {
        try {
          task.cancel();
        } catch {
          /* already finished */
        }
      });
    };
  }, [kind, url, zoom, boxWidth, pageCount]);

  return (
    <div ref={shellRef} className="flex h-[68vh] min-h-[520px] max-h-[820px] w-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-[#f3f4f6]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white px-3 py-2">
        <p className="min-w-0 truncate text-xs font-semibold text-gray-700">{name}</p>
        <div className="flex shrink-0 items-center gap-2">
          {kind === "pdf" && pageCount > 0 && (
            <span className="text-[11px] font-medium text-gray-500">{pageCount} page{pageCount === 1 ? "" : "s"}</span>
          )}
          <div className="flex h-8 items-center rounded-lg border border-gray-200 bg-white" title="Ctrl + mouse wheel also zooms. Scroll to move through the page.">
            <button
              type="button"
              onClick={() => setZoom((value) => clampZoom(value / 1.15))}
              className="flex h-8 w-8 items-center justify-center text-gray-600 hover:bg-gray-50"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="w-12 text-center text-xs font-semibold text-gray-700"
              aria-label="Fit width"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((value) => clampZoom(value * 1.15))}
              className="flex h-8 w-8 items-center justify-center text-gray-600 hover:bg-gray-50"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-auto p-4">
        {kind === "pdf" && (
          <>
            {loading && pageCount === 0 && (
              <div className="flex h-40 items-center justify-center text-sm text-gray-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading document...
              </div>
            )}
            {error && <p className="py-8 text-center text-sm text-red-600">{error}</p>}
            <div ref={pagesRef} />
          </>
        )}

        {kind === "image" && (
          <>
            {loading && !imageSrc && (
              <div className="flex h-40 items-center justify-center text-sm text-gray-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading document...
              </div>
            )}
            {imageSrc && (
              <img
                src={imageSrc}
                alt={name}
                draggable={false}
                className="mx-auto block max-w-none bg-white shadow-md"
                style={{ width: `${Math.round(zoom * 100)}%` }}
              />
            )}
          </>
        )}

        {kind === "video" && (
          <video src={url} controls className="mx-auto block max-h-full max-w-full bg-black shadow-md" />
        )}

        {kind === "audio" && (
          <div className="flex h-full items-center justify-center">
            <audio src={url} controls className="w-full max-w-md" />
          </div>
        )}

        {kind === "file" && (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-center">
            <FileText className="h-10 w-10 text-gray-300" />
            <p className="max-w-sm text-sm font-semibold text-gray-800">{name}</p>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-[#A00000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8a0000]"
            >
              Open file
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
