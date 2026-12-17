import React from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import type { BallooningHistoryEntry, BallooningQuickAction, RunFeedMessage } from "./ballooningTypes";
import { BallooningRunChatPanel } from "./BallooningRunChatPanel";
import { BallooningWorkPane } from "./BallooningWorkPane";
import type { BallooningTab } from "./BallooningTabBar";
import type { BallooningWorkspaceMode } from "./ballooningTypes";

// change5: sidebar (220px) + stacked workspace (toolbar, drawing preview, measurements)

export type BallooningWorkspaceProps = {
  jobId: number;
  versionId: number | null;
  jobLabel?: string;
  mode: BallooningWorkspaceMode;
  isDraft: boolean;
  tab: BallooningTab;
  onTab: (t: BallooningTab) => void;
  historyEntries: BallooningHistoryEntry[];
  selectedVersionId: number | null;
  onSelectHistory: (versionId: number) => void;
  feedMessages: RunFeedMessage[];
  canDownload: boolean;
  onRetryExtraction?: () => void;
  onAttachRequest: () => void;
  onQuickAction: (action: BallooningQuickAction) => void;
  onPdfRejected: (reason: string) => void;
  retryBusy?: boolean;
  uploadInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadFile: (file: File) => void;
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
  drawingMode?: import("./BallooningLinkToolbar").BallooningDrawingMode;
  onDrawingMode?: (m: import("./BallooningLinkToolbar").BallooningDrawingMode) => void;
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

export const BallooningWorkspace: React.FC<BallooningWorkspaceProps> = (props) => {
  return (
    <div
      className="grid h-[min(88vh,900px)] max-h-full min-h-0 w-full grid-cols-1 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] font-[Inter,Arial,sans-serif] md:grid-cols-[220px_minmax(0,1fr)]"
      data-testid="ballooning-workspace"
    >
      <BallooningRunChatPanel
        jobLabel={props.jobLabel}
        mode={props.mode}
        isDraft={props.isDraft}
        hasDrawing={props.hasDrawing}
        rowCount={props.rows.length}
        canDownload={props.canDownload}
        historyEntries={props.historyEntries}
        selectedVersionId={props.selectedVersionId}
        onSelectHistory={props.onSelectHistory}
        feedMessages={props.feedMessages}
        onRetryExtraction={props.onRetryExtraction}
        onAttach={props.onAttachRequest}
        onQuickAction={props.onQuickAction}
        onPdfDropped={props.onUploadFile}
        onPdfRejected={props.onPdfRejected}
        retryBusy={props.retryBusy}
        busy={props.busy}
        attachBusy={props.attachBusy}
        extractionInProgress={props.extractionInProgress}
      />
      <BallooningWorkPane
        jobId={props.jobId}
        versionId={props.versionId}
        mode={props.mode}
        isDraft={props.isDraft}
        tab={props.tab}
        onTab={props.onTab}
        uploadInputRef={props.uploadInputRef}
        onAttachRequest={props.onAttachRequest}
        onUploadFile={props.onUploadFile}
        onPdfRejected={props.onPdfRejected}
        onNewDrawing={props.onNewDrawing}
        attachBusy={props.attachBusy}
        fileName={props.fileName}
        units={props.units}
        onUnitsChange={props.onUnitsChange}
        onDownload={props.onDownload}
        downloadBusy={props.downloadBusy}
        onDownloadBallooned={props.onDownloadBallooned}
        balloonedDownloadBusy={props.balloonedDownloadBusy}
        busy={props.busy}
        drawingMode={props.drawingMode}
        onDrawingMode={props.onDrawingMode}
        pendingCount={props.pendingCount}
        onRerunMeasurements={props.onRerunMeasurements}
        onOpenPending={props.onOpenPending}
        rerunBusy={props.rerunBusy}
        onRegionDrawn={props.onRegionDrawn}
        changeHistoryByRowId={props.changeHistoryByRowId}
        pendingOverlays={props.pendingOverlays}
        hasDrawing={props.hasDrawing}
        rasterUrl={props.rasterUrl}
        page={props.page}
        rows={props.rows}
        extractionInProgress={props.extractionInProgress}
        onAddRow={props.onAddRow}
        onDeleteRow={props.onDeleteRow}
        onMoveRow={props.onMoveRow}
        onRenumberRef={props.onRenumberRef}
        updateLocalRow={props.updateLocalRow}
        selectedBalloonRef={props.selectedBalloonRef}
        onSelectBalloonRef={props.onSelectBalloonRef}
        onOpenBalloonInMeasurements={props.onOpenBalloonInMeasurements}
        onRowsLocalPatch={props.onRowsLocalPatch}
        onPersistBalloonMeta={props.onPersistBalloonMeta}
        onAddBalloonAtPdf={props.onAddBalloonAtPdf}
      />
    </div>
  );
};
