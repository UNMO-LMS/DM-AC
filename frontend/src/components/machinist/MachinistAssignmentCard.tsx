import React from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Play } from "lucide-react";
import type { MachinistAssignment } from "../../types/machinist.types";
import { SchedulingStatusPill } from "../scheduling/SchedulingStatusPill";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";

interface Props {
  assignment: MachinistAssignment;
}

export const MachinistAssignmentCard: React.FC<Props> = ({ assignment }) => {
  const navigate = useNavigate();
  const title = assignment.item?.item_title || assignment.operation_name || `Job #${assignment.job_id}`;
  const jobLabel = formatProductionJobId({
    id: assignment.job?.id ?? assignment.job_id,
    jobNumber: assignment.job?.job_number,
    parentJobId: assignment.parent_job_id,
  });
  const opCode = formatOperationCode(assignment.operation_sequence, assignment.job?.job_number);

  return (
    <div
      className={`bg-white rounded-2xl border-l-4 p-5 shadow-sm hover:shadow-md transition-all ${
        assignment.is_locked ? "border-l-slate-400 opacity-80" : "border-l-[#3b82f6] hover:border-l-[#A00000]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-[#A00000]">{jobLabel}</span>
            {opCode && (
              <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded font-bold">
                {opCode}
              </span>
            )}
            {assignment.operation_name && (
              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                {assignment.operation_name}
              </span>
            )}
          </div>
          <h3 className="font-bold text-gray-900 mt-1">{title}</h3>
          <p className="text-sm text-gray-500">{assignment.sales_order?.customer_name || "—"}</p>
        </div>
        <SchedulingStatusPill status={assignment.scheduling_status} />
      </div>

      {assignment.is_locked && assignment.locked_reason && (
        <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-3">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {assignment.locked_reason}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4">
        <div>
          <p className="text-gray-400">Machine</p>
          <p className="font-semibold text-gray-800">{assignment.machine_name || "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Qty</p>
          <p className="font-semibold text-gray-800">{assignment.assigned_quantity ?? assignment.job?.ordered_qty ?? 0}</p>
        </div>
        <div>
          <p className="text-gray-400">Queue</p>
          <p className="font-semibold text-gray-800">{assignment.queue_position ?? "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Due</p>
          <p className="font-semibold text-gray-800">
            {assignment.production_due_date
              ? new Date(assignment.production_due_date).toLocaleDateString("en-GB")
              : "—"}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={!!assignment.is_locked || assignment.can_start === false}
        onClick={() => navigate(`/machinist-portal/operations/${assignment.job_number || assignment.id}`)}
        className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#A00000] hover:bg-[#8A0E1A] text-white rounded-xl text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {assignment.is_locked ? <Lock className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        {assignment.is_locked ? "Queued / Locked" : "Manage Operation"}
      </button>
    </div>
  );
};
