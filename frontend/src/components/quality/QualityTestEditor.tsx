import React from "react";
import { FlaskConical } from "lucide-react";
import { QualityEmptyState, QualityRow, useRows } from "./QualityRowShell";
import type { QualityTest } from "../../types/quality.types";

interface QualityTestEditorProps {
  tests: QualityTest[];
  onChange: (tests: QualityTest[]) => void;
}

export const QualityTestEditor: React.FC<QualityTestEditorProps> = ({ tests, onChange }) => {
  const { rows, toggle, drop } = useRows(tests.length);

  const handleRemove = (index: number) => {
    const newTests = [...tests];
    newTests.splice(index, 1);
    drop(index);
    onChange(newTests);
  };

  const updateTest = (index: number, field: keyof QualityTest, value: any) => {
    const newTests = [...tests];
    newTests[index] = { ...newTests[index], [field]: value };
    onChange(newTests);
  };

  if (tests.length === 0) {
    return <QualityEmptyState icon={<FlaskConical className="w-5 h-5" />} title="No tests added." text="Add test measurements and results to this inspection." />;
  }

  return (
    <div className="qci-list">
      <div className="qci-table-head" aria-hidden>
        <div className="qci-row-summary qci-cols-test">
          <span>Test name</span>
          <span>Expected</span>
          <span>Actual</span>
          <span>Unit</span>
          <span>Result</span>
        </div>
        <span className="qci-actions-label">Actions</span>
      </div>
      {tests.map((test, idx) => (
        <QualityRow
          key={rows[idx]?.key ?? idx}
          open={rows[idx]?.open ?? false}
          onToggle={() => toggle(idx)}
          onRemove={() => handleRemove(idx)}
          name={test.testName || `test ${idx + 1}`}
          summaryClassName="qci-cols-test"
          summary={
            <>
              <div className="qci-cell-main">
                <strong>{test.testName || "Untitled test"}</strong>
                {test.testType && <small>{test.testType}</small>}
              </div>
              <span data-label="Expected">{test.specification || "—"}</span>
              <span data-label="Actual">{test.measuredValue || "—"}</span>
              <span data-label="Unit">{test.unit || "—"}</span>
              <span data-label="Result">
                <span className={`qci-badge ${test.result === "Pass" || test.result === "Within Tolerance" ? "qci-badge--green" : test.result ? "qci-badge--red" : "qci-badge--grey"}`}>{test.result || "Pending"}</span>
              </span>
            </>
          }
        >
              <div className="qci-fields">
                <div>
                  <label className="qci-label">Test Name</label>
                  <input
                    type="text"
                    placeholder="e.g. po-456-juk"
                    value={test.testName || ""}
                    onChange={(e) => updateTest(idx, "testName", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Test Type</label>
                  <input
                    type="text"
                    placeholder="e.g. Standard"
                    value={test.testType || ""}
                    onChange={(e) => updateTest(idx, "testType", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Specification</label>
                  <input
                    type="text"
                    placeholder="**********"
                    value={test.specification || ""}
                    onChange={(e) => updateTest(idx, "specification", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Measured Value</label>
                  <input
                    type="text"
                    placeholder="**********"
                    value={test.measuredValue || ""}
                    onChange={(e) => updateTest(idx, "measuredValue", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Unit</label>
                  <input
                    type="text"
                    placeholder="e.g. mm, kg"
                    value={test.unit || ""}
                    onChange={(e) => updateTest(idx, "unit", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Tolerance</label>
                  <input
                    type="text"
                    placeholder="e.g. 0.5mm"
                    value={test.tolerance || ""}
                    onChange={(e) => updateTest(idx, "tolerance", e.target.value)}
                    className="qci-control"
                  />
                </div>

                <div>
                  <label className="qci-label">Result</label>
                  <select
                    value={test.result || ""}
                    onChange={(e) => updateTest(idx, "result", e.target.value)}
                    className="qci-control"
                  >
                    <option value="">Select</option>
                    <option value="Pass">Pass</option>
                    <option value="Fail">Fail</option>
                    <option value="Within Tolerance">Within Tolerance</option>
                    <option value="Out of Tolerance">Out of Tolerance</option>
                  </select>
                </div>
              </div>

              <div className="mt-3">
                <label className="qci-label">Notes</label>
                <textarea
                  rows={2}
                  placeholder="add note for team.........."
                  value={test.notes || ""}
                  onChange={(e) => updateTest(idx, "notes", e.target.value)}
                  className="qci-control"
                />
              </div>
        </QualityRow>
      ))}
    </div>
  );
};
