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
        className="grid h-full min-h-[260px] w-full cursor-pointer place-items-center rounded-[14px] border-2 border-dashed border-[#e6e1dd] text-sm text-[#756f6b] disabled:cursor-default dark:border-[#332e2c] dark:text-[#a39a95]"
        data-testid="ballooning-drawing-empty"
      >
        Attach a drawing PDF to start
      </button>
    );
  }

  if (!versionId) {
    return (
      <div className="grid h-full min-h-[260px] place-items-center text-sm text-[#756f6b] dark:text-[#a39a95]">
        Loading version…
      </div>
    );
  }

  return (
    <div className="h-full min-h-[280px]" data-testid="ballooning-drawing-preview">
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
