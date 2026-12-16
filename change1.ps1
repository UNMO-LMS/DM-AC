# change6.ps1 - Ballooning sidebar: status messages simple + hoverable (no green line), fix "A." garbled dot
# Code2 folder se:  .\change6.ps1        Undo:  .\change6.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$dir  = Join-Path $root 'frontend\src\components\jobs\detail\ballooning'
$bak  = Join-Path $root '.change-backups\change6-feed-hover'
$names = @('BallooningRunFeed.tsx','BallooningHistoryList.tsx','BallooningDrawingPane.tsx','BallooningDrawingViewport.tsx','BallooningMeasurementsTable.tsx')
if ($Undo) {
  if (-not (Test-Path $bak)) { throw 'Backup nahi mila.' }
  foreach ($n in $names) { Copy-Item (Join-Path $bak $n) (Join-Path $dir $n) -Force }
  Remove-Item $bak -Recurse -Force; Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}
if (-not (Test-Path (Join-Path $dir 'BallooningWorkspace.tsx'))) { throw 'ballooning folder nahi mila. Code2 se chalao.' }
$ws = [System.IO.File]::ReadAllText((Join-Path $dir 'BallooningWorkspace.tsx'), $utf8)
if (-not $ws.Contains('change5:')) { throw 'Pehle change5.ps1 chalao.' }
$feed = [System.IO.File]::ReadAllText((Join-Path $dir 'BallooningRunFeed.tsx'), $utf8)
if ($feed.Contains('select-text')) { Write-Host '[skip] change6 pehle se applied hai' -ForegroundColor Cyan; return }
New-Item -ItemType Directory -Force -Path $bak | Out-Null
foreach ($n in $names) { Copy-Item (Join-Path $dir $n) (Join-Path $bak $n) -Force }
function Write-Src([string]$name, [string]$text) {
  [System.IO.File]::WriteAllText((Join-Path $dir $name), $text.TrimStart("`r","`n").TrimEnd() + "`n", $utf8)
  Write-Host "  [ok] $name"
}

$src = @'
import React, { useEffect, useRef } from "react";
import { FileText } from "lucide-react";
import { AgentBusyIndicator } from "./ampraAgentChatUi";
import type { RunFeedMessage } from "./ballooningTypes";

// change5: run feed rendered as compact status cards with a coloured left accent

type Props = {
  messages: RunFeedMessage[];
  onRetry?: () => void;
  retryBusy?: boolean;
};

const CARD =
  "select-text cursor-text rounded-lg px-2.5 py-2 text-[10px] leading-snug transition-colors";
const TONE: Record<RunFeedMessage["kind"], string> = {
  default: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  ok: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  busy: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  warn: "bg-[#FFF7E6] text-[#7A4B00] hover:bg-[#FFEFD0]",
};

export const BallooningRunFeed: React.FC<Props> = ({ messages, onRetry, retryBusy }) => {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = endRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [messages]);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-[7px] overflow-y-auto px-4 pb-3 pt-2.5"
      data-testid="ballooning-run-feed"
      aria-live="polite"
    >
      {messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div
              key={msg.id}
              className={`${CARD} ${TONE.default}`}
              data-testid="feed-user-message"
            >
              <p>{msg.text}</p>
              {msg.fileName ? (
                <span className="mt-1 inline-flex max-w-full items-center gap-1 text-[9px] font-semibold text-[#555]">
                  <FileText className="h-3 w-3 shrink-0 text-[#A30D19]" aria-hidden />
                  <span className="truncate">{msg.fileName}</span>
                </span>
              ) : null}
            </div>
          );
        }
        return (
          <div
            key={msg.id}
            className={`${CARD} ${TONE[msg.kind]}`}
            data-testid="feed-agent-message"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {msg.kind === "busy" ? <AgentBusyIndicator /> : null}
              <span>{msg.text}</span>
            </span>
            {msg.sub ? <small className="mt-0.5 block text-[9px] font-normal text-[#858585]">{msg.sub}</small> : null}
            {msg.retry && onRetry ? (
              <button
                type="button"
                disabled={retryBusy}
                onClick={onRetry}
                className="mt-1.5 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#202124] hover:border-[#A30D19] disabled:opacity-50"
              >
                Retry extraction
              </button>
            ) : null}
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
};
'@
Write-Src 'BallooningRunFeed.tsx' $src

