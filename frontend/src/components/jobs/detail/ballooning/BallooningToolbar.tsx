import React from "react";
import { ChevronDown, Download, FilePlus, FileText, Loader2 } from "lucide-react";
import { logBallooning } from "./ballooningDebug";

// change5: burgundy Attach/Download buttons, neutral New drawing, filename chip, IN/MM selector

type Props = {
  onAttachClick: () => void;
  attachBusy?: boolean;
  attachDisabled?: boolean;
  fileName?: string | null;
  units: string;
  onUnitsChange: (v: string) => void;
  unitsDisabled?: boolean;
  onDownload: () => void;
  downloadDisabled?: boolean;
  downloadBusy?: boolean;
  onNewDrawing: () => void;
  newDrawingDisabled?: boolean;
  readOnlyUnits?: boolean;
};

export const BallooningToolbar: React.FC<Props> = ({
  onAttachClick,
  attachBusy,
  attachDisabled,
  fileName,
  units,
  onUnitsChange,
  unitsDisabled,
  onDownload,
  downloadDisabled,
  downloadBusy,
  onNewDrawing,
  newDrawingDisabled,
  readOnlyUnits,
}) => {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-[9px] border border-[#E5E7EB] bg-white px-3 py-2"
      data-testid="ballooning-toolbar"
    >
      <button
        type="button"
        onClick={onAttachClick}
        disabled={attachDisabled || attachBusy}
        className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] bg-[#A30D19] px-3 text-[10px] font-semibold text-white hover:bg-[#8C0B15] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
      >
        {attachBusy ? (
          <Loader2 className="h-[11px] w-[11px] animate-spin" aria-hidden />
        ) : (
          <FilePlus className="h-[11px] w-[11px]" strokeWidth={1.9} aria-hidden />
        )}
        Attach PDF
      </button>
      <button
        type="button"
        onClick={() => {
          logBallooning("toolbar_new_drawing_click", { disabled: newDrawingDisabled });
          onNewDrawing();
        }}
        disabled={newDrawingDisabled}
        className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] border border-[#E5E7EB] bg-[#F4F5F6] px-3 text-[10px] font-medium text-[#202124] hover:bg-[#ECEDEF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
      >
        <FilePlus className="h-[11px] w-[11px]" strokeWidth={1.9} aria-hidden />
        New drawing
      </button>
      {fileName ? (
        <span
          className="inline-flex h-[27px] max-w-[300px] items-center gap-1.5 rounded-full bg-[#F3F4F6] px-2.5 text-[9px] text-[#555]"
          title={fileName}
        >
          <FileText className="h-[11px] w-[11px] shrink-0 text-[#A30D19]" strokeWidth={1.8} aria-hidden />
          <span className="truncate">{fileName}</span>
        </span>
      ) : null}
      <span className="min-w-[8px] flex-1" />
      <label className="sr-only" htmlFor="ballooning-units">
        Units
      </label>
      <div className="relative">
        <select
          id="ballooning-units"
          value={units}
          disabled={unitsDisabled || readOnlyUnits}
          onChange={(e) => onUnitsChange(e.target.value)}
          title="Measurement units"
          className="h-[26px] w-[52px] appearance-none rounded-[7px] border-0 bg-[#F4F5F6] pl-2 pr-5 text-[10px] font-medium text-[#202124] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19] disabled:opacity-50"
        >
          <option value="IN">IN</option>
          <option value="MM">MM</option>
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-1.5 top-1/2 h-[10px] w-[10px] -translate-y-1/2 text-[#555]"
          aria-hidden
        />
      </div>
      <button
        type="button"
        disabled={downloadDisabled || downloadBusy}
        onClick={onDownload}
        title="Download saves a permanent record"
        className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] bg-[#A30D19] px-3 text-[10px] font-semibold text-white hover:bg-[#8C0B15] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A30D19] disabled:opacity-40"
      >
        {downloadBusy ? (
          <Loader2 className="h-[11px] w-[11px] animate-spin" aria-hidden />
        ) : (
          <Download className="h-[11px] w-[11px]" strokeWidth={1.9} aria-hidden />
        )}
        Download PDF
      </button>
    </div>
  );
};
