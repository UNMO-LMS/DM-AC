import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { QualityTest } from "../../types/quality.types";

interface QualityTestEditorProps {
  tests: QualityTest[];
  onChange: (tests: QualityTest[]) => void;
}

export const QualityTestEditor: React.FC<QualityTestEditorProps> = ({ tests, onChange }) => {
  const handleAdd = () => {
    onChange([
      ...tests,
      {
        testName: "",
        testType: "",
        specification: "",
        measuredValue: "",
        unit: "",
        tolerance: "",
        result: "",
        notes: "",
      },
    ]);
  };

  const handleRemove = (index: number) => {
    const newTests = [...tests];
    newTests.splice(index, 1);
    onChange(newTests);
  };

  const updateTest = (index: number, field: keyof QualityTest, value: any) => {
    const newTests = [...tests];
    newTests[index] = { ...newTests[index], [field]: value };
    onChange(newTests);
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

      <div className="space-y-6">
        {tests.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6 border border-dashed rounded-xl">
            No tests added.
          </p>
        )}

        {tests.map((test, idx) => (
          <div key={idx} className="border border-gray-200 rounded-xl p-6 bg-white relative">
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Remove Test"
            >
              <Trash2 className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pr-10">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Test Name</label>
                <input
                  type="text"
                  placeholder="e.g. po-456-juk"
                  value={test.testName || ""}
                  onChange={(e) => updateTest(idx, "testName", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Test Type</label>
                <input
                  type="text"
                  placeholder="e.g. Standard"
                  value={test.testType || ""}
                  onChange={(e) => updateTest(idx, "testType", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Specification</label>
                <input
                  type="text"
                  placeholder="**********"
                  value={test.specification || ""}
                  onChange={(e) => updateTest(idx, "specification", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Measured Value</label>
                <input
                  type="text"
                  placeholder="**********"
                  value={test.measuredValue || ""}
                  onChange={(e) => updateTest(idx, "measuredValue", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Unit</label>
                <input
                  type="text"
                  placeholder="e.g. mm, kg"
                  value={test.unit || ""}
                  onChange={(e) => updateTest(idx, "unit", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Tolerance</label>
                <input
                  type="text"
                  placeholder="e.g. 0.5mm"
                  value={test.tolerance || ""}
                  onChange={(e) => updateTest(idx, "tolerance", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">Result</label>
                <select
                  value={test.result || ""}
                  onChange={(e) => updateTest(idx, "result", e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent bg-white"
                >
                  <option value="">Select</option>
                  <option value="Pass">Pass</option>
                  <option value="Fail">Fail</option>
                  <option value="Within Tolerance">Within Tolerance</option>
                  <option value="Out of Tolerance">Out of Tolerance</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-gray-500 mb-1">Notes</label>
              <textarea
                rows={2}
                placeholder="add note for team.........."
                value={test.notes || ""}
                onChange={(e) => updateTest(idx, "notes", e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-[#A00000] focus:border-transparent resize-none"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
