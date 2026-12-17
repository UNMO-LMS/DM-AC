import React from "react";
import { Paperclip } from "lucide-react";
import type { BallooningQuickAction, BallooningWorkspaceMode } from "./ballooningTypes";
import { isBallooningQuickActionDisabled } from "./ballooningQuickActions";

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

const LABELS: Record<BallooningQuickAction, string> = {
  attach: "Attach drawing",
  rerun: "Re-run extraction",
  download: "Download Inspection Reports",
  new_drawing: "New drawing",
};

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
  const disableInput = isBallooningQuickActionDisabled("attach", { busy, attachBusy, extractionInProgress });

  return (
    <div
      className="shrink-0 border-t border-[#e6e1dd] bg-[#fafafa] px-3 py-2.5 dark:border-[#332e2c] dark:bg-[#161413]"
      data-testid="ballooning-chat-composer"
    >
      <div className="mb-2 flex flex-wrap gap-1.5" role="toolbar" aria-label="Quick actions">
        {chips.map((id) => (
          <button
            key={id}
            type="button"
            disabled={isBallooningQuickActionDisabled(id, { busy, attachBusy, extractionInProgress })}
            onClick={() => (id === "attach" ? onAttach() : onQuickAction(id))}
            className="rounded-full border border-[#e6e1dd] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1d1b1a] hover:border-[#A00000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000] disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9]"
          >
            {LABELS[id]}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onAttach}
        disabled={disableInput}
        aria-label="Attach PDF drawing"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#d0cac6] bg-white py-2.5 text-xs font-semibold text-[#756f6b] hover:border-[#A00000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000] disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#a39a95]"
      >
        <Paperclip className="h-4 w-4" aria-hidden />
        Attach PDF
      </button>
    </div>
  );
};
