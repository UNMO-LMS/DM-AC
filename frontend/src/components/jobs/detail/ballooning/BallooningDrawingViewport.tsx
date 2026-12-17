import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, ZoomIn, ZoomOut } from "lucide-react";
import {
  jobDimensionalInspectionApi,
  type DimensionalPlanRow,
  type DimensionalRasterViewportMeta,
} from "../../../../api/jobDimensionalInspectionApi";
import {
  asBalloonCircle,
  evaluateBalloonDropNeedsRerun,
} from "../../../../lib/balloonPlacement";
import {
  leaderTipOnMeasurementBlock,
  resolveLeaderMeasurementBlock,
  resolveMeasurementBlockFromMeta,
} from "@shared/balloonLeaderGeometry";
import { BallooningSvgOverlay } from "./BallooningSvgOverlay";
import { buildOverlayBalloons } from "./balloonOverlayLayout";
import { useBalloonViewport } from "./useBalloonViewport";
import { logBallooning, logBallooningWarn } from "./ballooningDebug";
import { rasterizeDrawingPdfInBrowser } from "./ballooningClientRaster";
import { loadRasterPreviewBlobWithRetry, withRasterRefreshQuery } from "./ballooningRasterLoad";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

type Props = {
  jobId: number;
  versionId: number;
  page: number;
  rasterUrl: string;
  rows: DimensionalPlanRow[];
  showBalloons?: boolean;
  variant?: "attachment" | "ballooning";
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
  onOpenBalloonInMeasurements?: (ref: number) => void;
  readOnly?: boolean;
  onRowsLocalPatch?: (rows: DimensionalPlanRow[]) => void;
  onPersistBalloonMeta?: (rows: DimensionalPlanRow[]) => void;
  onAddBalloonAtPdf?: (pdfX: number, pdfY: number, page: number) => void;
  drawingMode?: "select" | "link" | "add";
  onRegionDrawn?: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
    page: number;
  }) => void;
  pendingOverlays?: Array<{
    key: string;
    ref: number;
    bbox?: { x0: number; y0: number; x1: number; y1: number } | null;
    balloonCircle?: { centerX: number; centerY: number; radius: number } | null;
    rect?: { x: number; y: number; width: number; height: number } | null;
  }>;
};

