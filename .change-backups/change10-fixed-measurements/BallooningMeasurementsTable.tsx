import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import {
  DIMENSIONAL_SOURCE_LABELS,
  displayRowSource,
  formatDimensionDisplayText,
  formatDimensionalNumber,
} from "../../../../lib/dimensionalDisplay";
import { rowHasBalloonMeta } from "../../../../lib/dimensionalBalloonDetect";

// change5: Measurements card (header + count + Add row, 6 columns, red balloon badges, grey source badges)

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
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  showNoBalloonMarkers?: boolean;
  selectedBalloonRef?: number | null;
  onSelectBalloonRef?: (ref: number) => void;
};

const BADGE =
  "inline-grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full bg-[#A30D19] text-[9px] font-bold text-white";
const CELL_INPUT =
  "w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-[10px] font-medium tabular-nums text-[#202124] hover:border-[#E5E7EB] focus:border-[#A30D19] focus:bg-white focus:outline-none disabled:cursor-default disabled:hover:border-transparent";
const ICON_BTN =
  "grid h-6 w-6 place-items-center rounded-md text-[#777] hover:bg-[#F4F5F6] hover:text-[#202124] disabled:opacity-30 disabled:hover:bg-transparent";

export const BallooningMeasurementsTable: React.FC<Props> = ({
  rows,
  readOnly,
  busy,
  extractionInProgress,
  onAddRow,
  onDeleteRow,
  onMoveRow,
  updateLocalRow,
  showNoBalloonMarkers = false,
  selectedBalloonRef = null,
  onSelectBalloonRef,
}) => {
  const disabled = readOnly || busy || extractionInProgress;
  const selectedRowRef = useRef<HTMLTableRowElement | null>(null);

  const [open, setOpen] = useState(true);

  // balloon select ho to section khud khul jaye
  useEffect(() => {
    if (selectedBalloonRef != null) setOpen(true);
  }, [selectedBalloonRef]);

  useEffect(() => {
    if (selectedBalloonRef != null && selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedBalloonRef]);

  const th = "px-3 py-2 text-[9px] font-medium uppercase tracking-[0.4px] text-[#858585]";

  return (
    <section
      className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
      data-testid="ballooning-measurements"
    >
      <div className="flex cursor-pointer items-center gap-2" onClick={() => setOpen((v) => !v)}>
        <h3 className="text-[13px] font-bold text-[#202124]">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="measurements-accordion-body"
            className="inline-flex items-center gap-1.5 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19]"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "" : "-rotate-90"}`} aria-hidden />
            Measurements
          </button>
        </h3>
        <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[9px] font-medium text-[#555]">
          {rows.length} dimension{rows.length === 1 ? "" : "s"}
        </span>
        <span className="flex-1" />
        {!readOnly ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(true);
              onAddRow();
            }}
            disabled={disabled}
            className="inline-flex h-6 items-center gap-1 rounded-[7px] border border-[#E5E7EB] bg-[#F4F5F6] px-2.5 text-[10px] font-medium text-[#202124] hover:bg-[#ECEDEF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
          >
            <Plus className="h-[10px] w-[10px]" strokeWidth={2} aria-hidden />
            Add row
          </button>
        ) : null}
      </div>

      <div
        id="measurements-accordion-body"
        className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? "visible mt-2 grid-rows-[1fr] opacity-100" : "invisible mt-0 grid-rows-[0fr] opacity-0"
        }`}
      >
      <div className="min-h-0 overflow-hidden">
      <div className="w-full overflow-x-auto">
        <table className="hidden w-full min-w-[560px] border-collapse md:table">
          <thead>
            <tr>
              <th className={`${th} w-12 text-center`}>#</th>
              <th className={`${th} text-left`}>Dimension</th>
              <th className={`${th} w-24 text-center`}>Min</th>
              <th className={`${th} w-24 text-center`}>Max</th>
              <th className={`${th} w-32 text-left`}>Source</th>
              <th className={`${th} w-24 text-right`}>Order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const src = displayRowSource(row);
              const locked = row.locked;
              const cellDisabled = disabled || locked;
              const balloonRef = row.ref;
              const selected = selectedBalloonRef === balloonRef;
              return (
                <tr
                  key={row.id}
                  ref={selected ? selectedRowRef : undefined}
                  data-row-ref={balloonRef}
                  className={`ui-row h-[41px] border-t border-[#ECEDEF] ${selected ? "bg-[#FCEDEE]" : "hover:bg-[#F8F8F9]"}`}
                  onClick={() => onSelectBalloonRef?.(balloonRef)}
                >
                  <td className="px-3 text-center">
                    <span className={BADGE}>{balloonRef}</span>
                  </td>
                  <td className="px-1">
                    <input
                      value={readOnly ? formatDimensionDisplayText(row.dimensionText) : row.dimensionText}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { dimensionText: e.target.value })}
                      className={`${CELL_INPUT} font-semibold`}
                      aria-label={`Dimension ${balloonRef}`}
                    />
                  </td>
                  <td className="px-1">
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className={`${CELL_INPUT} text-center`}
                      aria-label={`Min ${balloonRef}`}
                    />
                  </td>
                  <td className="px-1">
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className={`${CELL_INPUT} text-center`}
                      aria-label={`Max ${balloonRef}`}
                    />
                  </td>
                  <td className="px-3">
                    <span
                      className={[
                        "inline-block max-w-full truncate rounded-full bg-[#F1F3F5] px-[9px] py-1 align-middle text-[9px] font-medium",
                        row.confidence === "low" ? "text-[#B26A00]" : "text-[#444]",
                      ].join(" ")}
                    >
                      {DIMENSIONAL_SOURCE_LABELS[src]}
                      {row.confidence === "low" ? " \u00b7 low" : ""}
                    </span>
                    {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? (
                      <span className="ml-1 text-[9px] text-[#B26A00]">no balloon</span>
                    ) : null}
                  </td>
                  <td className="px-2 text-right">
                    {!readOnly ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={disabled || idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveRow(idx, -1);
                          }}
                          className={ICON_BTN}
                          aria-label="Move up"
                          title="Move up"
                        >
                          <ArrowUp className="h-[11px] w-[11px]" strokeWidth={1.9} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled || idx === rows.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveRow(idx, 1);
                          }}
                          className={ICON_BTN}
                          aria-label="Move down"
                          title="Move down"
                        >
                          <ArrowDown className="h-[11px] w-[11px]" strokeWidth={1.9} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRow(row.id);
                          }}
                          className={`${ICON_BTN} hover:!bg-[#FCEDEE] hover:!text-[#A30D19]`}
                          aria-label="Delete row"
                          title="Remove row"
                        >
                          <X className="h-[11px] w-[11px]" strokeWidth={1.9} />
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
              <li key={row.id} className="rounded-lg border border-[#E5E7EB] p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className={BADGE}>{row.ref}</span>
                  <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[9px] font-medium text-[#444]">
                    {DIMENSIONAL_SOURCE_LABELS[src]}
                    {row.confidence === "low" ? " \u00b7 review" : ""}
                  </span>
                  {showNoBalloonMarkers && !rowHasBalloonMeta(row.extractionMetaJson) ? (
                    <span className="text-[9px] text-[#B26A00]">no balloon</span>
                  ) : null}
                </div>
                <p className="mb-2 text-[11px] font-semibold text-[#202124]">
                  {formatDimensionDisplayText(row.dimensionText)}
                </p>
                <div className="grid grid-cols-2 gap-2 text-[10px] text-[#858585]">
                  <label>
                    Min
                    <input
                      value={formatMinMaxInput(row.minValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { minValue: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[#E5E7EB] px-2 py-1 text-[10px] text-[#202124]"
                    />
                  </label>
                  <label>
                    Max
                    <input
                      value={formatMinMaxInput(row.maxValue, readOnly || locked, !readOnly)}
                      disabled={cellDisabled}
                      onChange={(e) => updateLocalRow(row.id, { maxValue: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[#E5E7EB] px-2 py-1 text-[10px] text-[#202124]"
                    />
                  </label>
                </div>
                {!readOnly ? (
                  <div className="mt-2 flex items-center gap-1">
                    <button type="button" disabled={disabled || idx === 0} onClick={() => onMoveRow(idx, -1)} className={ICON_BTN} aria-label="Move up">
                      <ArrowUp className="h-[11px] w-[11px]" />
                    </button>
                    <button type="button" disabled={disabled || idx === rows.length - 1} onClick={() => onMoveRow(idx, 1)} className={ICON_BTN} aria-label="Move down">
                      <ArrowDown className="h-[11px] w-[11px]" />
                    </button>
                    <button type="button" disabled={disabled} onClick={() => onDeleteRow(row.id)} className={`${ICON_BTN} ml-auto hover:!text-[#A30D19]`} aria-label="Delete row">
                      <X className="h-[11px] w-[11px]" />
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {rows.length === 0 ? <p className="py-6 text-center text-[11px] text-[#858585]">No measurements yet.</p> : null}
      </div>
      </div>
      </div>
    </section>
  );
};
