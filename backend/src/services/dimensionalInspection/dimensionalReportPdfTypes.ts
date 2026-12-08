export type DimensionalReportHeaderModel = {
  formCode: string;
  reportRef: string;
  customer: string;
  partNumber: string;
  partDescription: string;
  jobNumber: string;
  salesOrderNumber: string;
  drawingNumber: string;
  drawingRevision: string;
  quantity: number;
  units: string;
  material: string;
  hardness: string;
  inspectionDate: string;
};

export type DimensionalReportRowModel = {
  ref: number;
  dimensions: string;
  toleranceMin: string;
  toleranceMax: string;
};

export type DimensionalReportSheetModel = {
  header: DimensionalReportHeaderModel;
  rows: DimensionalReportRowModel[];
  serialColFrom: number;
  serialColTo: number;
  showFullHeader: boolean;
  sheetNote?: string;
};
