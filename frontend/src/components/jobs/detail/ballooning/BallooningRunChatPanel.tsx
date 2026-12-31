import React, { useCallback } from "react";
import { Target } from "lucide-react";
import type { RunFeedMessage, BallooningHistoryEntry, BallooningQuickAction, BallooningWorkspaceMode } from "./ballooningTypes";
import { BallooningHistoryList } from "./BallooningHistoryList";
import { BallooningRunFeed } from "./BallooningRunFeed";
import { BallooningChatComposer } from "./BallooningChatComposer";

// change5: compact 220px sidebar (header, history, status cards, bottom actions)

type Props = {
  jobLabel?: string;
  mode: BallooningWorkspaceMode;
  isDraft: boolean;
  hasDrawing: boolean;
  rowCount: number;
  canDownload: boolean;
  historyEntries: BallooningHistoryEntry[];
  selectedVersionId: number | null;
  onSelectHistory: (versionId: number) => void;
  feedMessages: RunFeedMessage[];
  onRetryExtraction?: () => void;
  onAttach: () => void;
  onQuickAction: (action: BallooningQuickAction) => void;
  onPdfDropped: (file: File) => void;
  onPdfRejected: (reason: string) => void;
  retryBusy?: boolean;
  busy?: boolean;
  attachBusy?: boolean;
  extractionInProgress?: boolean;
};

export const BallooningRunChatPanel: React.FC<Props> = ({
  jobLabel,
  mode,
  isDraft,
  hasDrawing,
  rowCount,
  canDownload,
  historyEntries,
  selectedVersionId,
  onSelectHistory,
  feedMessages,
  onRetryExtraction,
  onAttach,
  onQuickAction,
  onPdfDropped,
  onPdfRejected,
  retryBusy,
  busy,
  attachBusy,
  extractionInProgress,
}) => {
  const acceptPdfFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        onPdfRejected("Only PDF drawings are allowed.");
        return;
      }
      onPdfDropped(file);
    },
    [onPdfDropped, onPdfRejected]
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    acceptPdfFile(e.dataTransfer.files?.[0]);
  };

  return (
    <aside
      className="flex min-h-0 flex-col overflow-hidden border-r border-[#E5E7EB] bg-white max-md:max-h-[42vh] max-md:border-b max-md:border-r-0"
      data-testid="ballooning-chat-panel"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1 pt-3.5">
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#202124]">
          <Target className="h-3 w-3 text-[#A30D19]" strokeWidth={2} aria-hidden />
          <span>Ballooning</span>
        </p>
        {jobLabel ? (
          <span className="max-w-[90px] truncate rounded bg-[#F3F4F5] px-1.5 py-0.5 text-[9px] text-[#555]" title={jobLabel}>
            {jobLabel}
          </span>
        ) : null}
      </div>

      <div className="shrink-0 px-4 pt-2">
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.5px] text-[#858585]">History</p>
        <BallooningHistoryList
          entries={historyEntries}
          selectedVersionId={selectedVersionId}
          onSelect={onSelectHistory}
          disabled={busy}
        />
      </div>

      {!isDraft && hasDrawing && selectedVersionId != null ? (
        <div
          className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2.5 dark:border-amber-900/40 dark:bg-amber-950/25"
          role="status"
        >
          <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">Tools locked</p>
          <p className="mt-0.5 text-[11px] leading-snug text-amber-900 dark:text-amber-200/90">
            Finalized when you downloaded the inspection report. Balloon tools are read-only on this
            version — start <span className="font-semibold">New drawing</span> to edit.
          </p>
        </div>
      ) : null}

      <BallooningRunFeed messages={feedMessages} onRetry={onRetryExtraction} retryBusy={retryBusy} />

      <BallooningChatComposer
        mode={mode}
        isDraft={isDraft}
        hasDrawing={hasDrawing}
        rowCount={rowCount}
        canDownload={canDownload}
        onAttach={onAttach}
        onQuickAction={onQuickAction}
        attachBusy={attachBusy}
        busy={busy}
        extractionInProgress={extractionInProgress}
      />
    </aside>
  );
};
