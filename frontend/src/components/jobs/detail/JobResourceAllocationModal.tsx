import React, { useEffect, useState } from "react";
import { X, Calendar, Save, Loader2, Factory } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { machineService } from "../../../api/machineService";
import { schedulingService } from "../../../api/schedulingService";
import type { ScheduleMachine } from "../../../types/scheduling.types";

interface Props {
  jobId?: number | string;
  operationJobId: number;
  operationName: string;
  machineType?: string | null;
  setupMinutes?: number;
  runtimeMinutes?: number;
  orderedQty?: number;
  onClose: () => void;
  onSuccess: () => void;
}

export const JobResourceAllocationModal: React.FC<Props> = ({
  operationJobId,
  operationName,
  machineType,
  setupMinutes = 0,
  runtimeMinutes = 0,
  orderedQty = 1,
  onClose,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [machines, setMachines] = useState<ScheduleMachine[]>([]);
  const [machineId, setMachineId] = useState<string>("");
  const [scheduledDate, setScheduledDate] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await machineService.getAll();
        if (cancelled) return;
        const filtered = (list || []).filter((m) => {
          if (!machineType) return m.category === "machine" || m.category === "process";
          return m.name === machineType || m.code === machineType;
        });
        setMachines(filtered.length > 0 ? filtered : list || []);
        const match = filtered.find((m) => m.name === machineType || m.code === machineType);
        if (match) setMachineId(String(match.id));
      } catch {
        if (!cancelled) toast.error("Failed to load machines.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [machineType, operationJobId]);

  const handleSave = async () => {
    if (!machineId) {
      toast.error("Select a machine to assign this operation.");
      return;
    }
    setSaving(true);
    try {
      await schedulingService.assignJob({
        job_id: operationJobId,
        machine_id: Number(machineId),
        setup_time_minutes: setupMinutes,
        estimated_runtime_minutes: runtimeMinutes || setupMinutes,
        assigned_quantity: orderedQty,
      });
      toast.success("Operation assigned to machine. Open Scheduling to start work.");
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to assign operation.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Assign to Machine</h2>
          <p className="text-sm text-gray-500 mt-1">{operationName}</p>
          {machineType && (
            <p className="text-xs text-gray-400 mt-0.5">Required machine type: {machineType}</p>
          )}
        </div>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="space-y-5 mb-6">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
            <Factory className="w-4 h-4 text-gray-400" />
            Machine
          </label>
          <select
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] text-sm bg-white"
          >
            <option value="">-- Select machine --</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.hourlyCost != null && m.hourlyCost > 0 ? ` · £${m.hourlyCost}/hr` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-400" />
            Scheduled start (optional)
          </label>
          <input
            type="datetime-local"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] text-sm"
          />
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Assigning creates a scheduling task on the selected machine. Use the Scheduling board to start setup and
          runtime once materials are allocated.
        </p>
      </div>

      <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={() => navigate("/scheduling")}
          className="px-4 py-2 text-sm font-semibold text-[#A00000] hover:bg-[#A00000]/5 rounded-xl"
        >
          Open Scheduling
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-xl hover:bg-[#8A0E1A] disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Assign Machine
        </button>
      </div>
    </div>
  );
};
