import { AppSelect } from "../ui/app-combobox";
import React, { useMemo } from "react";
import { formatMoney } from "../../lib/quotationMath";

type MachineRow = { id: number; name?: string; hourlyCost?: number | null };
type CategoryRow = { id: number; name: string; displayName?: string };

type Props = {
  op: Record<string, unknown> | null;
  currencyCode?: string;
  machines: MachineRow[];
  workCategories: CategoryRow[];
  readOnly?: boolean;
  onPatch: (patch: Record<string, unknown>) => void | Promise<void>;
};

function opTitle(op: Record<string, unknown>) {
  const raw = String(op.operationName || op.name || "Operation").trim();
  if (raw.includes("_")) {
    return raw
      .split("_")
      .filter(Boolean)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join(" ");
  }
  return raw;
}

function hourlyFromOp(op: Record<string, unknown>, machines: MachineRow[]) {
  const direct = op.hourlyCostPerHour ?? op.hourly_cost_per_hour;
  if (direct != null && Number(direct) > 0) return Number(direct);
  const mt = String(op.machineType || "");
  const m = machines.find((x) => x.name === mt);
  if (m?.hourlyCost != null && Number(m.hourlyCost) > 0) return Number(m.hourlyCost);
  return 0;
}

function resourceValue(op: Record<string, unknown>): string {
  const catId = op.machineWorkCategoryId ?? op.machine_work_category_id;
  if (catId != null && Number(catId) > 0) return `c:${catId}`;
  const mt = String(op.machineType || "").trim();
  if (mt) return `m:${mt}`;
  if (op.isSubcontracted) return "sub";
  return "";
}

export const QuotationRoutingOperationDetailPanel: React.FC<Props> = ({
  op,
  currencyCode = "GBP",
  machines,
  workCategories,
  readOnly,
  onPatch,
}) => {
  const options = useMemo(() => {
    const out: { value: string; label: string }[] = [];
    for (const c of workCategories) {
      out.push({ value: `c:${c.id}`, label: c.displayName || c.name });
    }
    for (const m of machines) {
      if ((m as { category?: string }).category === "subcontractor") continue;
      const name = m.name || `Machine ${m.id}`;
      out.push({ value: `m:${name}`, label: name });
    }
    if (op?.isSubcontracted) {
      out.unshift({ value: "sub", label: "Sub Contractor" });
    }
    return out;
  }, [machines, workCategories, op?.isSubcontracted]);

  if (!op) {
    return <p className="q-bom-routing-overlay__operation-detail-empty">Select an operation.</p>;
  }

  const title = opTitle(op);
  const hourly = hourlyFromOp(op, machines);
  const order = Number(op.operationSequence ?? op.sequence ?? 1) || 1;
  const setup = Number(op.setupTimeMinutes ?? op.setupTime ?? 0) || 0;
  const runtime = Number(op.runtimePerUnitMinutes ?? op.runTime ?? 0) || 0;
  const firstOff = Boolean(op.firstOffRequired);
  const notes = String(op.notes ?? "");

  const onResource = (value: string) => {
    if (!value) return;
    if (value === "sub") return;
    if (value.startsWith("c:")) {
      const id = Number(value.slice(2));
      const cat = workCategories.find((c) => c.id === id);
      void onPatch({
        machineWorkCategoryId: id,
        machineType: null,
        operationName: cat?.name || title,
      });
      return;
    }
    if (value.startsWith("m:")) {
      const name = value.slice(2);
      void onPatch({ machineType: name, machineWorkCategoryId: null, operationName: name });
    }
  };

  return (
    <div className="q-bom-routing-overlay__operation-detail">
      <header className="q-bom-routing-overlay__operation-detail-head">
        <h3 className="q-bom-routing-overlay__operation-detail-title">{title}</h3>
        <span className="q-bom-routing-overlay__operation-detail-rate">
          {formatMoney(hourly, currencyCode)}/hr
        </span>
      </header>

      <div className="q-bom-routing-overlay__operation-detail-grid">
        <label className="q-bom-routing-overlay__operation-detail-field">
          <span className="q-bom-routing-overlay__operation-detail-label">Order</span>
          <input
            type="number"
            min={1}
            className="q-bom-routing-overlay__operation-detail-input"
            value={order}
            disabled={readOnly}
            onChange={(e) => void onPatch({ operationSequence: Math.max(1, Number(e.target.value) || 1) })}
          />
        </label>
        <label className="q-bom-routing-overlay__operation-detail-field">
          <span className="q-bom-routing-overlay__operation-detail-label">Operation Sequence</span>
          <AppSelect
            className="q-bom-routing-overlay__operation-detail-select"
            value={resourceValue(op) || options[0]?.value || ""}
            disabled={readOnly || Boolean(op.isSubcontracted)}
            onChange={(e) => onResource(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </AppSelect>
        </label>
      </div>

      <section className="q-bom-routing-overlay__operation-detail-time-card">
        <div className="q-bom-routing-overlay__operation-detail-time-row">
          <label className="q-bom-routing-overlay__operation-detail-field">
            <span className="q-bom-routing-overlay__operation-detail-label">Setup Time</span>
            <div className="q-bom-routing-overlay__operation-detail-input-with-unit">
              <input
                type="number"
                min={1}
                className="q-bom-routing-overlay__operation-detail-input"
                value={setup}
                disabled={readOnly}
                onChange={(e) =>
                  void onPatch({ setupTimeMinutes: Math.max(1, Number(e.target.value) || 1) })
                }
              />
              <span className="q-bom-routing-overlay__operation-detail-unit">min</span>
            </div>
          </label>
          <label className="q-bom-routing-overlay__operation-detail-field">
            <span className="q-bom-routing-overlay__operation-detail-label">Runtime</span>
            <div className="q-bom-routing-overlay__operation-detail-input-with-unit">
              <input
                type="number"
                min={1}
                className="q-bom-routing-overlay__operation-detail-input"
                value={runtime}
                disabled={readOnly}
                onChange={(e) =>
                  void onPatch({ runtimePerUnitMinutes: Math.max(1, Number(e.target.value) || 1) })
                }
              />
              <span className="q-bom-routing-overlay__operation-detail-unit">min</span>
            </div>
          </label>
        </div>
        <label className="q-bom-routing-overlay__operation-detail-first-off">
          <input
            type="checkbox"
            checked={firstOff}
            disabled={readOnly}
            onChange={(e) => void onPatch({ firstOffRequired: e.target.checked })}
          />
          <span>{firstOff ? "First off required" : "Not Required"}</span>
        </label>
      </section>

      <label className="q-bom-routing-overlay__operation-detail-field q-bom-routing-overlay__operation-detail-field--full">
        <span className="q-bom-routing-overlay__operation-detail-label">Instructions</span>
        <textarea
          className="q-bom-routing-overlay__operation-detail-textarea"
          value={notes}
          readOnly={readOnly}
          rows={5}
          onChange={(e) => onPatch({ notes: e.target.value })}
          onBlur={(e) => void onPatch({ notes: e.target.value })}
        />
      </label>
    </div>
  );
};