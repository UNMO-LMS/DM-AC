import React, { useState } from "react";
import { ArrowRight, Trash2 } from "lucide-react";
import drawerOpChevronIcon from "../../assets/BOM_ROUTING/chevron.svg";

type Props = {
  operations: Record<string, unknown>[];
  lineQty: number;
  readOnly?: boolean;
  selectedOpId?: number | string | null;
  routingNotes: string;
  onRoutingNotesChange: (value: string) => void;
  onRoutingNotesBlur?: () => void;
  onAddOperations: () => void;
  onSelectOp: (opId: number | string) => void;
  onDeleteOp: (opId: number | string) => void | Promise<void>;
  onOpenOpDetail: (opId: number | string) => void;
  onReorderOps: (fromIndex: number, toIndex: number) => void | Promise<void>;
};

function opName(op: Record<string, unknown>) {
  const raw = String(op.operationName || op.name || "Operation").trim();
  if (raw.includes("_")) {
    return raw
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return raw;
}

function setupMin(op: Record<string, unknown>) {
  return Number(op.setupTimeMinutes ?? op.setupTime ?? 0) || 0;
}

function runtimeMin(op: Record<string, unknown>) {
  return Number(op.runtimePerUnitMinutes ?? op.runTime ?? 0) || 0;
}

function opSequence(op: Record<string, unknown>, fallback: number) {
  const seq = Number(op.operationSequence ?? op.sequence ?? 0);
  return seq > 0 ? seq : fallback;
}

/** Format stored minutes as HH:MM:SS (minutes stay in the MM slot — do not multiply by line qty). */
function formatHmsFromMinutes(totalMinutes: number): string {
  const mTotal = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
}

export const QuotationRoutingSettingPanel: React.FC<Props> = ({
  operations,
  lineQty,
  readOnly = false,
  selectedOpId,
  routingNotes,
  onRoutingNotesChange,
  onRoutingNotesBlur,
  onAddOperations,
  onDeleteOp,
  onOpenOpDetail,
  onReorderOps,
}) => {
  void lineQty; // reserved for future qty-scaled totals in the ops list
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  return (
    <div className="q-bom-routing-overlay__routing-setting">
      <section className="q-bom-routing-overlay__routing-setting-ops-card" aria-labelledby="q-routing-setting-ops-title">
        <h3 id="q-routing-setting-ops-title" className="q-bom-routing-overlay__routing-setting-ops-title">
          Operations
        </h3>

        <div className="q-bom-routing-overlay__routing-setting-ops-scroll">
          <ul className="q-bom-routing-overlay__routing-setting-ops-list">
            {operations.length === 0 ? (
              <li className="q-bom-routing-overlay__routing-setting-ops-empty">No operations on this item yet.</li>
            ) : (
              operations.map((op, idx) => {
                const seq = opSequence(op, idx + 1);
                const active = selectedOpId != null && String(selectedOpId) === String(op.id);
                const setup = formatHmsFromMinutes(setupMin(op));
                // Show per-unit runtime (matches detail panel), not qty × runtime.
                const labor = formatHmsFromMinutes(runtimeMin(op));
                const isDragOver = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
                return (
                  <li
                    key={String(op.id)}
                    className={`q-bom-routing-overlay__routing-setting-op-item${
                      isDragOver ? " is-drag-over" : ""
                    }`}
                    onDragOver={(e) => {
                      if (readOnly || dragIndex === null) return;
                      e.preventDefault();
                      setDragOverIndex(idx);
                    }}
                    onDragLeave={() => setDragOverIndex((v) => (v === idx ? null : v))}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (readOnly || dragIndex === null || dragIndex === idx) {
                        setDragIndex(null);
                        setDragOverIndex(null);
                        return;
                      }
                      const from = dragIndex;
                      setDragIndex(null);
                      setDragOverIndex(null);
                      void onReorderOps(from, idx);
                    }}
                  >
                    <div
                      className={`q-bom-routing-overlay__routing-setting-op-row${
                        active ? " is-selected" : ""
                      }`}
                    >
                      <span
                        className="q-bom-routing-overlay__routing-setting-op-grip"
                        draggable={!readOnly}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          setDragIndex(idx);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        aria-hidden
                      >
                        <img
                          src={drawerOpChevronIcon}
                          alt=""
                          className="q-bom-routing-overlay__routing-setting-op-grip-icon"
                          width={14}
                          height={14}
                          draggable={false}
                        />
                      </span>
                      <span className="q-bom-routing-overlay__routing-setting-op-seq" aria-hidden>
                        {seq}
                      </span>
                      <button
                        type="button"
                        className="q-bom-routing-overlay__routing-setting-op-name-btn"
                        onClick={() => op.id != null && onOpenOpDetail(op.id as number | string)}
                      >
                        {opName(op)}
                      </button>
                      <span className="q-bom-routing-overlay__routing-setting-op-times">
                        <span>Setup {setup} Fixed</span>
                        <span>Runtime {labor}</span>
                      </span>
                      {!readOnly ? (
                        <span className="q-bom-routing-overlay__routing-setting-op-actions">
                          <button
                            type="button"
                            className="q-bom-routing-overlay__routing-setting-op-delete"
                            aria-label={`Delete ${opName(op)}`}
                            onMouseDown={(e) => {
                              // Fire on mousedown so hover-only action chrome cannot unmount
                              // the button before click completes.
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const id = op.id ?? (op as { routingId?: number | string }).routingId;
                              if (id == null || id === "") {
                                console.warn("[RoutingSetting] Delete ignored — operation has no id", op);
                                return;
                              }
                              void onDeleteOp(id as number | string);
                            }}
                          >
                            <Trash2 strokeWidth={2.25} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="q-bom-routing-overlay__routing-setting-op-open"
                            aria-label={`Open ${opName(op)} settings`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (op.id != null) onOpenOpDetail(op.id as number | string);
                            }}
                          >
                            <ArrowRight strokeWidth={2.25} aria-hidden />
                          </button>
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>

        {!readOnly ? (
          <button
            type="button"
            className="q-bom-routing-overlay__routing-setting-add-ops"
            onClick={onAddOperations}
          >
            + Add Operations
          </button>
        ) : null}
      </section>

      <div className="q-bom-routing-overlay__routing-setting-notes-block">
        <label className="q-bom-routing-overlay__routing-setting-notes-label" htmlFor="q-routing-setting-notes">
          Routing Notes
        </label>
        <textarea
          id="q-routing-setting-notes"
          className="q-bom-routing-overlay__routing-setting-notes-field"
          value={routingNotes}
          onChange={(e) => onRoutingNotesChange(e.target.value)}
          onBlur={() => onRoutingNotesBlur?.()}
          readOnly={readOnly}
          placeholder=""
          rows={4}
        />
      </div>
    </div>
  );
};