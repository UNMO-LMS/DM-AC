import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import {
  type ReportPeriodPreset,
  resolvePresetRange,
  shiftLondonDays,
  todayLondon,
} from "../../lib/salesOrderReportDates";

interface Props {
  open: boolean;
  onClose: () => void;
  onDownload: (startDate: string, endDate: string) => void;
  busy?: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  busyLabel?: string;
  allowAllDates?: boolean;
  getMatchCount?: (startDate: string, endDate: string) => number;
}

type ModalPreset = ReportPeriodPreset | "all";

const PRESETS: { id: ReportPeriodPreset; label: string }[] = [
  { id: "last3", label: "Last 3 days" },
  { id: "last7", label: "Last 7 days" },
  { id: "last14", label: "Last 14 days" },
  { id: "thisMonth", label: "This month" },
  { id: "custom", label: "Custom range" },
];

export const SalesOrderReportDownloadModal: React.FC<Props> = ({
  open,
  onClose,
  onDownload,
  busy,
  title = "Download sales order report",
  description = "Choose a reporting period (Europe/London).",
  confirmLabel = "Download PDF",
  busyLabel = "Generating…",
  allowAllDates = false,
  getMatchCount,
}) => {
  const [preset, setPreset] = useState<ModalPreset>("last7");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  useEffect(() => {
    if (!open) return;
    const today = todayLondon();
    setPreset("last7");
    setCustomStart(shiftLondonDays(today, -6));
    setCustomEnd(today);
  }, [open]);

  if (!open) return null;

  const today = todayLondon();
  const presetList: { id: ModalPreset; label: string }[] = allowAllDates
    ? [...PRESETS, { id: "all", label: "All dates" }]
    : PRESETS;

  const isAllDates = preset === "all";
  const range = isAllDates
    ? { startDate: "", endDate: "" }
    : resolvePresetRange(
        preset,
        customStart || shiftLondonDays(today, -6),
        customEnd || today
      );
  const resolvedStart = range.startDate;
  const resolvedEnd = !isAllDates && range.endDate > today ? today : range.endDate;
  const invalidRange =
    preset === "custom" && Boolean(customStart && customEnd && customStart > customEnd);
  const matchCount =
    getMatchCount != null
      ? invalidRange
        ? 0
        : getMatchCount(resolvedStart, resolvedEnd)
      : null;

  const handleDownload = () => {
    if (invalidRange) return;
    if (matchCount === 0) return;
    onDownload(resolvedStart, resolvedEnd);
  };

  // body par portal: card ke andar band ho kar popup na katay
  return createPortal(
    <div
      className="fixed inset-0 z-[600] flex items-center justify-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 border border-gray-100">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{title}</h2>
            <p className="text-sm text-gray-500 mt-1">{description}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 mb-4">
          {presetList.map((p) => (
            <label
              key={p.id}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                preset === p.id ? "border-[#A00000] bg-[#FFF5F5]" : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <input
                type="radio"
                name="so-report-period"
                checked={preset === p.id}
                onChange={() => setPreset(p.id)}
                className="accent-[#A00000]"
              />
              <span className="text-sm font-medium text-gray-800">{p.label}</span>
            </label>
          ))}
        </div>

        {preset === "custom" && (
          <div className="mb-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Start</label>
                <input
                  type="date"
                  max={today}
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">End</label>
                <input
                  type="date"
                  max={today}
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            {invalidRange && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                Start date must be on or before end date.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs text-gray-500 mb-4">
          <p className="m-0">
            Period:{" "}
            {isAllDates ? (
              <span className="font-medium text-gray-700">All dates</span>
            ) : (
              <>
                <span className="font-medium text-gray-700">{resolvedStart}</span> to{" "}
                <span className="font-medium text-gray-700">{resolvedEnd}</span>
              </>
            )}
          </p>
          {matchCount !== null && (
            <span className={`font-semibold tabular-nums ${matchCount === 0 ? "text-red-600" : "text-gray-700"}`}>
              Matching records: {matchCount}
            </span>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || invalidRange || matchCount === 0}
            onClick={handleDownload}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0E1A] disabled:opacity-60"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
