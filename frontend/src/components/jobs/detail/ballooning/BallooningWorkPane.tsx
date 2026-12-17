import React, { useCallback } from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import { versionHasPrintedBalloons } from "../../../../lib/dimensionalBalloonDetect";
import { BallooningDrawingPane } from "./BallooningDrawingPane";
import { BallooningMeasurementsTable } from "./BallooningMeasurementsTable";
import { BallooningTabBar, type BallooningTab } from "./BallooningTabBar";
import { BallooningToolbar } from "./BallooningToolbar";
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
  busy?: boolean;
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
  busy,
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
        onNewDrawing={onNewDrawing}
        newDrawingDisabled={extractionInProgress || attachBusy}
      />
      <BallooningTabBar tab={tab} onTab={onTab} />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "drawing" ? (
          <BallooningDrawingPane
            hasDrawing={hasDrawing}
            onAttachClick={triggerAttach}
            jobId={jobId}
            versionId={versionId}
            rasterUrl={rasterUrl}
            page={page}
            rows={rows}
            readOnly={readOnlyTable}
            selectedBalloonRef={selectedBalloonRef}
            onSelectBalloonRef={onSelectBalloonRef}
            onRowsLocalPatch={onRowsLocalPatch}
            onPersistBalloonMeta={onPersistBalloonMeta}
            onAddBalloonAtPdf={onAddBalloonAtPdf}
          />
        ) : (
          <BallooningMeasurementsTable
            rows={rows}
            readOnly={readOnlyTable}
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
          />
        )}
      </div>
    </main>
  );
};
