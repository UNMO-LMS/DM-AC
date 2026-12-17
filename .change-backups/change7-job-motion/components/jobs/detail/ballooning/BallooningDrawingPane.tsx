import React from "react";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import { BallooningDrawingViewport } from "./BallooningDrawingViewport";

type Props = {
  hasDrawing: boolean;
  onAttachClick: () => void;
  jobId: number;
  versionId: number | null;
  rasterUrl: string;
  page: number;
  rows: DimensionalPlanRow[];
  readOnly?: boolean;
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
};

export const BallooningDrawingPane: React.FC<Props> = ({
  hasDrawing,
  onAttachClick,
  jobId,
  versionId,
  rasterUrl,
  page,
  rows,
  readOnly,
  selectedBalloonRef,
  onSelectBalloonRef,
}) => {
  if (!hasDrawing) {
    return (
      <button
        type="button"
        onClick={readOnly ? undefined : onAttachClick}
        disabled={readOnly}
        className="grid h-[260px] w-full shrink-0 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-[#D1D5DB] bg-white text-[11px] text-[#858585] hover:border-[#A30D19] disabled:cursor-default"
        data-testid="ballooning-drawing-empty"
      >
        Attach a drawing PDF to start
      </button>
    );
  }

  if (!versionId) {
    return (
      <div className="grid h-[260px] shrink-0 place-items-center rounded-lg border border-[#E5E7EB] bg-white text-[11px] text-[#858585]">
        Loading version{"\u2026"}
      </div>
    );
  }

  return (
    <div className="shrink-0" data-testid="ballooning-drawing-preview">
      <BallooningDrawingViewport
        jobId={jobId}
        versionId={versionId}
        page={page}
        rasterUrl={rasterUrl}
        rows={rows}
        selectedBalloonRef={selectedBalloonRef}
        onSelectBalloonRef={onSelectBalloonRef}
      />
    </div>
  );
};
