import { Bot, X } from "lucide-react";

/**
 * Live agent summary strip — guided walkthrough is handled by driver.js Tour (header button).
 */
export function PlanningAgentGuide({
  summary,
  actionCount,
  onShowAction,
  onDismiss,
}: {
  summary: string;
  actionCount: number;
  onShowAction: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div
      data-tutorial="pp-agent"
      className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 min-h-[48px] px-3 py-2 rounded-md bg-white border border-[#ECEEF1]"
    >
      <div className="w-7 h-7 rounded-[5px] bg-[#A8101B] text-white flex items-center justify-center shrink-0">
        <Bot className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[12px] font-bold leading-4 text-[#292D35]">MRP Planning Agent</p>
        <p className="text-[11px] leading-4 text-[#6B7280]">{summary}</p>
      </div>
      {actionCount > 0 && (
        <button
          type="button"
          onClick={onShowAction}
          className="shrink-0 h-[26px] px-3 rounded-full border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#B91C1C] hover:bg-red-50 cursor-pointer transition-colors"
        >
          Show {actionCount} needing action
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 p-1 text-[#777777] hover:text-gray-900 cursor-pointer"
          aria-label="Dismiss agent summary"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
