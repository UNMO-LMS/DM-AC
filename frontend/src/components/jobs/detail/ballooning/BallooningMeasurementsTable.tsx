import React, { useEffect, useRef } from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import {
  DIMENSIONAL_SOURCE_LABELS,
  displayRowSource,
  formatDimensionDisplayText,
  formatDimensionalNumber,
} from "../../../../lib/dimensionalDisplay";
import { rowHasBalloonMeta } from "../../../../lib/dimensionalBalloonDetect";
import { rowNeedsMeasurementRerun } from "../../../../lib/balloonPlacement";

function formatMinMaxInput(value: string | null, readOnly: boolean, draftTrim: boolean): string {
  if (readOnly || draftTrim) return formatDimensionalNumber(value);
  return value ?? "";
}

type Props = {
  rows: DimensionalPlanRow[];
  readOnly: boolean;
  busy?: boolean;
  extractionInProgress?: boolean;
  onAddRow: () => void;
  onDeleteRow: (id: number) => void;
  onMoveRow: (idx: number, delta: -1 | 1) => void;
  onRenumberRef?: (rowId: number, newRef: number) => void;
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  showNoBalloonMarkers?: boolean;
  selectedBalloonRef?: number | null;
  onSelectBalloonRef?: (ref: number) => void;
  changeHistoryByRowId?: Record<number, Array<{ id: number; summary: string; at: string }>>;
};

