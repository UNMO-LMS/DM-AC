import React from "react";
import type { JobListItem } from "../../../types/job.types";
import { Cog } from "lucide-react";
import { hasHaltingMachineIssue, isHaltingMachineIssue } from "../../../types/machinist.types";

interface Props {
  job: JobListItem;
}

export const JobRowOperationsPreview: React.FC<Props> = ({ job }) => {
  const operations = job.operation_jobs || [];

  if (operations.length === 0) {
    return (
      <div className="p-6 text-center text-gray-500 bg-gray-50">
        <Cog className="w-6 h-6 mx-auto mb-2 text-gray-300" />
        <p className="text-sm">No operations found for this job.</p>
      </div>
    );
  }

  return (
    <div className="p-4 bg-gray-50/50 border-t border-b border-gray-100 shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]">
      <h4 className="text-sm font-semibold text-gray-700 mb-3 px-2">Job Operations</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {operations.map((op) => {
          const issue = op.active_machine_issue;
          const issues = (op as any).active_machine_issues;
          const haltingIssue = hasHaltingMachineIssue(issues, issue || null);
          const openIssue =
            issue || (Array.isArray(issues) ? issues.find((i: any) => i?.status === "open") : null);
          const borderHalted = Boolean(op.active_tool_breakage_block || haltingIssue);

          return (
            <div
              key={op.id}
              className={`bg-white p-3 rounded-xl border shadow-sm flex items-center gap-3 ${
                borderHalted ? "border-red-300 ring-1 ring-red-200/60" : "border-gray-100"
              }`}
            >
              <span className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                {op.sequence ?? "—"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900 truncate" title={op.operation_name}>
                  {op.operation_name || `Op #${op.id}`}
                </p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {(() => {
                    const st = String(op.status || "Pending").toLowerCase();
                    const halted =
                      Boolean(op.active_tool_breakage_block || haltingIssue) ||
                      st.includes("halt") ||
                      st.includes("block");
                    const completed = st.includes("completed");
                    const pending =
                      !halted &&
                      !completed &&
                      (st.includes("pending") ||
                        st.includes("queue") ||
                        st.includes("scheduled") ||
                        !op.status);
                    const badgeClass = halted
                      ? "bg-red-50 text-red-700 border border-red-300"
                      : completed
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                        : pending
                          ? "bg-yellow-50 text-yellow-800 border border-yellow-300"
                          : "bg-gray-100 text-gray-600 border border-gray-200";
                    const label =
                      halted && !st.includes("halt") && !st.includes("block")
                        ? "Halted"
                        : op.status || "Pending";
                    return (
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}
                      >
                        {label}
                      </span>
                    );
                  })()}
                  {op.active_tool_breakage_block && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-100 text-red-800 animate-pulse">
                      ⚠ Tool Breakage
                    </span>
                  )}
                  {openIssue && !op.active_tool_breakage_block && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isHaltingMachineIssue(openIssue)
                          ? "bg-red-100 text-red-800"
                          : openIssue.severity === "quality"
                            ? "bg-blue-100 text-blue-800"
                            : openIssue.severity === "critical"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      ●{" "}
                      {openIssue.severity === "critical"
                        ? isHaltingMachineIssue(openIssue)
                          ? "Machine Down"
                          : "Machine Down (running)"
                        : openIssue.severity === "quality"
                          ? "Quality Alert"
                          : "Warning"}
                    </span>
                  )}
                  {op.due_date && (
                    <span className="text-xs text-gray-400">Due: {op.due_date}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
