export type PdfViewBox = [number, number, number, number];

export type PdfUserSpaceRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ViewportRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PdfViewportParams = {
  viewBox: PdfViewBox;
  scale: number;
  rotationDeg?: number;
  userUnit?: number;
  offsetX?: number;
  offsetY?: number;
  dontFlip?: boolean;
};