export const BallooningMeasurementsTable: React.FC<Props> = ({
  rows,
  readOnly,
  busy,
  extractionInProgress,
  onAddRow,
  onDeleteRow,
  onMoveRow,
  onRenumberRef,
  updateLocalRow,
  showNoBalloonMarkers = false,
  selectedBalloonRef = null,
  onSelectBalloonRef,
  changeHistoryByRowId,
}) => {
  const disabled = readOnly || busy || extractionInProgress;
  const selectedRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (selectedBalloonRef != null && selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedBalloonRef]);

  return (
    <div className="flex flex-col gap-3" data-testid="ballooning-measurements">
      <div className="w-full overflow-x-hidden">
        <table className="hidden w-full border-collapse text-sm md:table">
          <thead>
            <tr className="border-b border-[#e6e1dd] dark:border-[#332e2c]">
              {["#", "Dimension", "Min", "Max", "Source", "History", ""].map((h, i) => (
                <th
                  key={h || i}
                  className="px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-[#756f6b] dark:text-[#a39a95]"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const src = displayRowSource(row);
              const locked = row.locked;
              const cellDisabled = disabled || locked;
              const balloonRef = row.ref;
              const selected = selectedBalloonRef === balloonRef;
              const needsRerun = rowNeedsMeasurementRerun(
                (row.extractionMetaJson ?? {}) as Record<string, unknown>
              );
              const hist = changeHistoryByRowId?.[row.id] ?? [];
              return (
                <tr
                  key={row.id}
                  ref={selected ? selectedRowRef : undefined}
                  data-row-ref={balloonRef}
                  className={[
                    "border-b border-[#e6e1dd] dark:border-[#332e2c] cursor-pointer",
                    selected ? "bg-[#fff5f5] ring-1 ring-inset ring-[#A00000]/40 dark:bg-[#2a1f1f]" : "",
                    needsRerun ? "bg-amber-50/80 dark:bg-amber-950/20" : "",
                  ].join(" ")}
                  onClick={() => onSelectBalloonRef?.(balloonRef)}
                >
                  <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                    {readOnly || !onRenumberRef ? (
                      <span className="inline-grid h-6 w-6 place-items-center rounded-full border-[1.6px] border-[#A00000] text-xs font-bold text-[#A00000] dark:border-[#e08080] dark:text-[#e08080]">
                        {balloonRef}
                      </span>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={rows.length}
                        disabled={disabled}
                        defaultValue={balloonRef}
                        key={`ref-${row.id}-${balloonRef}`}
                        aria-label={`Balloon number for row ${row.id}`}
                        onBlur={(e) => {
                          const n = Number(e.target.value);
                          if (!Number.isFinite(n) || n === balloonRef) {
                            e.target.value = String(balloonRef);
                            return;
                          }
                          onRenumberRef(row.id, n);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        }}
                        className="inline-grid h-7 w-10 place-items-center rounded-full border-[1.6px] border-[#A00000] bg-transparent text-center text-xs font-bold text-[#A00000] focus:outline-none dark:border-[#e08080] dark:text-[#e08080]"
                      />
                    )}
                  </td>
                  <td className="px-2 py-1">
                    <input
                      value={readOnly ? formatDimensionDisplayText(row.dimensionText) : row.dimensionText}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { dimensionText: e.target.value })}
                      className="w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1.5 focus:border-[#e6e1dd] focus:bg-white focus:outline-none dark:focus:bg-[#1f1c1b] dark:focus:border-[#332e2c]"
                    />
                  </td>
                  <td className="min-w-[6.5rem] w-[6.5rem] px-1 py-1">
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 focus:border-[#e6e1dd] focus:bg-white focus:outline-none dark:focus:bg-[#1f1c1b]"
                    />
                  </td>
                  <td className="min-w-[6.5rem] w-[6.5rem] px-1 py-1">
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 focus:border-[#e6e1dd] focus:bg-white focus:outline-none dark:focus:bg-[#1f1c1b]"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <span
                      className={[
                        "inline-block max-w-full truncate rounded-full bg-[#f0ebe8] px-2 py-0.5 text-[11px] dark:bg-[#2a2625]",
                        row.confidence === "low" ? "text-[#b26a00] dark:text-[#e0a040]" : "",
                      ].join(" ")}
                    >
                      {DIMENSIONAL_SOURCE_LABELS[src]}
                      {row.confidence === "low" ? " · low" : ""}
                    </span>
                    {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? (
                      <span className="ml-1 text-[11px] text-[#b26a00] dark:text-[#e0a040]">no balloon</span>
                    ) : null}
                    {needsRerun ? (
                      <span className="ml-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                        needs re-run
                      </span>
                    ) : null}
                  </td>
                  <td className="max-w-[10rem] px-1 py-1 text-[10px] text-[#756f6b] dark:text-[#a39a95]">
                    {hist.length === 0 ? (
                      <span>—</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {hist.slice(0, 3).map((h) => (
                          <li key={h.id} title={h.at}>
                            {h.summary}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="w-20 px-1 py-1 text-right">
                    {!readOnly ? (
                      <div className="inline-flex gap-0.5">
                        <button
                          type="button"
                          disabled={disabled || idx === 0}
                          onClick={() => onMoveRow(idx, -1)}
                          className="px-1 text-[#756f6b] disabled:opacity-30"
                          aria-label="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={disabled || idx === rows.length - 1}
                          onClick={() => onMoveRow(idx, 1)}
                          className="px-1 text-[#756f6b] disabled:opacity-30"
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onDeleteRow(row.id)}
                          className="px-1 text-[#756f6b] hover:text-[#A00000] disabled:opacity-30"
                          aria-label="Delete row"
                        >
                          ×
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((row, idx) => {
            const src = displayRowSource(row);
            const locked = row.locked;
            const cellDisabled = disabled || locked;
            return (
              <li
                key={row.id}
                className="rounded-xl border border-[#e6e1dd] p-3 dark:border-[#332e2c] dark:bg-[#1f1c1b]/40"
              >
                <div className="mb-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {readOnly || !onRenumberRef ? (
                    <span className="inline-grid h-6 w-6 place-items-center rounded-full border-[1.6px] border-[#A00000] text-xs font-bold text-[#A00000]">
                      {row.ref}
                    </span>
                  ) : (
                    <input
                      type="number"
                      min={1}
                      max={rows.length}
                      disabled={disabled}
                      defaultValue={row.ref}
                      key={`mref-${row.id}-${row.ref}`}
                      aria-label={`Balloon number for row ${row.id}`}
                      onBlur={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isFinite(n) || n === row.ref) {
                          e.target.value = String(row.ref);
                          return;
                        }
                        onRenumberRef(row.id, n);
                      }}
                      className="h-7 w-10 rounded-full border-[1.6px] border-[#A00000] text-center text-xs font-bold text-[#A00000]"
                    />
                  )}
                  <span className="truncate text-xs text-[#756f6b]">
                    {DIMENSIONAL_SOURCE_LABELS[src]}
                    {row.confidence === "low" ? " · review" : ""}
                    {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? " · no balloon" : ""}
                  </span>
                </div>
                <p className="mb-2 text-sm font-medium">{formatDimensionDisplayText(row.dimensionText)}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label>
                    Min
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-[#e6e1dd] px-2 py-1 dark:border-[#332e2c] dark:bg-[#161413]"
                    />
                  </label>
                  <label>
                    Max
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-[#e6e1dd] px-2 py-1 dark:border-[#332e2c] dark:bg-[#161413]"
                    />
                  </label>
                </div>
                {!readOnly ? (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => onMoveRow(idx, -1)}
                      className="text-xs text-[#756f6b]"
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === rows.length - 1}
                      onClick={() => onMoveRow(idx, 1)}
                      className="text-xs text-[#756f6b]"
                    >
                      Move down
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onDeleteRow(row.id)}
                      className="ml-auto text-xs text-[#A00000]"
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#756f6b] dark:text-[#a39a95]">No measurements yet.</p>
        ) : null}
      </div>
      {!readOnly ? (
        <button
          type="button"
          onClick={onAddRow}
          disabled={disabled}
          className="self-start rounded-[10px] border border-[#e6e1dd] bg-white px-3.5 py-2 text-sm font-semibold disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9]"
        >
          + Add row
        </button>
      ) : null}
    </div>
  );
};
