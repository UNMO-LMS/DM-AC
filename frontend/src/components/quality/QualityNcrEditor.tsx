import React from "react";
import { TriangleAlert } from "lucide-react";
import { QualityEmptyState, QualityRow, useRows } from "./QualityRowShell";
import type { QualityNcr } from "../../types/quality.types";

interface QualityNcrEditorProps {
  ncrs: QualityNcr[];
  onChange: (ncrs: QualityNcr[]) => void;
}

export const QualityNcrEditor: React.FC<QualityNcrEditorProps> = ({ ncrs, onChange }) => {
  const { rows, toggle, drop } = useRows(ncrs.length);

  const handleRemove = (index: number) => {
    const newNcrs = [...ncrs];
    newNcrs.splice(index, 1);
    drop(index);
    onChange(newNcrs);
  };

  const updateNcr = (index: number, field: keyof QualityNcr, value: any) => {
    const newNcrs = [...ncrs];
    newNcrs[index] = { ...newNcrs[index], [field]: value };
    onChange(newNcrs);
  };

  if (ncrs.length === 0) {
    return <QualityEmptyState icon={<TriangleAlert className="w-5 h-5" />} title="No Non-Conformances added." text="All identified defects and failed requirements will appear here." />;
  }

  return (
    <div className="qci-list">
      {ncrs.map((ncr, idx) => (
        <QualityRow
          key={rows[idx]?.key ?? idx}
          open={rows[idx]?.open ?? false}
          onToggle={() => toggle(idx)}
          onRemove={() => handleRemove(idx)}
          name={`NCR-${String(idx + 1).padStart(2, "0")}`}
          summaryClassName="qci-cols-ncr"
          summary={
            <>
              <span className="qci-ncr-no">NCR-{String(idx + 1).padStart(2, "0")}</span>
              <div className="qci-cell-main">
                <strong>{ncr.defectDescription || "No description yet"}</strong>
                <small>{[ncr.defectType, ncr.defectLocation, `Qty ${ncr.quantityAffected ?? 0}`].filter(Boolean).join(" · ")}</small>
              </div>
              <span className={`qci-badge ${ncr.status === "Resolved" ? "qci-badge--green" : ncr.status === "Investigating" || ncr.status === "In Progress" ? "qci-badge--blue" : ncr.status === "Closed" ? "qci-badge--grey" : "qci-badge--red"}`}>{ncr.status || "Open"}</span>
            </>
          }
        >
              <div className="qci-fields">
                <div>
                  <label className="qci-label">Defect Type</label>
                  <input
                    type="text"
                    placeholder="e.g. Scratched, Bent"
                    value={ncr.defectType || ""}
                    onChange={(e) => updateNcr(idx, "defectType", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Defect Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Top left corner"
                    value={ncr.defectLocation || ""}
                    onChange={(e) => updateNcr(idx, "defectLocation", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Quantity Affected</label>
                  <input
                    type="number"
                    min={1}
                    value={ncr.quantityAffected || ""}
                    onChange={(e) => updateNcr(idx, "quantityAffected", parseInt(e.target.value) || 1)}
                    className="qci-control"
                  />
                </div>

                <div className="qci-span-2">
                  <label className="qci-label">Defect Description</label>
                  <textarea
                    rows={2}
                    placeholder="Describe the defect..."
                    value={ncr.defectDescription || ""}
                    onChange={(e) => updateNcr(idx, "defectDescription", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Status</label>
                  <select
                    value={ncr.status || "Open"}
                    onChange={(e) => updateNcr(idx, "status", e.target.value)}
                    className="qci-control"
                  >
                    <option value="Open">Open</option>
                    <option value="Investigating">Investigating</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>
        </QualityRow>
      ))}
    </div>
  );
};
