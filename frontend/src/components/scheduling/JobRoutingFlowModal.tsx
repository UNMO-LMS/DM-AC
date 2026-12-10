import React from "react";
import { X, Eye } from "lucide-react";
import type { NextQueuedOpInfo } from "../../lib/schedulingBoardFilters";

export interface JobRoutingFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobId: number | string;
  title: string;
  subtitle?: string;
  qty?: number;
  nextQueuedOperation: NextQueuedOpInfo;
  onSelectAssignment?: (assignmentId: number) => void;
}

export const JobRoutingFlowModal: React.FC<JobRoutingFlowModalProps> = ({
  isOpen,
  onClose,
  jobId,
  title,
  subtitle,
  qty,
  nextQueuedOperation,
  onSelectAssignment,
}) => {
  if (!isOpen || !nextQueuedOperation) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl w-full max-w-lg border border-gray-100 p-6 flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#A00000] text-white text-xs font-bold font-mono">
                Job #{jobId}
              </span>
              <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                {nextQueuedOperation.totalOpCount} Operations Sequence
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900 mt-1.5">{title}</h3>
            <p className="text-xs text-gray-500">
              {subtitle ? `${subtitle} · ` : ""}Qty {qty ?? 0}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="my-4 flex-1 overflow-y-auto pr-1 space-y-3 custom-scrollbar">
          <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">
            Full Production Routing Sequence
          </p>
          <div className="space-y-2">
            {nextQueuedOperation.allJobOperations?.map((step) => {
              const isCurrent = step.isCurrent;
              const isDone = step.isCompleted;
              const st = String(step.schedulingStatus || "").toLowerCase();
              const isToolBlocked = Boolean(step.isToolBlocked);
              const isPaused = st === "paused" || isToolBlocked;
              const isRunning = !isPaused && (st === "running" || st === "setup_ready");

              const statusLabel = isDone
                ? "Completed"
                : isToolBlocked
                  ? "Halted · Tool"
                  : isRunning
                    ? "Active"
                    : isPaused
                      ? "Paused"
                      : "Pending";

              const statusBadgeStyle = isDone
                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                : isToolBlocked
                  ? "bg-red-100 text-red-900 border-red-200 font-bold"
                  : isRunning
                    ? "bg-blue-100 text-blue-900 border-blue-200"
                    : isPaused
                      ? "bg-amber-100 text-amber-900 border-amber-200"
                      : "bg-slate-100 text-slate-700 border-slate-200";

              return (
                <div
                  key={step.id}
                  className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    isCurrent
                      ? isRunning
                        ? "bg-blue-50/70 border-blue-400 shadow-sm ring-2 ring-blue-400/30"
                        : "bg-slate-50/90 border-slate-300 shadow-sm ring-1 ring-slate-300"
                      : isDone
                        ? "bg-emerald-50/60 border-emerald-200 opacity-80"
                        : "bg-gray-50/70 border-gray-200"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono text-xs font-black shrink-0 ${
                        isDone
                          ? "bg-emerald-600 text-white"
                          : isRunning
                            ? "bg-blue-600 text-white"
                            : isCurrent
                              ? "bg-slate-700 text-white"
                              : "bg-gray-200 text-gray-700"
                      }`}
                    >
                      {isDone ? "✓" : step.sequence}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-900 truncate">
                          {step.opCode} — {step.operationName}
                        </span>
                        {isCurrent && (
                          <span className="text-[9px] font-bold uppercase bg-slate-700 text-white px-1.5 py-0.5 rounded">
                            {isRunning ? "Active Now" : "This Operation"}
                          </span>
                        )}
                        {!isCurrent && isRunning && (
                          <span className="text-[9px] font-bold uppercase bg-blue-600 text-white px-1.5 py-0.5 rounded animate-pulse">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 truncate mt-0.5">
                        Machine: <strong className="text-gray-800 font-semibold">{step.machineName}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border ${statusBadgeStyle}`}
                    >
                      {statusLabel}
                    </span>
                    {onSelectAssignment ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectAssignment(step.id);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#A00000] text-slate-700 hover:text-white text-[10px] font-bold transition-all shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        Details
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-gray-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