export const BallooningDrawingViewport: React.FC<Props> = ({
  jobId,
  versionId,
  page,
  rasterUrl,
  rows,
  showBalloons = true,
  variant = "ballooning",
  selectedBalloonRef,
  onSelectBalloonRef,
  onOpenBalloonInMeasurements,
  readOnly = false,
  onRowsLocalPatch,
  onPersistBalloonMeta,
  onAddBalloonAtPdf,
  drawingMode = "select",
  onRegionDrawn,
  pendingOverlays = [],
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<DimensionalRasterViewportMeta | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const viewport = useBalloonViewport(meta);
  const [reloadToken, setReloadToken] = useState(0);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  /** Live drag raster override so pointer capture survives React row patches. */
  const [dragOverride, setDragOverride] = useState<{
    rowId: number;
    cx: number;
    cy: number;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPan({ x: 0, y: 0 });
    setFitWidth(true);
    setZoom(1);
    logBallooning("viewport_load_start", { jobId, versionId, page, rasterUrl });
    try {
      const m = await jobDimensionalInspectionApi.getRasterMeta(jobId, versionId, page);
      const loadUrl = reloadToken > 0 ? withRasterRefreshQuery(rasterUrl) : rasterUrl;
      let objectUrl: string | null = null;
      let rasterSource: "server" | "client" = "server";
      try {
        const raster = await loadRasterPreviewBlobWithRetry(loadUrl, { jobId, versionId });
        objectUrl = raster.objectUrl;
        logBallooning("viewport_load_server_ok", {
          jobId,
          versionId,
          rasterRefreshed: raster.refreshed,
        });
      } catch (serverErr) {
        logBallooningWarn("viewport_load_server_failed_try_client", {
          jobId,
          versionId,
          message: serverErr instanceof Error ? serverErr.message : String(serverErr),
        });
        const drawingUrl = jobDimensionalInspectionApi.drawingPdfUrl(jobId, versionId);
        objectUrl = await rasterizeDrawingPdfInBrowser(drawingUrl, page, m.dpi, { jobId, versionId });
        rasterSource = "client";
      }
      setMeta(m);
      setSrc(objectUrl);
      logBallooning("viewport_load_ok", {
        jobId,
        versionId,
        page,
        rasterWidth: m.width,
        rasterHeight: m.height,
        rasterSource,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load drawing";
      logBallooningWarn("viewport_load_failed", { jobId, versionId, page, rasterUrl, message });
      setError(message);
      setMeta(null);
      setSrc(null);
    } finally {
      setLoading(false);
    }
  }, [jobId, page, rasterUrl, reloadToken, versionId]);

  useEffect(() => {
    void load();
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  useEffect(() => {
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  const balloons = viewport && meta ? buildOverlayBalloons(rows, viewport) : [];
  const displayBalloons = dragOverride
    ? balloons.map((b) => {
        if (b.rowId !== dragOverride.rowId) return b;
        const cx = dragOverride.cx;
        const cy = dragOverride.cy;
        const row = rows.find((r) => r.id === b.rowId);
        const meta = row ? ((row.extractionMetaJson ?? {}) as Record<string, unknown>) : null;
        if (!viewport || !meta) return { ...b, cx, cy };
        const block =
          resolveLeaderMeasurementBlock(meta) || resolveMeasurementBlockFromMeta(meta);
        if (!block) return { ...b, cx, cy };
        const pdf = viewport.rasterToPdf(cx, cy);
        const tip = leaderTipOnMeasurementBlock(pdf.x, pdf.y, block);
        const anchor = viewport.pdfToRaster(tip.x, tip.y);
        return { ...b, cx, cy, anchorX: anchor.x, anchorY: anchor.y };
      })
    : balloons;

  const schedulePersist = (nextRows: DimensionalPlanRow[]) => {
    if (!onPersistBalloonMeta) return;
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      onPersistBalloonMeta(nextRows);
      setDragOverride(null);
    }, 400);
  };

  const onBalloonMoved = (rowId: number, rasterX: number, rasterY: number) => {
    if (!viewport || readOnly || drawingMode !== "select") return;
    setDragOverride({ rowId, cx: rasterX, cy: rasterY });
    const pdf = viewport.rasterToPdf(rasterX, rasterY);
    const nextRows = rowsRef.current.map((r) => {
      if (r.id !== rowId) return r;
      const prev = (r.extractionMetaJson ?? {}) as Record<string, unknown>;
      const prevCircle = asBalloonCircle(prev.balloonCircle);
      const radius = prevCircle?.radius ?? 12;
      const newCircle = { centerX: pdf.x, centerY: pdf.y, radius };
      const others = rowsRef.current
        .filter((o) => o.id !== rowId)
        .map((o) => ({ meta: (o.extractionMetaJson ?? {}) as Record<string, unknown> }));
      const meta = evaluateBalloonDropNeedsRerun(prev, newCircle, prevCircle, others);
      return { ...r, extractionMetaJson: meta };
    });
    rowsRef.current = nextRows;
    onRowsLocalPatch?.(nextRows);
    schedulePersist(nextRows);
  };

  const onCanvasClick = (rasterX: number, rasterY: number) => {
    if (!showBalloons || readOnly || !viewport) return;
    if (drawingMode !== "select") return;
    if (dragRef.current?.moved) return;
    if (!onAddBalloonAtPdf) return;
    const pdf = viewport.rasterToPdf(rasterX, rasterY);
    onAddBalloonAtPdf(pdf.x, pdf.y, page);
  };

  const onOverlayRegionDrawn = (rect: { x: number; y: number; width: number; height: number }) => {
    if (!viewport || !onRegionDrawn || readOnly) return;
    const p0 = viewport.rasterToPdf(rect.x, rect.y);
    const p1 = viewport.rasterToPdf(rect.x + rect.width, rect.y + rect.height);
    onRegionDrawn({
      x: Math.min(p0.x, p1.x),
      y: Math.min(p0.y, p1.y),
      width: Math.abs(p1.x - p0.x),
      height: Math.abs(p1.y - p0.y),
      page,
    });
  };

  const regionMode = drawingMode === "link" || drawingMode === "add";

  const pendingBalloons =
    viewport && meta
      ? pendingOverlays
          .map((p) => {
            const bbox =
              p.bbox ||
              (p.rect
                ? {
                    x0: p.rect.x,
                    y0: p.rect.y,
                    x1: p.rect.x + p.rect.width,
                    y1: p.rect.y + p.rect.height,
                  }
                : null);
            const circle =
              p.balloonCircle ||
              (bbox
                ? {
                    centerX: bbox.x0 - 22,
                    centerY: (bbox.y0 + bbox.y1) / 2,
                    radius: 12,
                  }
                : null);
            if (!circle) return null;
            const c = viewport.pdfToRaster(circle.centerX, circle.centerY);
            const radius = Math.max(10, (circle.radius ?? 12) * viewport.vp.scale * 0.85);
            let anchor = c;
            if (bbox) {
              const aim = leaderTipOnMeasurementBlock(circle.centerX, circle.centerY, bbox);
              anchor = viewport.pdfToRaster(aim.x, aim.y);
            }
            return {
              key: p.key,
              ref: p.ref,
              cx: c.x,
              cy: c.y,
              radius,
              anchorX: anchor.x,
              anchorY: anchor.y,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x != null)
      : [];

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const t = e.target as Element;
    if (t.closest("[data-balloon-ref]") || t.closest("[data-testid='ballooning-svg-overlay']")) {
      // Overlay handles balloon / add-click; only pan when grabbing the image chrome.
      if (t.closest("[data-balloon-ref]")) return;
    }
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 4) d.moved = true;
    setPan({ x: d.px + dx, y: d.py + dy });
    setFitWidth(false);
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F1F3F5] shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
      data-testid="ballooning-drawing-viewport"
    >
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F5F6F7] px-3">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold text-[#202124]">{variant === "attachment" ? "Attachment Preview" : "Drawing Preview"}</p>
          <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-medium text-[#555] ring-1 ring-[#E5E7EB]">
            p.{page}
          </span>
          {src ? (
            <span className="rounded-full bg-[#E7F3E9] px-2 py-0.5 text-[9px] font-semibold text-[#258B50]">
              PDF Attached
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!src}
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.max(MIN_ZOOM, z - 0.15));
            }}
            title="Zoom out"
            aria-label="Zoom out"
            className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[#E5E7EB] bg-white text-[#555] hover:bg-[#F4F5F6] disabled:opacity-40"
          >
            <ZoomOut className="h-[11px] w-[11px]" />
          </button>
          <span className="min-w-[2.5rem] px-1 text-center text-[9px] tabular-nums text-[#555]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            disabled={!src}
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.min(MAX_ZOOM, z + 0.15));
            }}
            title="Zoom in"
            aria-label="Zoom in"
            className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[#E5E7EB] bg-white text-[#555] hover:bg-[#F4F5F6] disabled:opacity-40"
          >
            <ZoomIn className="h-[11px] w-[11px]" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto">
        {loading ? (
          <div className="flex h-full flex-col items-center gap-2 p-4" role="status">
            <div className="ui-shimmer min-h-[180px] w-full max-w-[520px] flex-1 rounded-[5px]" />
            <span className="text-[10px] text-[#858585]">Reading engineering drawing{"\u2026"}</span>
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
            <ImageOff className="h-8 w-8 opacity-40" />
            <p className="text-sm">{error}</p>
            <button
              type="button"
              onClick={() => setReloadToken((t) => t + 1)}
              className="mt-1 rounded-lg border border-[#e6e1dd] bg-white px-3 py-1.5 text-xs font-semibold dark:border-[#332e2c] dark:bg-[#1f1c1b]"
            >
              Regenerate preview
            </button>
          </div>
        ) : src && meta && viewport ? (
          <div
            className={[
              "flex min-h-full items-start justify-center p-4",
              regionMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing",
            ].join(" ")}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
            onPointerDown={regionMode ? undefined : onPointerDown}
            onPointerMove={regionMode ? undefined : onPointerMove}
            onPointerUp={regionMode ? undefined : onPointerUp}
            onPointerLeave={regionMode ? undefined : onPointerUp}
          >
            <div
              className="relative inline-block max-w-full"
              style={{
                transform: fitWidth ? undefined : `scale(${zoom})`,
                transformOrigin: "top center",
              }}
            >
              <img
                src={src}
                alt={`Drawing page ${page}`}
                draggable={false}
                className="max-w-full rounded-[5px] border border-[#E5E7EB] bg-white shadow-sm select-none"
                style={{ width: fitWidth ? "100%" : "auto" }}
              />
              {showBalloons ? (
                <BallooningSvgOverlay
                  width={meta.width}
                  height={meta.height}
                  balloons={displayBalloons}
                  selectedRef={selectedBalloonRef}
                  onSelectRef={onSelectBalloonRef}
                  onOpenMeasurements={onOpenBalloonInMeasurements}
                  readOnly={readOnly}
                  disableDrag={regionMode}
                  disableCanvasAdd={regionMode}
                  regionMode={regionMode}
                  onRegionDrawn={onOverlayRegionDrawn}
                  onBalloonMoved={onBalloonMoved}
                  onCanvasClick={drawingMode === "select" ? onCanvasClick : undefined}
                  pendingBalloons={pendingBalloons}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
