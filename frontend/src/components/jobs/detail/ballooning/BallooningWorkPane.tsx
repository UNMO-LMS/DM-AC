import React, { useCallback } from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import { versionHasPrintedBalloons } from "../../../../lib/dimensionalBalloonDetect";
import { rowNeedsMeasurementRerun } from "../../../../lib/balloonPlacement";
import { BallooningDrawingPane } from "./BallooningDrawingPane";
import { BallooningMeasurementsTable } from "./BallooningMeasurementsTable";
import { BallooningTabBar, type BallooningTab } from "./BallooningTabBar";
import { BallooningToolbar } from "./BallooningToolbar";
import { BallooningLinkToolbar, type BallooningDrawingMode } from "./BallooningLinkToolbar";
import type { BallooningWorkspaceMode } from "./ballooningTypes";

type Props = {
  jobId: number;
  versionId: number | null;
  mode: BallooningWorkspaceMode;
  isDraft: boolean;
  tab: BallooningTab;
  onTab: (t: BallooningTab) => void;
  uploadInputRef: React.RefObject<HTMLInputElement | null>;
  onAttachRequest: () => void;
  onUploadFile: (file: File) => void;
  onPdfRejected: (reason: string) => void;
  onNewDrawing: () => void;
  attachBusy?: boolean;
  fileName?: string | null;
  units: string;
  onUnitsChange: (v: string) => void;
  onDownload: () => void;
  downloadBusy?: boolean;
  onDownloadBallooned?: () => void;
  balloonedDownloadBusy?: boolean;
  busy?: boolean;
  drawingMode?: BallooningDrawingMode;
  onDrawingMode?: (m: BallooningDrawingMode) => void;
  pendingCount?: number;
  onRerunMeasurements?: () => void;
  onOpenPending?: () => void;
  rerunBusy?: boolean;
  onRegionDrawn?: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
    page: number;
  }) => void;
  changeHistoryByRowId?: Record<number, Array<{ id: number; summary: string; at: string }>>;
  pendingOverlays?: Array<{
    key: string;
    ref: number;
    bbox?: { x0: number; y0: number; x1: number; y1: number } | null;
    balloonCircle?: { centerX: number; centerY: number; radius: number } | null;
    rect?: { x: number; y: number; width: number; height: number } | null;
  }>;
  hasDrawing: boolean;
  rasterUrl: string;
  page: number;
  rows: DimensionalPlanRow[];
  extractionInProgress?: boolean;
  onAddRow: () => void;
  onDeleteRow: (id: number) => void;
  onMoveRow: (idx: number, delta: -1 | 1) => void;
  onRenumberRef?: (rowId: number, newRef: number) => void;
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
  onOpenBalloonInMeasurements?: (ref: number) => void;
  onRowsLocalPatch?: (rows: DimensionalPlanRow[]) => void;
  onPersistBalloonMeta?: (rows: DimensionalPlanRow[]) => void;
  onAddBalloonAtPdf?: (pdfX: number, pdfY: number, page: number) => void;
};

