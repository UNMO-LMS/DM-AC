import React from "react";
import { History, Package, Recycle, Trash2, X } from "lucide-react";
import type { JobComponentConditionHistoryEntry, JobComponentConditionSummary } from "../../types/job.types";

interface Props {
  summary?: JobComponentConditionSummary[];
  history?: JobComponentConditionHistoryEntry[];
  onClose: () => void;
}

function formatHistoryDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/** Read-only component condition for machinists (admin-recorded reusable / destroyed). */
export const MachinistComponentConditionView: React.FC<Props> = ({
  summary = [],
  history = [],
  onClose,
}) => {
  const rows = summary.filter((s) => s.remainingOnJob > 0 || s.returnedReusable > 0 || s.destroyed > 0);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900 m-0">View Component Condition</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Reusable and destroyed quantities recorded by admin for this job.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {rows.length === 0 && history.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              No component condition has been recorded for this job yet.
            </div>
          ) : (
            <>
              {rows.length > 0 && (
                <div className="space-y-3">
                  {rows.map((row) => (
                    <div key={row.componentItemId} className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                      <div className="flex items-center gap-2 mb-2">
                        <Package className="w-4 h-4 text-[#A00000]" />
                        <p className="text-sm font-semibold text-gray-900 m-0">{row.componentItemName}</p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-white border border-gray-100 px-2 py-2">
                          <p className="text-[10px] uppercase font-bold text-gray-400 m-0">Remaining</p>
                          <p className="text-sm font-bold text-gray-900 m-0 mt-0.5">{row.remainingOnJob}</p>
                        </div>
                        <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-2">
                          <p className="text-[10px] uppercase font-bold text-emerald-700 m-0 inline-flex items-center gap-1 justify-center w-full">
                            <Recycle className="w-3 h-3" /> Reusable
                          </p>
                          <p className="text-sm font-bold text-emerald-800 m-0 mt-0.5">{row.returnedReusable}</p>
                        </div>
                        <div className="rounded-lg bg-red-50 border border-red-100 px-2 py-2">
                          <p className="text-[10px] uppercase font-bold text-red-700 m-0 inline-flex items-center gap-1 justify-center w-full">
                            <Trash2 className="w-3 h-3" /> Destroyed
                          </p>
                          <p className="text-sm font-bold text-red-800 m-0 mt-0.5">{row.destroyed}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {history.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Submission history
                  </p>
                  <div className="space-y-2">
                    {history.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 m-0 truncate">{entry.itemName}</p>
                          <p className="text-xs text-gray-500 m-0 mt-0.5 flex flex-wrap items-center gap-1">
                            <span>
                              {entry.quantity} × {entry.conditionType === "reusable" ? "reusable" : "destroyed"}
                            </span>
                            {entry.conditionType === "destroyed" && entry.replacementPoNumber && (
                              <a
                                href={
                                  entry.replacementPoId
                                    ? `/purchase-orders/edit/${entry.replacementPoId}`
                                    : undefined
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fdecec] text-[#A00000]"
                              >
                                Blank PO {entry.replacementPoNumber}
                              </a>
                            )}
                          </p>
                        </div>
                        <span className="text-[11px] text-gray-400 shrink-0">{formatHistoryDate(entry.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-4 border-t border-gray-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
