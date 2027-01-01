import { Bot, Sparkles, X } from "lucide-react";

/**
 * Live agent summary strip — guided walkthrough is handled by driver.js Tour (FormTourButton).
 */
export function PlanningAgentGuide({
  summary,
  onDismiss,
}: {
  summary: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      data-tutorial="pp-agent"
      className="rounded-2xl border border-[#A00000]/20 bg-gradient-to-br from-red-50/90 via-white to-amber-50/50 p-5 shadow-sm relative overflow-hidden"
    >
      <div className="absolute top-0 right-0 w-32 h-32 bg-[#A00000]/5 rounded-full blur-2xl pointer-events-none" />
      <div className="flex items-start gap-4 relative">
        <div className="w-12 h-12 rounded-2xl bg-[#A00000] text-white flex items-center justify-center shrink-0 shadow-md">
          <Bot className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#A00000]" />
              MRP Planning Agent
            </p>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-white/80"
                aria-label="Dismiss agent summary"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-sm text-gray-700 leading-relaxed">{summary}</p>
          <p className="text-xs text-gray-500 mt-2">
            Prefer a step-by-step walkthrough? Use <span className="font-semibold text-[#A00000]">Take a Tour</span> in
            the header — it highlights each section on this page.
          </p>
        </div>
      </div>
    </div>
  );
}
