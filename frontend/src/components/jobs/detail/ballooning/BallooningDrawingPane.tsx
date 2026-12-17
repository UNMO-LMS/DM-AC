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
  onRowsLocalPatch?: (rows: DimensionalPlanRow[]) => void;
  onPersistBalloonMeta?: (rows: DimensionalPlanRow[]) => void;
  onAddBalloonAtPdf?: (pdfX: number, pdfY: number, page: number) => void;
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
  onRowsLocalPatch,
  onPersistBalloonMeta,
  onAddBalloonAtPdf,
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
      <div className="ui-shimmer h-[260px] shrink-0 rounded-lg" role="status" aria-label="Loading version" />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="ballooning-drawing-preview">
      <BallooningDrawingViewport
        jobId={jobId}
        versionId={versionId}
        page={page}
        rasterUrl={rasterUrl}
        rows={rows}
        selectedBalloonRef={selectedBalloonRef}
        onSelectBalloonRef={onSelectBalloonRef}
        readOnly={readOnly}
        onRowsLocalPatch={onRowsLocalPatch}
        onPersistBalloonMeta={onPersistBalloonMeta}
        onAddBalloonAtPdf={onAddBalloonAtPdf}
      />
    </div>
  );
};
