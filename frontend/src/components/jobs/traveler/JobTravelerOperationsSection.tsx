import React from "react";
import type { JobTravelerOperation } from "../../../types/jobTraveler.types";
import { formatOpTimeHms } from "../../../lib/jobTravelerFormat";

interface Props {
  operations: JobTravelerOperation[];
}

export const JobTravelerOperationsSection: React.FC<Props> = ({ operations }) => {
  if (!operations.length) {
    return (
      <div className="jt-ops-wrap">
        <table className="jt-ops-table">
          <tbody>
            <tr>
              <td colSpan={5} style={{ padding: "10px 6px", color: "#6b7280" }}>
                No operations defined.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="jt-ops-wrap">
      <table className="jt-ops-table">
        <colgroup>
          <col style={{ width: 30 }} />
          <col />
          <col style={{ width: 86 }} />
          <col style={{ width: 86 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="jt-ops-cell-op" scope="col">
              #
            </th>
            <th className="jt-ops-cell-name" scope="col">
              Operation
            </th>
            <th className="jt-ops-cell-setup" scope="col">
              Setup
            </th>
            <th className="jt-ops-cell-labor" scope="col">
              Labor
            </th>
            <th className="jt-ops-cell-first-off" scope="col">
              First Off
            </th>
          </tr>
        </thead>
        <tbody>
          {operations.map((op, idx) => (
            <tr key={`${op.sequence}-${idx}`}>
              <td className="jt-ops-cell-op">
                <span className="jt-op-num">#{idx + 1}</span>
              </td>
              <td className="jt-ops-cell-name">
                <div className="jt-op-name">{op.name}</div>
                <div className="jt-op-sub">{op.detail}</div>
                {op.notes ? <div className="jt-op-note-italic">{op.notes}</div> : null}
              </td>
              <td className="jt-ops-cell-setup">
                <span className="jt-op-time-val">{formatOpTimeHms(op.setupTimeHms)}</span>
              </td>
              <td className="jt-ops-cell-labor">
                <span className="jt-op-time-val">{formatOpTimeHms(op.laborTimeHms)}</span>
              </td>
              <td className="jt-ops-cell-first-off">
                {op.firstOffRequired ? (
                  <span className="jt-first-off-pill">First Off</span>
                ) : (
                  <span className="jt-first-off-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
