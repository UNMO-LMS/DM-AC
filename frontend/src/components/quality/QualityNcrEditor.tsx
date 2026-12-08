import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { QualityNcr } from "../../types/quality.types";

interface QualityNcrEditorProps {
  ncrs: QualityNcr[];
  onChange: (ncrs: QualityNcr[]) => void;
}

export const QualityNcrEditor: React.FC<QualityNcrEditorProps> = ({ ncrs, onChange }) => {
  const handleAdd = () => {
    onChange([
      ...ncrs,
      {
        defectType: "",
        defectDescription: "",
        defectLocation: "",
        quantityAffected: 1,
        status: "Open",
      },
    ]);
  };

  const handleRemove = (index: number) => {
    const newNcrs = [...ncrs];
    newNcrs.splice(index, 1);
    onChange(newNcrs);
  };

  const updateNcr = (index: number, field: keyof QualityNcr, value: any) => {
    const newNcrs = [...ncrs];
    newNcrs[index] = { ...newNcrs[index], [field]: value };
    onChange(newNcrs);
  };

  return (
    <div className="w-full">
      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-50 text-[#A00000] text-sm font-semibold hover:bg-red-100 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Non-Conformance
        </button>
      </div>

      <div className="space-y-6">
        {ncrs.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6 border border-dashed rounded-xl">
            No Non-Conformances added.
          </p>
        )}

        {ncrs.map((ncr, idx) => (
          <div key={idx} className="border border-gray-200 rounded-xl p-6 bg-white relative">
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Remove NCR"
            >
              <Trash2 className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pr-10">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Defect Type</label>
                <input
                  type="text"
                  placeholder="e.g. Scratched, Bent"
                  value={ncr.defectType || ""}
                  onChange={(e) => updateNcr(idx, "defectType", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Defect Location</label>
                <input
                  type="text"
                  placeholder="e.g. Top left corner"
                  value={ncr.defectLocation || ""}
                  onChange={(e) => updateNcr(idx, "defectLocation", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Quantity Affected</label>
                <input
                  type="number"
                  min={1}
                  value={ncr.quantityAffected || ""}
                  onChange={(e) => updateNcr(idx, "quantityAffected", parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-500 mb-1">Defect Description</label>
                <textarea
                  rows={2}
                  placeholder="Describe the defect..."
                  value={ncr.defectDescription || ""}
                  onChange={(e) => updateNcr(idx, "defectDescription", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Status</label>
                <select
                  value={ncr.status || "Open"}
                  onChange={(e) => updateNcr(idx, "status", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent bg-white"
                >
                  <option value="Open">Open</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