$src = @'
import React from "react";
import { FileImage, FileText } from "lucide-react";
import type { BallooningHistoryEntry } from "./ballooningTypes";

// change5: history as compact file cards (thumbnail, filename, meta, trailing file icon)

type Props = {
  entries: BallooningHistoryEntry[];
  selectedVersionId: number | null;
  onSelect: (versionId: number) => void;
  disabled?: boolean;
};

function entryTitle(v: BallooningHistoryEntry): string {
  return v.fileName ?? (v.kind === "draft" ? "Draft" : `Report v${v.id}`);
}

function entryMeta(v: BallooningHistoryEntry, active: boolean): string {
  const parts = [
    active ? "Preview active" : v.kind === "draft" ? "Draft" : "Final",
    v.dateLabel,
    v.rowCount != null ? `${v.rowCount} row${v.rowCount === 1 ? "" : "s"}` : null,
  ];
  return parts.filter(Boolean).join(" \u00b7 ");
}

export const BallooningHistoryList: React.FC<Props> = ({ entries, selectedVersionId, onSelect, disabled }) => {
  if (!entries.length) {
    return <p className="text-[10px] text-[#858585]">No drawings yet.</p>;
  }

  return (
    <div
      className="flex max-h-[150px] flex-col gap-1.5 overflow-y-auto"
      data-testid="ballooning-history"
      role="listbox"
      aria-label="Drawing history"
    >
      {entries.map((v) => {
        const active = selectedVersionId === v.id;
        return (
          <button
            key={v.id}
            type="button"
            role="option"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onSelect(v.id)}
            title={entryTitle(v)}
            className={[
              "flex w-full items-center gap-2 rounded-lg p-2 text-left transition-colors",
              active ? "bg-[#F4F5F6]" : "bg-white hover:bg-[#F4F5F6]",
              disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19]",
            ].join(" ")}
          >
            <span className="grid h-[34px] w-[38px] shrink-0 place-items-center rounded border border-[#E5E7EB] bg-white text-[#858585]">
              <FileImage className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[10px] font-semibold text-[#202124]">{entryTitle(v)}</span>
              <span className="block truncate text-[9px] text-[#858585]">{entryMeta(v, active)}</span>
            </span>
            <FileText className="h-[11px] w-[11px] shrink-0 text-[#A30D19]" strokeWidth={1.8} aria-hidden />
          </button>
        );
      })}
    </div>
  );
};
'@
Write-Src 'BallooningHistoryList.tsx' $src

$src = @'
import React from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import { BallooningDrawingViewport } from "./BallooningDrawingViewport";

type Props = {
  hasDrawing: boolean;
  onAttachClick: () => void;
  jobId: number;
  versionId: number | null;
  rasterUrl: string;
  page: number;
  rows: DimensionalPlanRow[];
  readOnly?: boolean;
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
};

