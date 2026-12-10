import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { blockNonIntegerTimeKeys, formatDurationShort, parseWholeMinutes, parseWholeSeconds } from "../../lib/timeInputUtils";

type Props = {
  open: boolean;
  title: string;
  subtitle?: string;
  plannedMinutes: number;
  suggestedMinutes: number;
  phaseLabel: "Setup" | "Labor";
  assignedQuantity?: number;
  /** Elapsed seconds on the shop-floor clock (for time-appeal when machinist enters more). */
  suggestedSeconds?: number;
  confirmLabel?: string;
  /** Extra context under planned time (e.g. per-unit routing breakdown). */
  plannedDetail?: string;
  onCancel: () => void;
  onConfirm: (
    actualMinutes: number,
    startDateTime?: string,
    completionDateTime?: string,
    producedQty?: number,
    isPartial?: boolean,
    actualSeconds?: number,
    timeAppeal?: {
      phase: "Setup" | "Labor";
      clockSeconds: number;
      requestedSeconds: number;
      note: string;
    } | null
  ) => void;
};

function toLocalDatetimeString(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function totalSecondsFromParts(minutes: number, seconds: number): number {
  return Math.max(0, parseWholeMinutes(minutes) * 60 + parseWholeSeconds(seconds));
}

/** Prompt for actual minutes/seconds, produced quantity, and optional back-dated start/completion timestamps. */
export const ActualTimePromptModal: React.FC<Props> = ({
  open,
  title,
  subtitle,
  plannedMinutes,
  suggestedMinutes,
  phaseLabel,
  assignedQuantity = 1,
  confirmLabel = "Confirm & Continue",
  plannedDetail,
  suggestedSeconds: suggestedSecondsProp,
  onCancel,
  onConfirm,
}) => {
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [startDateTime, setStartDateTime] = useState<string>(toLocalDatetimeString());
  const [completionDateTime, setCompletionDateTime] = useState<string>(toLocalDatetimeString());
  const [showCustomDate, setShowCustomDate] = useState<boolean>(false);
  const [producedQty, setProducedQty] = useState<number>(assignedQuantity || 1);
  const [isPartial, setIsPartial] = useState<boolean>(false);
  const [appealNote, setAppealNote] = useState("");

  useEffect(() => {
    if (open) {
      const suggestedTotalSec = Math.max(0, Math.round((suggestedMinutes || 0) * 60));
      setMinutes(Math.floor(suggestedTotalSec / 60));
      setSeconds(suggestedTotalSec % 60);
      setProducedQty(assignedQuantity || 1);
      setIsPartial(false);
      setAppealNote("");
      const now = new Date();
      setCompletionDateTime(toLocalDatetimeString(now));

      const pMins = Math.max(1, Math.round(suggestedMinutes || plannedMinutes || 30));
      const startTime = new Date(now.getTime() - pMins * 60000);
      setStartDateTime(toLocalDatetimeString(startTime));
    }
  }, [open, suggestedMinutes, plannedMinutes, assignedQuantity]);

  if (!open) return null;

  const planned = Math.max(0, Math.round(plannedMinutes || 0));
  const totalSeconds = totalSecondsFromParts(minutes, seconds);
  const clockSeconds = Math.max(
    0,
    suggestedSecondsProp != null
      ? Math.round(suggestedSecondsProp)
      : Math.round((suggestedMinutes || 0) * 60)
  );
  const needsTimeAppeal = clockSeconds > 0 && totalSeconds > clockSeconds + 30;
  const needsManagerTimeReview =
    planned > 0 && Math.abs(totalSeconds - planned * 60) > 30;
  const isFasterThanPlanned = planned > 0 && totalSeconds < planned * 60 - 30;
  const differs = needsManagerTimeReview && !isFasterThanPlanned;
  const invalidDuration = totalSeconds <= 0;
  const invalidAppeal = needsTimeAppeal && appealNote.trim().length < 10;
  const invalidDates =
    showCustomDate &&
    !!startDateTime &&
    !!completionDateTime &&
    new Date(startDateTime).getTime() > new Date(completionDateTime).getTime();

  return (
    <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            {subtitle ? <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p> : null}
          </div>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-xl bg-gray-50 border border-gray-100 px-3.5 py-2.5 text-xs text-gray-600 space-y-1">
            <p className="m-0">
              Planned {phaseLabel.toLowerCase()} time:{" "}
              <span className="font-extrabold text-gray-900">{planned} min</span>
              {phaseLabel === "Labor" ? " total" : ""}
            </p>
            {plannedDetail ? (
              <p className="m-0 text-[11px] text-gray-500 leading-snug">{plannedDetail}</p>
            ) : null}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              How long did {phaseLabel.toLowerCase()} actually run?
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="block text-[10px] font-semibold text-gray-500 mb-1">Minutes</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={minutes}
                  inputMode="numeric"
                  onKeyDown={blockNonIntegerTimeKeys}
                  onChange={(e) => setMinutes(parseWholeMinutes(e.target.value))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-[#A00000]"
                />
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-gray-500 mb-1">Seconds</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  step={1}
                  value={seconds}
                  inputMode="numeric"
                  onKeyDown={blockNonIntegerTimeKeys}
                  onChange={(e) => setSeconds(parseWholeSeconds(e.target.value))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-[#A00000]"
                />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {planned > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMinutes(planned);
                    setSeconds(0);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                >
                  Use planned ({planned} min)
                </button>
              )}
              {suggestedMinutes > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const suggestedTotalSec = Math.max(0, Math.round(suggestedMinutes * 60));
                    setMinutes(Math.floor(suggestedTotalSec / 60));
                    setSeconds(suggestedTotalSec % 60);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                >
                  Use elapsed ({Math.round(suggestedMinutes)} min)
                </button>
              )}
            </div>
          </div>

          {showCustomDate && (
            <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3.5 space-y-3 text-xs">
              <p className="font-bold text-gray-900 text-xs">📅 Review or Adjust Actual Session Timestamps</p>
              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label className="block text-gray-600 text-[11px] font-medium mb-1">
                    Actual Start Date & Time:
                  </label>
                  <input
                    type="datetime-local"
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-900 bg-white focus:outline-none focus:border-[#A00000]"
                  />
                </div>
                <div>
                  <label className="block text-gray-600 text-[11px] font-medium mb-1">
                    Actual Completion Date & Time:
                  </label>
                  <input
                    type="datetime-local"
                    value={completionDateTime}
                    onChange={(e) => setCompletionDateTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-900 bg-white focus:outline-none focus:border-[#A00000]"
                  />
                </div>
              </div>
            </div>
          )}

          {!showCustomDate && (
            <button
              type="button"
              onClick={() => setShowCustomDate(true)}
              className="text-xs font-bold text-[#A00000] hover:underline flex items-center gap-1"
            >
              📅 Adjust actual start / completion date & time
            </button>
          )}

          {invalidDuration ? (
            <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed font-bold">
              Enter at least 1 second of actual {phaseLabel.toLowerCase()} time.
            </p>
          ) : isFasterThanPlanned ? (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed font-semibold">
              Faster than plan ({formatDurationShort(totalSeconds)} vs {planned} min planned). Line manager approval
              is still required before this time is booked.
            </p>
          ) : showCustomDate && invalidDates ? (
            <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed font-semibold">
              ⚠️ Actual Start Date & Time cannot be later than Actual Completion Date & Time.
            </p>
          ) : differs || needsManagerTimeReview ? (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 leading-relaxed">
              Actual time differs from the {planned}-minute plan. Your line manager must approve before this time is
              booked{needsManagerTimeReview ? " (planned time is used until then)" : ""}.
            </p>
          ) : null}

          {needsTimeAppeal || needsManagerTimeReview ? (
            <div className="rounded-xl border border-[#A00000]/20 bg-[#fdf4f6] px-3.5 py-3 space-y-2">
              <p className="text-[11px] font-bold text-[#A00000] m-0">
                {needsTimeAppeal
                  ? `Entered time is longer than the clocked session (${formatDurationShort(clockSeconds)}). `
                  : ""}
                Line manager approval is required for this {phaseLabel.toLowerCase()} time adjustment.
              </p>
              <label className="block text-[11px] font-semibold text-gray-700">
                Reason for adjustment (required)
              </label>
              <textarea
                value={appealNote}
                onChange={(e) => setAppealNote(e.target.value)}
                rows={3}
                placeholder="e.g. Setup was finished earlier but I forgot to mark complete on the timer."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
              />
              {invalidAppeal ? (
                <p className="text-[10px] text-red-700 font-semibold m-0">Please enter at least 10 characters.</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={invalidDuration || invalidDates || invalidAppeal}
            onClick={() =>
              onConfirm(
                totalSeconds / 60,
                showCustomDate ? startDateTime : undefined,
                showCustomDate ? completionDateTime : undefined,
                phaseLabel === "Labor" ? producedQty : undefined,
                phaseLabel === "Labor" ? isPartial : undefined,
                totalSeconds,
                needsTimeAppeal || needsManagerTimeReview
                  ? {
                      phase: phaseLabel,
                      clockSeconds,
                      requestedSeconds: totalSeconds,
                      note:
                        appealNote.trim() ||
                        (needsManagerTimeReview
                          ? `${phaseLabel} time differs from ${planned} min plan (${formatDurationShort(totalSeconds)} reported).`
                          : ""),
                    }
                  : null
              )
            }
            className="px-4 py-2.5 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#800000] disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition-colors"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
