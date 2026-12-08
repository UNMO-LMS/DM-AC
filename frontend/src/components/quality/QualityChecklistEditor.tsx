import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { QualityChecklistItem } from "../../types/quality.types";

interface QualityChecklistEditorProps {
  items: QualityChecklistItem[];
  onChange: (items: QualityChecklistItem[]) => void;
}

export const QualityChecklistEditor: React.FC<QualityChecklistEditorProps> = ({ items, onChange }) => {
  const handleAdd = () => {
    onChange([
      ...items,
      {
        checklistItemName: "",
        notes: "",
        checklistItemType: "Yes/No",
        passed: false,
        requirement: "",
        result: "",
      },
    ]);
  };

  const handleRemove = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    onChange(newItems);
  };

  const updateItem = (index: number, field: keyof QualityChecklistItem, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    onChange(newItems);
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
          Add Additional Item
        </button>
      </div>

      <div className="space-y-4">
        {items.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6 border border-dashed rounded-xl">
            No checklist items added.
          </p>
        )}

        {items.map((item, idx) => (
          <div key={idx} className="border border-gray-200 rounded-xl p-6 bg-white relative">
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Remove Item"
            >
              <Trash2 className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pr-10">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Item Name</label>
                <input
                  type="text"
                  placeholder="e.g. Visual Check"
                  value={item.checklistItemName || ""}
                  onChange={(e) => updateItem(idx, "checklistItemName", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Type</label>
                <select
                  value={item.checklistItemType || "Yes/No"}
                  onChange={(e) => updateItem(idx, "checklistItemType", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent bg-white"
                >
                  <option value="Yes/No">Yes/No</option>
                  <option value="Measurement">Measurement</option>
                  <option value="Text">Text</option>
                  <option value="File">File</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Passed</label>
                <select
                  value={item.passed ? "true" : "false"}
                  onChange={(e) => updateItem(idx, "passed", e.target.value === "true")}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent bg-white"
                >
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Requirements</label>
                <input
                  type="text"
                  placeholder="e.g. Clean"
                  value={item.requirement || ""}
                  onChange={(e) => updateItem(idx, "requirement", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Result</label>
                <input
                  type="text"
                  placeholder="e.g. Pass"
                  value={item.result || ""}
                  onChange={(e) => updateItem(idx, "result", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-gray-500 mb-1">Notes</label>
              <textarea
                rows={2}
                placeholder="e.g. Scratches"
                value={item.notes || ""}
                onChange={(e) => updateItem(idx, "notes", e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent resize-none"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
