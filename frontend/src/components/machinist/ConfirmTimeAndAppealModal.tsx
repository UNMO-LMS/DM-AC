import React, { useState, useEffect, useMemo } from "react";
import { Clock, RotateCcw, ChevronRight, X } from "lucide-react";

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const remSec = s % 3600;
  const mins = Math.floor(remSec / 60);
  const secs = remSec % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs} hr${hrs > 1 ? "s" : ""}`;
  if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
  if (mins > 0) return `${mins} min`;
  return `${secs}s`;
}

export function parseWorkDurationSeconds(
  startTime?: string | null,
  endTime?: string | null
): { seconds: number; isOvernight?: boolean; suggestPm?: { fixedTime: string; label: string } } {
  if (!startTime || !endTime) return { seconds: 0 };
  const [shStr, smStr] = startTime.split(":");
  const [ehStr, emStr] = endTime.split(":");
  const sh = parseInt(shStr, 10);
  const sm = parseInt(smStr, 10);
  const eh = parseInt(ehStr, 10);
  const em = parseInt(emStr, 10);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return { seconds: 0 };

  const startTotalMinutes = sh * 60 + sm;
  const endTotalMinutes = eh * 60 + em;

  if (startTotalMinutes === endTotalMinutes) return { seconds: 0 };

  let suggestPm: { fixedTime: string; label: string } | undefined;
  // If user entered 12:xx AM (00:xx) while start was morning/daytime (1 <= sh <= 12):
  // 11:37 AM to 12:37 AM is mathematically 13 hours across midnight.
  // Suggest 12:37 PM (1 hour) so the user can easily fix the browser AM/PM default.
  if (eh === 0 && sh >= 1 && sh <= 12) {
    const fixedEnd = `12:${String(em).padStart(2, "0")}`;
    suggestPm = {
      fixedTime: fixedEnd,
      label: `12:${String(em).padStart(2, "0")} PM`,
    };
  }

  // Case 1: Standard same-day range (end is after start)
  if (endTotalMinutes > startTotalMinutes) {
    return { seconds: (endTotalMinutes - startTotalMinutes) * 60, suggestPm };
  }

  // Case 2: Overnight / next-day shift crossing midnight (e.g. 23:37 to 00:37 = 1 hr; 11:37 to 00:37 = 13 hrs)
  const overnightMinutes = (endTotalMinutes + 24 * 60) - startTotalMinutes;
  return { seconds: overnightMinutes * 60, isOvernight: true, suggestPm };
}

type Props = {
  open: boolean;
  jobOperationLabel: string;
  phase: "setup" | "labor";
  clockSeconds: number;
  priorSetupSeconds?: number;
  priorRuntimeSeconds?: number;
  onClose: () => void;
  onConfirmDirectTime: () => void;
  onSubmitAppeal: (data: {
    reason: string;
    workDate: string;
    workStartTime: string;
    workEndTime: string;
    clockSeconds: number;
    requestedSeconds: number;
  }) => Promise<void> | void;
};

export const ConfirmTimeAndAppealModal: React.FC<Props> = ({
  open,
  jobOperationLabel,
  phase,
  clockSeconds,
  priorSetupSeconds = 0,
  priorRuntimeSeconds = 0,
  onClose,
  onConfirmDirectTime,
  onSubmitAppeal,
}) => {
  const [view, setView] = useState<"confirm" | "appeal">("confirm");
  const [reason, setReason] = useState("");
  const [workDate, setWorkDate] = useState("");
  const [workStartTime, setWorkStartTime] = useState("");
  const [workEndTime, setWorkEndTime] = useState("");
  const [manualHours, setManualHours] = useState("");
  const [manualMinutes, setManualMinutes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setView("confirm");
      setReason("");
      const today = new Date();
      setWorkDate(today.toISOString().slice(0, 10));
      setWorkStartTime("");
      setWorkEndTime("");
      setManualHours("");
      setManualMinutes("");
      setIsSubmitting(false);
    }
  }, [open]);

  const rangeInfo = useMemo(
    () => parseWorkDurationSeconds(workStartTime, workEndTime),
    [workStartTime, workEndTime]
  );

  const handleStartTimeChange = (val: string) => {
    setWorkStartTime(val);
    const parsed = parseWorkDurationSeconds(val, workEndTime);
    if (parsed.seconds > 0) {
      const h = Math.floor(parsed.seconds / 3600);
      const m = Math.floor((parsed.seconds % 3600) / 60);
      setManualHours(h > 0 ? String(h) : "0");
      setManualMinutes(String(m));
    }
  };

  const handleEndTimeChange = (val: string) => {
    setWorkEndTime(val);
    const parsed = parseWorkDurationSeconds(workStartTime, val);
    if (parsed.seconds > 0) {
      const h = Math.floor(parsed.seconds / 3600);
      const m = Math.floor((parsed.seconds % 3600) / 60);
      setManualHours(h > 0 ? String(h) : "0");
      setManualMinutes(String(m));
    }
  };

  const requestedSeconds = useMemo(() => {
    const h = parseInt(manualHours || "0", 10);
    const m = parseInt(manualMinutes || "0", 10);
    const manualTotal = (isNaN(h) ? 0 : Math.max(0, h)) * 3600 + (isNaN(m) ? 0 : Math.max(0, m)) * 60;
    if (manualTotal > 0) return manualTotal;
    return rangeInfo.seconds;
  }, [manualHours, manualMinutes, rangeInfo.seconds]);

  if (!open) return null;

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    if (!workDate) return;
    if (requestedSeconds <= 0) return;

    setIsSubmitting(true);
    try {
      await onSubmitAppeal({
        reason: reason.trim(),
        workDate,
        workStartTime,
        workEndTime,
        clockSeconds,
        requestedSeconds,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const phaseLabel = phase === "setup" ? "Setup" : "Labor / runtime";

  return (
    <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-gray-100 overflow-hidden relative animate-in fade-in zoom-in-95 duration-150">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 rounded-full p-1 transition-colors"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {view === "confirm" ? (
          <div className="p-6 sm:p-7 flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-full bg-red-50 border border-red-100 flex items-center justify-center mb-4 text-[#A00000]">
              <Clock className="w-8 h-8 text-[#A00000] stroke-[2.2]" />
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug">
              Do you really want to confirm the time?
            </h3>
            <p className="text-xs text-gray-500 mt-1 mb-6">
              This will confirm the time for this operation
            </p>

            <div className="grid grid-cols-2 gap-3 w-full mb-4">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-colors"
              >
                NO
              </button>
              <button
                type="button"
                onClick={onConfirmDirectTime}
                className="w-full py-2.5 px-4 rounded-xl bg-[#A00000] hover:bg-[#850000] text-white font-bold text-sm shadow-md shadow-red-900/10 transition-all active:scale-[0.98]"
              >
                Yes
              </button>
            </div>

            <button
              type="button"
              onClick={() => setView("appeal")}
              className="w-full p-3 rounded-xl bg-red-50/60 hover:bg-red-50 border border-red-100 hover:border-red-200 transition-colors flex items-center justify-between group text-left"
            >
              <div className="flex items-center gap-2 text-[#A00000]">
                <RotateCcw className="w-4 h-4 text-[#A00000] shrink-0" />
                <span className="text-xs font-semibold text-[#A00000]">
                  Appeal for time adjustment
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#A00000] opacity-70 group-hover:opacity-100 transition-opacity" />
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-7 max-h-[90vh] overflow-y-auto">
            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-12 h-12 rounded-full bg-red-50 border border-red-100 flex items-center justify-center mb-2.5 text-[#A00000]">
                <RotateCcw className="w-6 h-6 text-[#A00000] stroke-[2.2]" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Submit Time Adjustment Appeal</h3>
              <p className="text-[11px] text-gray-500 mt-0.5 max-w-[260px] leading-tight">
                Provide details for your line manager. This does not complete the job — only submits a review request.
              </p>
            </div>

            <form onSubmit={handleSubmitAppeal} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Job/Operation</label>
                <input
                  type="text"
                  disabled
                  value={jobOperationLabel}
                  className="w-full px-3.5 py-2.5 bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 cursor-not-allowed select-none"
                />
              </div>

              <div className="rounded-xl bg-gray-50 border border-gray-200 px-3.5 py-2.5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Recorded on timer</p>
                <p className="text-xs font-bold text-gray-900">
                  Current {phaseLabel}: {formatDuration(clockSeconds)}
                </p>
                {(priorSetupSeconds > 0 || priorRuntimeSeconds > 0) && (
                  <p className="text-[11px] text-gray-600">
                    {priorSetupSeconds > 0 && <>Prior setup: {formatDuration(priorSetupSeconds)}</>}
                    {priorSetupSeconds > 0 && priorRuntimeSeconds > 0 && " · "}
                    {priorRuntimeSeconds > 0 && <>Prior labor: {formatDuration(priorRuntimeSeconds)}</>}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Reason for adjustment</label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Forgot to clock in"
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Date worked</label>
                <input
                  type="date"
                  required
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-xs font-medium text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Time range worked</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[10px] text-gray-500 font-medium mb-0.5">Start Time</span>
                    <input
                      type="time"
                      value={workStartTime}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-gray-500 font-medium mb-0.5">End Time</span>
                    <input
                      type="time"
                      value={workEndTime}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                    />
                  </div>
                </div>
                {rangeInfo.seconds > 0 && (
                  <p className="text-[11px] text-emerald-700 font-medium mt-1.5 flex items-center gap-1">
                    <span>✓</span>
                    <span>
                      Range duration: {formatDuration(rangeInfo.seconds)}
                      {rangeInfo.isOvernight && " (overnight)"}
                    </span>
                  </p>
                )}
                {rangeInfo.suggestPm && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-2 mt-2">
                    <div>
                      <p className="font-bold text-[11px] text-amber-900">
                        End time is {workEndTime === "00:00" ? "12:00 AM (midnight)" : "12:xx AM (midnight · 13 hrs)"}
                      </p>
                      <p className="text-[10px] text-amber-700">
                        Did you mean {rangeInfo.suggestPm.label} midday?
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEndTimeChange(rangeInfo.suggestPm!.fixedTime)}
                      className="px-2.5 py-1 bg-[#A00000] text-white rounded-lg font-bold text-[10px] hover:bg-[#850000] shrink-0 transition-colors shadow-sm"
                    >
                      Use {rangeInfo.suggestPm.label}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-gray-700">Total time for adjustment</label>
                  {requestedSeconds > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {formatDuration(requestedSeconds)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="999"
                      value={manualHours}
                      onChange={(e) => setManualHours(e.target.value)}
                      placeholder="0"
                      className="w-full pl-3 pr-10 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                    />
                    <span className="absolute right-3 top-2 text-xs font-semibold text-gray-400 pointer-events-none">hrs</span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={manualMinutes}
                      onChange={(e) => setManualMinutes(e.target.value)}
                      placeholder="0"
                      className="w-full pl-3 pr-11 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                    />
                    <span className="absolute right-3 top-2 text-xs font-semibold text-gray-400 pointer-events-none">mins</span>
                  </div>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">
                  Auto-fills from time range, or enter hours and minutes directly.
                </p>
              </div>

              {requestedSeconds <= 0 && (workStartTime || workEndTime || reason) && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                  ⚠️ Please enter the time worked above (minimum 1 minute).
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !reason.trim() || !workDate || requestedSeconds <= 0}
                className="w-full mt-2 py-3 rounded-xl bg-[#A00000] hover:bg-[#850000] text-white font-bold text-xs shadow-md shadow-red-900/10 transition-all active:scale-[0.99] disabled:opacity-50"
              >
                {isSubmitting
                  ? "Submitting..."
                  : requestedSeconds > 0
                  ? `Submit Appeal (${formatDuration(requestedSeconds)})`
                  : "Submit Appeal"}
              </button>

              <button
                type="button"
                onClick={() => setView("confirm")}
                className="w-full py-1.5 text-center text-[11px] font-semibold text-gray-500 hover:text-gray-800 transition-colors"
              >
                Back to confirmation
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
