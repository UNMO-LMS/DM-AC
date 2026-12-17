import React from "react";
import { Loader2 } from "lucide-react";
import { logBallooning } from "./ballooningDebug";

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
  onDownloadBallooned?: () => void;
  balloonedDownloadDisabled?: boolean;
  balloonedDownloadBusy?: boolean;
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
  onDownloadBallooned,
  balloonedDownloadDisabled,
  balloonedDownloadBusy,
  onNewDrawing,
  newDrawingDisabled,
  readOnlyUnits,
}) => {
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-[#e6e1dd] px-4 py-3 dark:border-[#332e2c]"
      data-testid="ballooning-toolbar"
    >
      <button
        type="button"
        onClick={onAttachClick}
        disabled={attachDisabled || attachBusy}
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#A00000] bg-[#A00000] px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A00000]"
      >
        {attachBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
        Attach drawing
      </button>
      <button
        type="button"
        onClick={() => {
          logBallooning("toolbar_new_drawing_click", { disabled: newDrawingDisabled });
          onNewDrawing();
        }}
        disabled={newDrawingDisabled}
        className="rounded-[10px] border border-[#e6e1dd] bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000]"
      >
        New drawing
      </button>
      {fileName ? (
        <span
          className="max-w-[240px] truncate rounded-full bg-[#f0ebe8] px-2.5 py-1 text-xs text-[#1d1b1a] dark:bg-[#2a2625] dark:text-[#f1ece9]"
          title={fileName}
        >
          {fileName}
        </span>
      ) : null}
      <span className="min-w-[8px] flex-1" />
      <label className="sr-only" htmlFor="ballooning-units">
        Units
      </label>
      <select
        id="ballooning-units"
        value={units}
        disabled={unitsDisabled || readOnlyUnits}
        onChange={(e) => onUnitsChange(e.target.value)}
        className="rounded-[10px] border border-[#e6e1dd] bg-white px-3 py-2 text-sm text-[#1d1b1a] disabled:opacity-50 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000]"
      >
        <option value="MM">MM</option>
        <option value="IN">IN</option>
      </select>
      <button
        type="button"
        disabled={balloonedDownloadDisabled || balloonedDownloadBusy || !onDownloadBallooned}
        onClick={onDownloadBallooned}
        title="Drawing PDF with balloons (matches Ballooning view)"
        className="rounded-[10px] border border-[#e6e1dd] bg-white px-3.5 py-2 text-sm font-semibold text-[#1d1b1a] disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000]"
      >
        {balloonedDownloadBusy ? (
          <Loader2 className="inline h-3.5 w-3.5 animate-spin" aria-hidden />
        ) : null}{" "}
        Ballooned drawing
      </button>
      <button
        type="button"
        disabled={downloadDisabled || downloadBusy}
        onClick={onDownload}
        title="Download saves a permanent QC inspection report record"
        className="rounded-[10px] border border-[#e6e1dd] bg-white px-3.5 py-2 text-sm font-semibold text-[#1d1b1a] disabled:opacity-40 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A00000]"
      >
        {downloadBusy ? <Loader2 className="inline h-3.5 w-3.5 animate-spin" aria-hidden /> : null}{" "}
        Download Inspection Reports
      </button>
    </div>
  );
};
