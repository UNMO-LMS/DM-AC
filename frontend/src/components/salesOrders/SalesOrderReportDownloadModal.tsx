import React, { useEffect, useState } from "react";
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
}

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
}) => {
  const [preset, setPreset] = useState<ReportPeriodPreset>("last7");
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
  const { startDate, endDate } = resolvePresetRange(
    preset,
    customStart || shiftLondonDays(today, -6),
    customEnd || today
  );

  const handleDownload = () => {
    let end = endDate;
    if (end > today) end = today;
    onDownload(startDate, end);
  };

  return (
    <div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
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
          {PRESETS.map((p) => (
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
          <div className="grid grid-cols-2 gap-3 mb-4">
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
        )}

        <p className="text-xs text-gray-500 mb-4">
          Period: <span className="font-medium text-gray-700">{startDate}</span> to{" "}
          <span className="font-medium text-gray-700">{endDate > today ? today : endDate}</span>
        </p>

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
            disabled={busy}
            onClick={handleDownload}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0E1A] disabled:opacity-60"
          >
            {busy ? "Generating…" : "Download PDF"}
          </button>
        </div>
      </div>
    </div>
  );
};