export const BallooningWorkPane: React.FC<Props> = ({
  jobId,
  versionId,
  mode,
  isDraft,
  tab,
  onTab,
  uploadInputRef,
  onAttachRequest,
  onUploadFile,
  onPdfRejected,
  onNewDrawing,
  attachBusy,
  fileName,
  units,
  onUnitsChange,
  onDownload,
  downloadBusy,
  onDownloadBallooned,
  balloonedDownloadBusy,
  busy,
  drawingMode = "select",
  onDrawingMode,
  pendingCount = 0,
  onRerunMeasurements,
  onOpenPending,
  rerunBusy,
  onRegionDrawn,
  changeHistoryByRowId,
  pendingOverlays,
  hasDrawing,
  rasterUrl,
  page,
  rows,
  extractionInProgress,
  onAddRow,
  onDeleteRow,
  onMoveRow,
  onRenumberRef,
  updateLocalRow,
  selectedBalloonRef,
  onSelectBalloonRef,
  onOpenBalloonInMeasurements,
  onRowsLocalPatch,
  onPersistBalloonMeta,
  onAddBalloonAtPdf,
}) => {
  const readOnlyTable = Boolean(busy || extractionInProgress);
  const unitsValue = units === "IN" ? "IN" : "MM";
  const canDownloadDraft =
    isDraft &&
    mode !== "running" &&
    mode !== "empty" &&
    rows.length > 0 &&
    !extractionInProgress;
  const canDownloadFinal = !isDraft && rows.length > 0;
  const canDownload = canDownloadDraft || canDownloadFinal;
  const needsRerunCount = rows.filter((r) =>
    rowNeedsMeasurementRerun((r.extractionMetaJson ?? {}) as Record<string, unknown>)
  ).length;
  // Don't disable on transient `busy` — that blocked Link/Add after every region read.
  const linkToolsDisabled = !isDraft || extractionInProgress || !hasDrawing;

  const triggerAttach = () => onAttachRequest();

  const acceptPdf = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        onPdfRejected("Only PDF drawings are allowed.");
        return;
      }
      onUploadFile(file);
    },
    [onPdfRejected, onUploadFile]
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    acceptPdf(e.dataTransfer.files?.[0]);
  };

  return (
    <main
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#e6e1dd] bg-white dark:border-[#332e2c] dark:bg-[#1f1c1b]"
      data-testid="ballooning-work-pane"
      data-workspace-mode={mode}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          acceptPdf(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <BallooningToolbar
        onAttachClick={triggerAttach}
        attachDisabled={busy || extractionInProgress}
        attachBusy={attachBusy}
        fileName={fileName}
        units={unitsValue}
        onUnitsChange={onUnitsChange}
        unitsDisabled={busy || extractionInProgress}
        readOnlyUnits={Boolean(busy || extractionInProgress)}
        onDownload={onDownload}
        downloadDisabled={!canDownload || busy}
        downloadBusy={downloadBusy}
        onDownloadBallooned={onDownloadBallooned}
        balloonedDownloadDisabled={!hasDrawing || !versionId || busy}
        balloonedDownloadBusy={balloonedDownloadBusy}
        onNewDrawing={onNewDrawing}
        newDrawingDisabled={extractionInProgress || attachBusy}
      />
      <BallooningTabBar tab={tab} onTab={onTab} />
      {/* Keep Tools pinned above the scrollable drawing (final = read-only, draft = editable). */}
      {tab === "ballooning" && hasDrawing ? (
        <div className="shrink-0 border-b border-[#e6e1dd] px-4 pt-3 pb-0 dark:border-[#332e2c]">
          <BallooningLinkToolbar
            mode={drawingMode}
            onMode={(m) => onDrawingMode?.(m)}
            disabled={linkToolsDisabled}
            toolsLockedFinalized={!isDraft}
            needsRerunCount={isDraft ? needsRerunCount : 0}
            pendingCount={isDraft ? pendingCount : 0}
            onRerun={() => onRerunMeasurements?.()}
            onOpenPending={() => onOpenPending?.()}
            rerunBusy={rerunBusy}
          />
          {!isDraft ? (
            <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
              <span className="font-semibold">Finalized — tools locked.</span> Download Inspection Reports
              saved this as a permanent record. Select, Link, and Add are disabled here. Use{" "}
              <span className="font-semibold">New drawing</span> to make changes.
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "attachment" || tab === "ballooning" ? (
          <BallooningDrawingPane
            hasDrawing={hasDrawing}
            onAttachClick={triggerAttach}
            jobId={jobId}
            versionId={versionId}
            rasterUrl={rasterUrl}
            page={page}
            rows={rows}
            showBalloons={tab === "ballooning"}
            variant={tab === "attachment" ? "attachment" : "ballooning"}
            readOnly={!isDraft || Boolean(extractionInProgress)}
            selectedBalloonRef={selectedBalloonRef}
            onSelectBalloonRef={onSelectBalloonRef}
            onOpenBalloonInMeasurements={onOpenBalloonInMeasurements}
            onRowsLocalPatch={onRowsLocalPatch}
            onPersistBalloonMeta={onPersistBalloonMeta}
            onAddBalloonAtPdf={onAddBalloonAtPdf}
            drawingMode={tab === "ballooning" ? drawingMode : "select"}
            onRegionDrawn={onRegionDrawn}
            pendingOverlays={pendingOverlays}
          />
        ) : (
          <BallooningMeasurementsTable
            rows={rows}
            readOnly={readOnlyTable || !isDraft}
            busy={busy}
            extractionInProgress={extractionInProgress}
            showNoBalloonMarkers={versionHasPrintedBalloons(rows)}
            selectedBalloonRef={selectedBalloonRef}
            onSelectBalloonRef={onSelectBalloonRef}
            onAddRow={onAddRow}
            onDeleteRow={onDeleteRow}
            onMoveRow={onMoveRow}
            onRenumberRef={onRenumberRef}
            updateLocalRow={updateLocalRow}
            changeHistoryByRowId={changeHistoryByRowId}
          />
        )}
      </div>
    </main>
  );
};