export const BallooningDrawingPane: React.FC<Props> = ({
  hasDrawing,
  onAttachClick,
  jobId,
  versionId,
  rasterUrl,
  page,
  rows,
  readOnly,
  selectedBalloonRef,
  onSelectBalloonRef,
}) => {
  if (!hasDrawing) {
    return (
      <button
        type="button"
        onClick={readOnly ? undefined : onAttachClick}
        disabled={readOnly}
        className="grid h-[260px] w-full shrink-0 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-[#D1D5DB] bg-white text-[11px] text-[#858585] hover:border-[#A30D19] disabled:cursor-default"
        data-testid="ballooning-drawing-empty"
      >
        Attach a drawing PDF to start
      </button>
    );
  }

  if (!versionId) {
    return (
      <div className="grid h-[260px] shrink-0 place-items-center rounded-lg border border-[#E5E7EB] bg-white text-[11px] text-[#858585]">
        Loading version{"\u2026"}
      </div>
    );
  }

  return (
    <div className="shrink-0" data-testid="ballooning-drawing-preview">
      <BallooningDrawingViewport
        jobId={jobId}
        versionId={versionId}
        page={page}
        rasterUrl={rasterUrl}
        rows={rows}
        selectedBalloonRef={selectedBalloonRef}
        onSelectBalloonRef={onSelectBalloonRef}
      />
    </div>
  );
};
'@
Write-Src 'BallooningDrawingPane.tsx' $src

$src = @'
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, Loader2, ZoomIn, ZoomOut } from "lucide-react";
import {
  jobDimensionalInspectionApi,
  type DimensionalPlanRow,
  type DimensionalRasterViewportMeta,
} from "../../../../api/jobDimensionalInspectionApi";
import { versionHasPrintedBalloons } from "../../../../lib/dimensionalBalloonDetect";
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
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
};

