import React from "react";
import { ListChecks } from "lucide-react";
import { QualityEmptyState, QualityRow, useRows } from "./QualityRowShell";
import type { QualityChecklistItem } from "../../types/quality.types";

interface QualityChecklistEditorProps {
  items: QualityChecklistItem[];
  onChange: (items: QualityChecklistItem[]) => void;
}

export const QualityChecklistEditor: React.FC<QualityChecklistEditorProps> = ({ items, onChange }) => {
  const { rows, toggle, drop } = useRows(items.length);

  const handleRemove = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    drop(index);
    onChange(newItems);
  };

  const updateItem = (index: number, field: keyof QualityChecklistItem, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    onChange(newItems);
  };

  if (items.length === 0) {
    return <QualityEmptyState icon={<ListChecks className="w-5 h-5" />} title="No checklist items added." text="Add inspection checkpoints to record verification results." />;
  }

  return (
    <div className="qci-list">
      {items.map((item, idx) => (
        <QualityRow
          key={rows[idx]?.key ?? idx}
          open={rows[idx]?.open ?? false}
          onToggle={() => toggle(idx)}
          onRemove={() => handleRemove(idx)}
          name={item.checklistItemName || `checklist item ${idx + 1}`}
          summaryClassName="qci-cols-check"
          summary={
            <>
              <div className="qci-cell-main">
                <strong>{item.checklistItemName || "Untitled checklist item"}</strong>
                <small>{item.requirement || item.notes || "No description yet"}</small>
              </div>
              <span className={`qci-badge ${item.passed ? "qci-badge--green" : "qci-badge--grey"}`}>{item.passed ? "Passed" : "Not passed"}</span>
            </>
          }
        >
              <div className="qci-fields">
                <div>
                  <label className="qci-label">Item Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Visual Check"
                    value={item.checklistItemName || ""}
                    onChange={(e) => updateItem(idx, "checklistItemName", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Type</label>
                  <select
                    value={item.checklistItemType || "Yes/No"}
                    onChange={(e) => updateItem(idx, "checklistItemType", e.target.value)}
                    className="qci-control"
                  >
                    <option value="Yes/No">Yes/No</option>
                    <option value="Measurement">Measurement</option>
                    <option value="Text">Text</option>
                    <option value="File">File</option>
                  </select>
                </div>

                <div>
                  <label className="qci-label">Passed</label>
                  <select
                    value={item.passed ? "true" : "false"}
                    onChange={(e) => updateItem(idx, "passed", e.target.value === "true")}
                    className="qci-control"
                  >
                    <option value="false">No</option>
                    <option value="true">Yes</option>
                  </select>
                </div>

                <div>
                  <label className="qci-label">Requirements</label>
                  <input
                    type="text"
                    placeholder="e.g. Clean"
                    value={item.requirement || ""}
                    onChange={(e) => updateItem(idx, "requirement", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Result</label>
                  <input
                    type="text"
                    placeholder="e.g. Pass"
                    value={item.result || ""}
                    onChange={(e) => updateItem(idx, "result", e.target.value)}
                    className="qci-control"
                  />
                </div>
              </div>

              <div className="mt-3">
                <label className="qci-label">Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Scratches"
                  value={item.notes || ""}
                  onChange={(e) => updateItem(idx, "notes", e.target.value)}
                  className="qci-control"
                />
              </div>
        </QualityRow>
      ))}
    </div>
  );
};
