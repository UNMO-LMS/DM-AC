import React, { useState } from "react";
import { X, Wrench, Loader2, Save } from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";

interface Props {
  jobId: number | string;
  onClose: () => void;
  onSuccess: () => void;
}

export const ToolConditionModal: React.FC<Props> = ({ jobId, onClose, onSuccess }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    toolId: "",
    condition: "Good",
    notes: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.toolId.trim()) {
      toast.error("Tool ID is required");
      return;
    }

    setSaving(true);
    try {
      await jobService.submitToolCondition(jobId, form);
      toast.success("Tool condition logged successfully");
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to log tool condition");
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]";

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-gray-100 rounded-lg">
            <Wrench className="w-5 h-5 text-gray-700" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Log Tool Condition</h2>
        </div>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="w-6 h-6" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Tool ID / Serial</label>
          <input
            type="text"
            value={form.toolId}
            onChange={(e) => setForm({ ...form, toolId: e.target.value })}
            className={inputClass}
            placeholder="e.g., T-1045"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Condition</label>
          <select
            value={form.condition}
            onChange={(e) => setForm({ ...form, condition: e.target.value })}
            className={inputClass}
          >
            <option value="Good">Good (Ready for next job)</option>
            <option value="Fair">Fair (Needs inspection soon)</option>
            <option value="Poor">Poor (Needs immediate maintenance)</option>
            <option value="Broken">Broken (Do not use)</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Notes (Optional)</label>
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className={inputClass}
            placeholder="Any specific issues or observations..."
            rows={3}
          />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-6">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !form.toolId.trim()}
            className="flex items-center gap-2 px-5 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-xl hover:bg-[#8A0E1A] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Condition
          </button>
        </div>
      </form>
    </div>
  );
};
