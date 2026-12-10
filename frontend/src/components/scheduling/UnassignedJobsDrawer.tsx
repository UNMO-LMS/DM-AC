import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import type { ScheduleMachine, UnassignedJob } from "../../types/scheduling.types";
import { schedulingService } from "../../api/schedulingService";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";

interface Props {
  open: boolean;
  jobs: UnassignedJob[];
  machines: ScheduleMachine[];
  onClose: () => void;
  onAssigned: () => void;
}

export const UnassignedJobsDrawer: React.FC<Props> = ({ open, jobs, machines, onClose, onAssigned }) => {
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [selectedMachine, setSelectedMachine] = useState<Record<number, number>>({});

  if (!open) return null;

  const handleAssign = async (job: UnassignedJob) => {
    const machineId = selectedMachine[job.id];
    if (!machineId) {
      toast.error("Select a machine first");
      return;
    }
    setAssigningId(job.id);
    try {
      await schedulingService.assignJob({
        job_id: job.id,
        machine_id: machineId,
        setup_time_minutes: job.estimated_setup_time_minutes ?? undefined,
        estimated_runtime_minutes: job.estimated_runtime_minutes ?? undefined,
        assigned_quantity: job.ordered_qty,
      });
      toast.success("Job assigned");
      onAssigned();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to assign job");
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex justify-end" role="presentation" onClick={onClose}>
      <div
        className="w-full max-w-md h-full bg-white shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="font-semibold text-gray-900">Unassigned Jobs</h3>
            <p className="text-xs text-gray-500">{jobs.length} operations waiting</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {jobs.length === 0 ? (
            <p className="text-center text-gray-500 py-12 text-sm">All operations are assigned.</p>
          ) : (
            jobs.map((job) => (
              <div key={job.id} className="border border-gray-100 rounded-xl p-4 bg-gray-50/50">
                <p className="text-xs font-bold text-[#A00000] inline-flex items-center gap-1.5">
                  {formatProductionJobId({
                    id: job.id,
                    jobNumber: job.job_number,
                    parentJobId: job.parent_job_id,
                  })}
                  {formatOperationCode(job.operation_sequence, job.job_number) ? (
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                      {formatOperationCode(job.operation_sequence, job.job_number)}
                    </span>
                  ) : null}
                </p>
                <p className="font-semibold text-sm text-gray-900 mt-0.5">{job.item_title || "—"}</p>
                <p className="text-xs text-gray-500">{job.operation_name || "Operation"}</p>
                {job.required_machine_type && (
                  <p className="text-[11px] text-gray-400 mt-1">Needs: {job.required_machine_type}</p>
                )}
                {!job.required_machine_type && job.machine_work_category_name && (
                  <p className="text-[11px] text-violet-700 mt-1 font-medium">
                    Category: {job.machine_work_category_name}
                    {job.unassigned_reason ? ` — ${job.unassigned_reason}` : " (auto-assign)"}
                  </p>
                )}
                <select
                  value={selectedMachine[job.id] || ""}
                  onChange={(e) =>
                    setSelectedMachine((s) => ({ ...s, [job.id]: Number(e.target.value) }))
                  }
                  className="mt-3 w-full text-sm border border-gray-200 rounded-lg px-3 py-2"
                >
                  <option value="">Select machine…</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assigningId === job.id}
                  onClick={() => handleAssign(job)}
                  className="mt-2 w-full py-2 bg-[#A00000] text-white text-sm font-semibold rounded-lg hover:bg-[#8A0E1A] disabled:opacity-50"
                >
                  {assigningId === job.id ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    "Assign to Machine"
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
