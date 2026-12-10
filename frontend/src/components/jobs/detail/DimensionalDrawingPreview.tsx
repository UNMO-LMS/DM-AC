import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, Loader2, Maximize2, Minimize2, RefreshCw, ZoomIn, ZoomOut } from "lucide-react";
import { api } from "../../../lib/api";

type Props = {
  rasterUrl: string;
  page: number;
  disabled?: boolean;
  className?: string;
};

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

async function loadRasterBlob(url: string): Promise<{ objectUrl: string; width: number | null; height: number | null }> {
  const res = await api.get(url, {
    responseType: "blob",
    headers: { Accept: "image/png, */*" },
    validateStatus: (s) => s >= 200 && s < 300,
  });
  const ct = String(res.headers["content-type"] ?? "");
  const blob =
    res.data instanceof Blob && res.data.type
      ? res.data
      : new Blob([res.data], { type: ct.includes("png") ? "image/png" : "image/png" });
  if (blob.type.includes("json") || blob.type.includes("html")) {
    throw new Error("Server returned an error instead of an image");
  }
  const w = res.headers["x-raster-width"];
  const h = res.headers["x-raster-height"];
  return {
    objectUrl: URL.createObjectURL(blob),
    width: w ? Number(w) : null,
    height: h ? Number(h) : null,
  };
}

export const DimensionalDrawingPreview: React.FC<Props> = ({ rasterUrl, page, disabled, className = "" }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const revokeRef = useRef<(() => void) | null>(null);

  const load = useCallback(async () => {
    if (!rasterUrl || disabled) {
      setSrc(null);
      setError(disabled ? "Select a PDF drawing first." : null);
      return;
    }
    revokeRef.current?.();
    revokeRef.current = null;
    setLoading(true);
    setError(null);
    setSrc(null);
    setPan({ x: 0, y: 0 });
    setFitWidth(true);
    setZoom(1);
    try {
      const result = await loadRasterBlob(rasterUrl);
      setSrc(result.objectUrl);
      revokeRef.current = () => URL.revokeObjectURL(result.objectUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not load drawing raster";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [disabled, rasterUrl]);

  useEffect(() => {
    void load();
    return () => {
      revokeRef.current?.();
    };
  }, [load]);

  useEffect(() => {
    if (!fitWidth || !scrollRef.current || !src) return;
    const el = scrollRef.current;
    const img = el.querySelector("img");
    if (!img) return;
    const onLoad = () => {
      const cw = el.clientWidth - 16;
      const iw = img.naturalWidth || 1;
      if (iw > 0 && cw > 0) {
        setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cw / iw)));
      }
    };
    if (img.complete) onLoad();
    else img.addEventListener("load", onLoad, { once: true });
    return () => img.removeEventListener("load", onLoad);
  }, [fitWidth, src]);

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().then(() => setFullscreen(true));
    } else {
      void document.exitFullscreen?.().then(() => setFullscreen(false));
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({ x: d.px + (e.clientX - d.x), y: d.py + (e.clientY - d.y) });
    setFitWidth(false);
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col h-full min-h-[280px] bg-[#f8f9fa] border border-[#e8e8ea] rounded-2xl overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#ebebeb] bg-white">
        <p className="text-xs font-semibold text-[#1c1c1e]">
          Drawing · p.{page}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Zoom out"
            disabled={loading || !src}
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - 0.15) * 100) / 100));
            }}
            className="h-8 w-8 rounded-lg border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5] disabled:opacity-40 inline-flex items-center justify-center"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Fit width"
            disabled={loading || !src}
            onClick={() => {
              setFitWidth(true);
              setPan({ x: 0, y: 0 });
            }}
            className="min-w-[3rem] px-2 h-8 rounded-lg border border-[#e8e8ea] text-[10px] font-semibold text-[#6b6b70]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            title="Zoom in"
            disabled={loading || !src}
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + 0.15) * 100) / 100));
            }}
            className="h-8 w-8 rounded-lg border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5] disabled:opacity-40 inline-flex items-center justify-center"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            disabled={loading || !src}
            onClick={toggleFullscreen}
            className="h-8 w-8 rounded-lg border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5] disabled:opacity-40 inline-flex items-center justify-center"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="relative flex-1 overflow-auto cursor-grab active:cursor-grabbing">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-[#6b6b70]">
            <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
            Loading raster…
          </div>
        ) : error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <ImageOff className="w-10 h-10 text-[#d1d1d6]" />
            <p className="text-sm font-semibold text-[#1c1c1e]">Preview unavailable</p>
            <p className="text-xs text-[#8a8a90] max-w-xs">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#A00000] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : src ? (
          <div
            className="min-w-full min-h-full flex items-start justify-center p-4"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
          >
            <img
              src={src}
              alt={`Drawing page ${page}`}
              draggable={false}
              className="bg-white shadow-sm rounded-lg select-none"
              style={{
                width: fitWidth ? "100%" : "auto",
                maxWidth: fitWidth ? "100%" : "none",
                height: "auto",
                transform: fitWidth ? undefined : `scale(${zoom})`,
                transformOrigin: "top center",
              }}
            />
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[#8a8a90] px-4 text-center">
            Select a PDF to preview.
          </div>
        )}
      </div>
    </div>
  );
};
