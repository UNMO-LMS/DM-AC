import React from "react";
import type { JobTravelerMaterial } from "../../../types/jobTraveler.types";
import { materialBadgeClass } from "../../../lib/jobTravelerFormat";

interface Props {
  materials: JobTravelerMaterial[];
}

export const JobTravelerMaterialsSection: React.FC<Props> = ({ materials }) => {
  if (!materials.length) {
    return (
      <div className="jt-panel">
        <div className="jt-panel-body" style={{ fontSize: 11, color: "#6b7280" }}>
          No material for this job.
        </div>
      </div>
    );
  }

  return (
    <>
      {materials.map((m, idx) => {
        const title = m.title || m.description || "—";
        const desc = (m.description || "").trim();
        const showDesc = desc && desc.toLowerCase() !== String(title).toLowerCase();

        return (
          <div key={`${m.itemCode}-${idx}`} className="jt-material-entry">
            <div className="jt-mat-badge-cell">
              <span className={materialBadgeClass(m.tag)}>{m.tag || "—"}</span>
            </div>
            <div className="jt-mat-body">
              <div className="jt-line-title">{title}</div>
              {showDesc ? <div className="jt-line-desc">{desc}</div> : null}
              <div className="jt-mat-inv">
                <span className="jt-inv-lbl">INVENTORY:</span> {m.inventoryStatus || "—"}
              </div>
            </div>
            <div className="jt-qty-col">
              <div className="jt-qty-inline">
                {m.totalQty}
                <span>{m.perUnitQty}</span>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};
