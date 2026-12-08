import React, { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, X } from "lucide-react";

export type TravelerFinalReportOption = {
  versionId: number;
  versionNo: number;
  finalizedAt: string | null;
  pdfGeneratedAt: string | null;
  displayFileName: string;
};

function formatReportDate(r: TravelerFinalReportOption): string {
  const raw = r.pdfGeneratedAt ?? r.finalizedAt;
  if (!raw) return `v${r.versionNo}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return `v${r.versionNo}`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

interface Props {
  open: boolean;
  jobNumber: string;
  reports: TravelerFinalReportOption[];
  downloading?: boolean;
  onClose: () => void;
  onDownloadWith: (versionIds: number[]) => void;
  onDownloadWithout: () => void;
}

export const JobTravelerInspectionReportsDialog: React.FC<Props> = ({
  open,
  jobNumber,
  reports,
  downloading = false,
  onClose,
  onDownloadWith,
  onDownloadWithout,
}) => {
  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (open) setSelected(new Set());
  }, [open]);

  const orderedReports = useMemo(
    () => [...reports].sort((a, b) => a.versionNo - b.versionNo),
    [reports]
  );

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedIds = useMemo(() => {
    return orderedReports.filter((r) => selected.has(r.versionId)).map((r) => r.versionId);
  }, [orderedReports, selected]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <div
        className="w-full max-w-lg rounded-2xl bg-white shadow-xl"
        role="dialog"
        aria-labelledby="traveler-reports-title"
      >
        <div className="flex items-start justify-between border-b border-[#e8e8ed] px-5 py-4">
          <div>
            <h2 id="traveler-reports-title" className="text-[17px] font-bold text-[#1c1c1e]">
              Include inspection reports?
            </h2>
            <p className="mt-1 text-[13px] text-[#6b6b70]">
              Job {jobNumber} has finalized SI-QC-043 reports. Append selected PDFs after the traveler.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg p-1 text-[#6b6b70] hover:bg-[#f2f2f7]"
            onClick={onClose}
            disabled={downloading}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="max-h-[50vh] overflow-y-auto px-5 py-3 space-y-2">
          {orderedReports.map((r) => (
            <li key={r.versionId}>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e8e8ed] px-3 py-2.5 hover:bg-[#fafafa]">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[#A00000]"
                  checked={selected.has(r.versionId)}
                  onChange={() => toggle(r.versionId)}
                  disabled={downloading}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1c1c1e]">
                    <FileText className="h-4 w-4 shrink-0 text-[#A00000]" />
                    <span className="truncate" title={r.displayFileName}>
                      {r.displayFileName}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#8a8a90]">
                    Version {r.versionNo} · {formatReportDate(r)}
                  </p>
                </div>
              </label>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-2 border-t border-[#e8e8ed] px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="rounded-xl border border-[#d1d1d6] px-4 py-2.5 text-[14px] font-semibold text-[#1c1c1e] hover:bg-[#f2f2f7] disabled:opacity-50"
            onClick={onDownloadWithout}
            disabled={downloading}
          >
            Download without
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#A00000] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#8A0000] disabled:opacity-50"
            onClick={() => onDownloadWith(selectedIds)}
            disabled={downloading}
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Download with selected
          </button>
        </div>
      </div>
    </div>
  );
};
