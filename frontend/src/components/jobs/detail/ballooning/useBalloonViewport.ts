import { useMemo } from "react";
import type { DimensionalRasterViewportMeta } from "../../../../api/jobDimensionalInspectionApi";
import {
  createPdfViewport,
  pdfPointToViewport,
  viewportPointToPdf,
  type ComputedPdfViewport,
} from "../../../../lib/pdfUserSpace";
import type { PdfUserSpaceRect } from "../../../../lib/pdfTypes";

export type BalloonViewport = {
  vp: ComputedPdfViewport;
  meta: DimensionalRasterViewportMeta;
  pdfToRaster: (x: number, y: number) => { x: number; y: number };
  rasterToPdf: (x: number, y: number) => { x: number; y: number };
  userRectToRaster: (rect: PdfUserSpaceRect) => { x: number; y: number; width: number; height: number };
  pageUserWidth: number;
  pageUserHeight: number;
};

export function useBalloonViewport(meta: DimensionalRasterViewportMeta | null): BalloonViewport | null {
  return useMemo(() => {
    if (!meta) return null;
    const vp = createPdfViewport({
      viewBox: meta.viewBox,
      scale: meta.scale,
      rotationDeg: meta.rotationDeg,
      userUnit: meta.userUnit,
    });
    const pageUserWidth = meta.viewBox[2] - meta.viewBox[0];
    const pageUserHeight = meta.viewBox[3] - meta.viewBox[1];

    const pdfToRaster = (x: number, y: number) => pdfPointToViewport(x, y, vp);
    const rasterToPdf = (x: number, y: number) => viewportPointToPdf(x, y, vp);

    const userRectToRaster = (rect: PdfUserSpaceRect) => {
      const p1 = pdfPointToViewport(rect.x, rect.y, vp);
      const p2 = pdfPointToViewport(rect.x + rect.width, rect.y + rect.height, vp);
      return {
        x: Math.min(p1.x, p2.x),
        y: Math.min(p1.y, p2.y),
        width: Math.abs(p2.x - p1.x),
        height: Math.abs(p2.y - p1.y),
      };
    };

    return { vp, meta, pdfToRaster, rasterToPdf, userRectToRaster, pageUserWidth, pageUserHeight };
  }, [meta]);
}