export const BallooningDrawingViewport: React.FC<Props> = ({
  jobId,
  versionId,
  page,
  rasterUrl,
  rows,
  selectedBalloonRef,
  onSelectBalloonRef,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<DimensionalRasterViewportMeta | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const viewport = useBalloonViewport(meta);
  const [reloadToken, setReloadToken] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPan({ x: 0, y: 0 });
    setFitWidth(true);
    setZoom(1);
    logBallooning("viewport_load_start", { jobId, versionId, page, rasterUrl });
    try {
      const m = await jobDimensionalInspectionApi.getRasterMeta(jobId, versionId, page);
      const loadUrl =
        reloadToken > 0 ? withRasterRefreshQuery(rasterUrl) : rasterUrl;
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

  const hasPrinted = versionHasPrintedBalloons(rows);
  const balloons = viewport && meta ? buildOverlayBalloons(rows, viewport, hasPrinted) : [];

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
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
      className="flex h-[380px] flex-col overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F1F3F5] shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
      data-testid="ballooning-drawing-viewport"
    >
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F5F6F7] px-3">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold text-[#202124]">Drawing Preview</p>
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
          <div className="flex h-full items-center justify-center gap-2 text-sm">
            <Loader2 className="h-6 w-6 animate-spin text-[#A30D19]" />
            Loading{"\u2026"}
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
            className="flex min-h-full cursor-grab items-start justify-center p-4 active:cursor-grabbing"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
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
              <BallooningSvgOverlay
                width={meta.width}
                height={meta.height}
                balloons={balloons}
                selectedRef={selectedBalloonRef}
                onSelectRef={onSelectBalloonRef}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
'@
Write-Src 'BallooningDrawingViewport.tsx' $src

$src = @'
import React, { useEffect, useRef } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import {
  DIMENSIONAL_SOURCE_LABELS,
  displayRowSource,
  formatDimensionDisplayText,
  formatDimensionalNumber,
} from "../../../../lib/dimensionalDisplay";
import { rowHasBalloonMeta } from "../../../../lib/dimensionalBalloonDetect";

// change5: Measurements card (header + count + Add row, 6 columns, red balloon badges, grey source badges)

function formatMinMaxInput(value: string | null, readOnly: boolean, draftTrim: boolean): string {
  if (readOnly || draftTrim) return formatDimensionalNumber(value);
  return value ?? "";
}

type Props = {
  rows: DimensionalPlanRow[];
  readOnly: boolean;
  busy?: boolean;
  extractionInProgress?: boolean;
  onAddRow: () => void;
  onDeleteRow: (id: number) => void;
  onMoveRow: (idx: number, delta: -1 | 1) => void;
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  showNoBalloonMarkers?: boolean;
  selectedBalloonRef?: number | null;
  onSelectBalloonRef?: (ref: number) => void;
};

const BADGE =
  "inline-grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full bg-[#A30D19] text-[9px] font-bold text-white";
const CELL_INPUT =
  "w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-[10px] font-medium tabular-nums text-[#202124] hover:border-[#E5E7EB] focus:border-[#A30D19] focus:bg-white focus:outline-none disabled:cursor-default disabled:hover:border-transparent";
const ICON_BTN =
  "grid h-6 w-6 place-items-center rounded-md text-[#777] hover:bg-[#F4F5F6] hover:text-[#202124] disabled:opacity-30 disabled:hover:bg-transparent";

export const BallooningMeasurementsTable: React.FC<Props> = ({
  rows,
  readOnly,
  busy,
  extractionInProgress,
  onAddRow,
  onDeleteRow,
  onMoveRow,
  updateLocalRow,
  showNoBalloonMarkers = false,
  selectedBalloonRef = null,
  onSelectBalloonRef,
}) => {
  const disabled = readOnly || busy || extractionInProgress;
  const selectedRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (selectedBalloonRef != null && selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedBalloonRef]);

  const th = "px-3 py-2 text-[9px] font-medium uppercase tracking-[0.4px] text-[#858585]";

  return (
    <section
      className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
      data-testid="ballooning-measurements"
    >
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-[13px] font-bold text-[#202124]">Measurements</h3>
        <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[9px] font-medium text-[#555]">
          {rows.length} dimension{rows.length === 1 ? "" : "s"}
        </span>
        <span className="flex-1" />
        {!readOnly ? (
          <button
            type="button"
            onClick={onAddRow}
            disabled={disabled}
            className="inline-flex h-6 items-center gap-1 rounded-[7px] border border-[#E5E7EB] bg-[#F4F5F6] px-2.5 text-[10px] font-medium text-[#202124] hover:bg-[#ECEDEF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
          >
            <Plus className="h-[10px] w-[10px]" strokeWidth={2} aria-hidden />
            Add row
          </button>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto">
        <table className="hidden w-full min-w-[560px] border-collapse md:table">
          <thead>
            <tr>
              <th className={`${th} w-12 text-center`}>#</th>
              <th className={`${th} text-left`}>Dimension</th>
              <th className={`${th} w-24 text-center`}>Min</th>
              <th className={`${th} w-24 text-center`}>Max</th>
              <th className={`${th} w-32 text-left`}>Source</th>
              <th className={`${th} w-24 text-right`}>Order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const src = displayRowSource(row);
              const locked = row.locked;
              const cellDisabled = disabled || locked;
              const balloonRef = row.ref;
              const selected = selectedBalloonRef === balloonRef;
              return (
                <tr
                  key={row.id}
                  ref={selected ? selectedRowRef : undefined}
                  data-row-ref={balloonRef}
                  className={`h-[41px] border-t border-[#ECEDEF] ${selected ? "bg-[#FCEDEE]" : "hover:bg-[#FAFAFB]"}`}
                  onClick={() => onSelectBalloonRef?.(balloonRef)}
                >
                  <td className="px-3 text-center">
                    <span className={BADGE}>{balloonRef}</span>
                  </td>
                  <td className="px-1">
                    <input
                      value={readOnly ? formatDimensionDisplayText(row.dimensionText) : row.dimensionText}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { dimensionText: e.target.value })}
                      className={`${CELL_INPUT} font-semibold`}
                      aria-label={`Dimension ${balloonRef}`}
                    />
                  </td>
                  <td className="px-1">
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className={`${CELL_INPUT} text-center`}
                      aria-label={`Min ${balloonRef}`}
                    />
                  </td>
                  <td className="px-1">
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className={`${CELL_INPUT} text-center`}
                      aria-label={`Max ${balloonRef}`}
                    />
                  </td>
                  <td className="px-3">
                    <span
                      className={[
                        "inline-block max-w-full truncate rounded-full bg-[#F1F3F5] px-[9px] py-1 align-middle text-[9px] font-medium",
                        row.confidence === "low" ? "text-[#B26A00]" : "text-[#444]",
                      ].join(" ")}
                    >
                      {DIMENSIONAL_SOURCE_LABELS[src]}
                      {row.confidence === "low" ? " \u00b7 low" : ""}
                    </span>
                    {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? (
                      <span className="ml-1 text-[9px] text-[#B26A00]">no balloon</span>
                    ) : null}
                  </td>
                  <td className="px-2 text-right">
                    {!readOnly ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={disabled || idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveRow(idx, -1);
                          }}
                          className={ICON_BTN}
                          aria-label="Move up"
                          title="Move up"
                        >
                          <ArrowUp className="h-[11px] w-[11px]" strokeWidth={1.9} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled || idx === rows.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveRow(idx, 1);
                          }}
                          className={ICON_BTN}
                          aria-label="Move down"
                          title="Move down"
                        >
                          <ArrowDown className="h-[11px] w-[11px]" strokeWidth={1.9} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRow(row.id);
                          }}
                          className={`${ICON_BTN} hover:!bg-[#FCEDEE] hover:!text-[#A30D19]`}
                          aria-label="Delete row"
                          title="Remove row"
                        >
                          <X className="h-[11px] w-[11px]" strokeWidth={1.9} />
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((row, idx) => {
            const src = displayRowSource(row);
            const locked = row.locked;
            const cellDisabled = disabled || locked;
            return (
              <li key={row.id} className="rounded-lg border border-[#E5E7EB] p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className={BADGE}>{row.ref}</span>
                  <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[9px] font-medium text-[#444]">
                    {DIMENSIONAL_SOURCE_LABELS[src]}
                    {row.confidence === "low" ? " \u00b7 review" : ""}
                  </span>
                  {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? (
                    <span className="text-[9px] text-[#B26A00]">no balloon</span>
                  ) : null}
                </div>
                <p className="mb-2 text-[11px] font-semibold text-[#202124]">
                  {formatDimensionDisplayText(row.dimensionText)}
                </p>
                <div className="grid grid-cols-2 gap-2 text-[10px] text-[#858585]">
                  <label>
                    Min
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[#E5E7EB] px-2 py-1 text-[10px] text-[#202124]"
                    />
                  </label>
                  <label>
                    Max
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[#E5E7EB] px-2 py-1 text-[10px] text-[#202124]"
                    />
                  </label>
                </div>
                {!readOnly ? (
                  <div className="mt-2 flex items-center gap-1">
                    <button type="button" disabled={disabled || idx === 0} onClick={() => onMoveRow(idx, -1)} className={ICON_BTN} aria-label="Move up">
                      <ArrowUp className="h-[11px] w-[11px]" />
                    </button>
                    <button type="button" disabled={disabled || idx === rows.length - 1} onClick={() => onMoveRow(idx, 1)} className={ICON_BTN} aria-label="Move down">
                      <ArrowDown className="h-[11px] w-[11px]" />
                    </button>
                    <button type="button" disabled={disabled} onClick={() => onDeleteRow(row.id)} className={`${ICON_BTN} ml-auto hover:!text-[#A30D19]`} aria-label="Delete row">
                      <X className="h-[11px] w-[11px]" />
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {rows.length === 0 ? <p className="py-6 text-center text-[11px] text-[#858585]">No measurements yet.</p> : null}
      </div>
    </section>
  );
};
'@
Write-Src 'BallooningMeasurementsTable.tsx' $src

Write-Host 'change6 applied (5 files). Undo: .\change6.ps1 -Undo' -ForegroundColor Green