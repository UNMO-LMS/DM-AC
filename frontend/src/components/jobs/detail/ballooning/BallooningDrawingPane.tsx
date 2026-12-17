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
  showBalloons?: boolean;
  variant?: "attachment" | "ballooning";
  readOnly?: boolean;
  selectedBalloonRef: number | null;
  onSelectBalloonRef: (ref: number) => void;
  onOpenBalloonInMeasurements?: (ref: number) => void;
  onRowsLocalPatch?: (rows: DimensionalPlanRow[]) => void;
  onPersistBalloonMeta?: (rows: DimensionalPlanRow[]) => void;
  onAddBalloonAtPdf?: (pdfX: number, pdfY: number, page: number) => void;
  drawingMode?: "select" | "link" | "add";
  onRegionDrawn?: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
    page: number;
  }) => void;
  pendingOverlays?: Array<{
    key: string;
    ref: number;
    bbox?: { x0: number; y0: number; x1: number; y1: number } | null;
    balloonCircle?: { centerX: number; centerY: number; radius: number } | null;
    rect?: { x: number; y: number; width: number; height: number } | null;
  }>;
};

export const BallooningDrawingPane: React.FC<Props> = ({
  hasDrawing,
  onAttachClick,
  jobId,
  versionId,
  rasterUrl,
  page,
  rows,
  showBalloons = true,
  variant = "ballooning",
  readOnly,
  selectedBalloonRef,
  onSelectBalloonRef,
  onOpenBalloonInMeasurements,
  onRowsLocalPatch,
  onPersistBalloonMeta,
  onAddBalloonAtPdf,
  drawingMode = "select",
  onRegionDrawn,
  pendingOverlays,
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
        showBalloons={showBalloons}
        variant={variant}
        selectedBalloonRef={selectedBalloonRef}
        onSelectBalloonRef={onSelectBalloonRef}
        onOpenBalloonInMeasurements={onOpenBalloonInMeasurements}
        readOnly={readOnly}
        onRowsLocalPatch={onRowsLocalPatch}
        onPersistBalloonMeta={onPersistBalloonMeta}
        onAddBalloonAtPdf={onAddBalloonAtPdf}
        drawingMode={drawingMode}
        onRegionDrawn={onRegionDrawn}
        pendingOverlays={pendingOverlays}
      />
    </div>
  );
};
