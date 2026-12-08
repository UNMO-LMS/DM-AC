import React, { useCallback } from "react";
import type { RunFeedMessage, BallooningHistoryEntry, BallooningQuickAction, BallooningWorkspaceMode } from "./ballooningTypes";
import { BallooningHistoryList } from "./BallooningHistoryList";
import { BallooningRunFeed } from "./BallooningRunFeed";
import { BallooningChatComposer } from "./BallooningChatComposer";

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
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#e6e1dd] bg-white dark:border-[#332e2c] dark:bg-[#1f1c1b] max-md:max-h-[42vh]"
      data-testid="ballooning-chat-panel"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <p className="flex items-center justify-between gap-2 border-b border-[#e6e1dd] px-4 py-3.5 text-sm font-bold text-[#1d1b1a] dark:border-[#332e2c] dark:text-[#f1ece9]">
        <span>Ballooning</span>
        {jobLabel ? (
          <span className="truncate text-xs font-normal text-[#756f6b] dark:text-[#a39a95]">{jobLabel}</span>
        ) : null}
      </p>
      <div className="shrink-0 border-b border-[#e6e1dd] px-4 py-3 dark:border-[#332e2c]">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#756f6b] dark:text-[#a39a95]">
          History
        </p>
        <BallooningHistoryList
          entries={historyEntries}
          selectedVersionId={selectedVersionId}
          onSelect={onSelectHistory}
          disabled={busy}
        />
      </div>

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
