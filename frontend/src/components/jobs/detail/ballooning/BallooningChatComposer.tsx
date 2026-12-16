import React from "react";
import { Paperclip, RefreshCw } from "lucide-react";
import type { BallooningQuickAction, BallooningWorkspaceMode } from "./ballooningTypes";
import { isBallooningQuickActionDisabled } from "./ballooningQuickActions";

// change5: bottom-anchored sidebar actions (Re-run extraction + dashed Attach PDF)

type Props = {
  mode: BallooningWorkspaceMode;
  isDraft: boolean;
  hasDrawing: boolean;
  rowCount: number;
  canDownload: boolean;
  onAttach: () => void;
  onQuickAction: (action: BallooningQuickAction) => void;
  attachBusy?: boolean;
  busy?: boolean;
  extractionInProgress?: boolean;
};

export function resolveQuickActions(input: {
  mode: BallooningWorkspaceMode;
  isDraft: boolean;
  hasDrawing: boolean;
  canDownload: boolean;
}): BallooningQuickAction[] {
  const chips: BallooningQuickAction[] = ["attach"];
  if (input.hasDrawing && input.mode !== "running") {
    chips.push("rerun");
  }
  if (input.canDownload) {
    chips.push("download");
  }
  chips.push("new_drawing");
  return chips;
}

export const BallooningChatComposer: React.FC<Props> = ({
  mode,
  isDraft,
  hasDrawing,
  canDownload,
  onAttach,
  onQuickAction,
  attachBusy,
  busy,
  extractionInProgress,
}) => {
  const chips = resolveQuickActions({ mode, isDraft, hasDrawing, canDownload });
  const state = { busy, attachBusy, extractionInProgress };
  const disableInput = isBallooningQuickActionDisabled("attach", state);
  const showRerun = chips.includes("rerun");

  return (
    <div
      className="flex shrink-0 flex-col gap-1.5 border-t border-[#E5E7EB] bg-white px-4 py-3"
      data-testid="ballooning-chat-composer"
    >
      {showRerun ? (
        <button
          type="button"
          disabled={isBallooningQuickActionDisabled("rerun", state)}
          onClick={() => onQuickAction("rerun")}
          className="flex h-[26px] w-full items-center justify-center gap-1.5 rounded-[7px] bg-[#F3F4F5] text-[9px] font-medium text-[#202124] hover:bg-[#ECEDEF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
        >
          <RefreshCw className="h-[10px] w-[10px]" strokeWidth={1.9} aria-hidden />
          Re-run extraction
        </button>
      ) : null}
      <button
        type="button"
        onClick={onAttach}
        disabled={disableInput}
        aria-label="Attach PDF drawing"
        className="flex h-[26px] w-full items-center justify-center gap-1.5 rounded-[7px] border border-dashed border-[#BFC3C8] bg-white text-[9px] font-medium text-[#202124] hover:border-[#A30D19] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
      >
        <Paperclip className="h-[10px] w-[10px]" strokeWidth={1.9} aria-hidden />
        Attach PDF
      </button>
    </div>
  );
};
