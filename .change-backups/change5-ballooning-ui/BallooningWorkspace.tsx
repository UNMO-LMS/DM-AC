import React from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import type { BallooningHistoryEntry, BallooningQuickAction, RunFeedMessage } from "./ballooningTypes";
import { BallooningRunChatPanel } from "./BallooningRunChatPanel";
import { BallooningWorkPane } from "./BallooningWorkPane";
import type { BallooningTab } from "./BallooningTabBar";
import type { BallooningWorkspaceMode } from "./ballooningTypes";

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
  busy?: boolean;
  hasDrawing: boolean;
  rasterUrl: string;
  page: number;
  rows: DimensionalPlanRow[];
  extractionInProgress?: boolean;
  onAddRow: () => void;
  onDeleteRow: (id: number) => void;
  onMoveRow: (idx: number, delta: -1 | 1) => void;
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
};

export const BallooningWorkspace: React.FC<BallooningWorkspaceProps> = (props) => {
  return (
    <div
      className="grid h-[min(88vh,900px)] min-h-[480px] w-full grid-cols-1 gap-3 bg-[#f6f4f2] p-0 dark:bg-[#161413] md:grid-cols-[minmax(280px,350px)_1fr]"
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
        busy={props.busy}
        hasDrawing={props.hasDrawing}
        rasterUrl={props.rasterUrl}
        page={props.page}
        rows={props.rows}
        extractionInProgress={props.extractionInProgress}
        onAddRow={props.onAddRow}
        onDeleteRow={props.onDeleteRow}
        onMoveRow={props.onMoveRow}
        updateLocalRow={props.updateLocalRow}
        selectedBalloonRef={props.selectedBalloonRef}
        onSelectBalloonRef={props.onSelectBalloonRef}
      />
    </div>
  );
};
