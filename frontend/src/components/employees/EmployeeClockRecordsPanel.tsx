import { Clock, Download, Loader2 } from "lucide-react";
import type { EmployeeActivityFeed } from "../../types/employeeDetail.types";

const STATUS_STYLE: Record<string, string> = {
  present: "bg-emerald-50 text-emerald-700 border-emerald-100",
  late_in: "bg-amber-50 text-amber-700 border-amber-100",
  late_out: "bg-orange-50 text-orange-700 border-orange-100",
};

function statusLabel(status: string) {
  if (status === "present") return "Present";
  if (status === "late_in") return "Late In";
  if (status === "late_out") return "Late Out";
  return status.replace("_", " ");
}

export function EmployeeClockRecordsPanel({
  records,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  onExportCsv,
  exportingCsv,
}: {
  records: EmployeeActivityFeed["clockRecords"];
  fromDate?: string;
  toDate?: string;
  onFromDateChange?: (value: string) => void;
  onToDateChange?: (value: string) => void;
  onExportCsv?: () => void;
  exportingCsv?: boolean;
}) {
  const showRange = Boolean(onExportCsv && onFromDateChange && onToDateChange);

  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#A00000]" />
          <h3 className="text-[18px] font-semibold text-gray-900">Last 5 Clock In / Clock Out</h3>
        </div>
        {showRange && (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                From
              </label>
              <input
                type="date"
                value={fromDate || ""}
                onChange={(e) => {
                  const next = e.target.value;
                  onFromDateChange?.(next);
                  if (toDate && next && next > toDate) onToDateChange?.(next);
                }}
                className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                To
              </label>
              <input
                type="date"
                value={toDate || ""}
                onChange={(e) => {
                  const next = e.target.value;
                  onToDateChange?.(next);
                  if (fromDate && next && next < fromDate) onFromDateChange?.(next);
                }}
                className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              />
            </div>
            <button
              type="button"
              onClick={onExportCsv}
              disabled={exportingCsv || !fromDate || !toDate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-60 h-[34px]"
              title="Download CSV of clock-in history for the selected range"
            >
              {exportingCsv ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A00000]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#A00000]" />
              )}
              {exportingCsv ? "Exporting..." : "Export Clocks"}
            </button>
          </div>
        )}
      </div>
      {records.length === 0 ? (
        <p className="text-sm text-gray-400">No clock sessions found.</p>
      ) : (
        <div className="space-y-4">
          {records.slice(0, 5).map((r, idx) => (
            <div key={`${r.date}-${idx}`} className="flex items-start gap-3 pb-4 border-b border-gray-100 last:border-0 last:pb-0">
              <div className="w-1 self-stretch rounded-full bg-[#A00000]/20 shrink-0" />
              <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
                <div>
                  <div className="text-sm font-semibold text-gray-900">{r.date}</div>
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900">{r.clockIn}</div>
                  <div className="text-xs text-gray-500">Clock In</div>
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900">{r.clockOut}</div>
                  <div className="text-xs text-gray-500">Clock Out</div>
                </div>
                <span
                  className={`justify-self-start sm:justify-self-end text-xs font-semibold px-3 py-1 rounded-full border ${
                    STATUS_STYLE[r.status] || STATUS_STYLE.present
                  }`}
                >
                  {statusLabel(r.status)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
