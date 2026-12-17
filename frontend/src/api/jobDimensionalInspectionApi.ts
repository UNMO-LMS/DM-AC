import { api } from "../lib/api";

export type DimensionalPlanVersionStatus = "draft" | "final";

export type DimensionalRowSource =
  | "printed"
  | "limit_stack"
  | "general_tolerance"
  | "note_derived"
  | "manual";

export type DimensionalRowConfidence = "high" | "medium" | "low" | "manual";

export type DimensionalDrawingAttachmentRef = {
  source: "item_file" | "so_attachment" | "cad_model" | "ballooning_upload";
  id?: number;
  path?: string;
};

export interface DimensionalVersionSummary {
  id: number;
  planId: number;
  versionNo: number;
  status: DimensionalPlanVersionStatus;
  drawingPage: number;
  drawingFilePath: string | null;
  drawingFileSha256: string | null;
  units: string | null;
  finalizedAt: string | null;
  pdfPath: string | null;
  pdfGeneratedAt: string | null;
  sourceSupersedesVersionId: number | null;
  createdAt: string;
  updatedAt: string;
  reportDisplayName?: string;
}

export interface DimensionalPlanRow {
  id: number;
  ref: number;
  sortIndex: number;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  source: DimensionalRowSource;
  confidence: DimensionalRowConfidence;
  locked: boolean;
  extractionMetaJson: Record<string, unknown> | null;
}

export type RegionExtractStatus = "ok" | "ambiguous" | "empty";

export interface RegionExtractResult {
  status: RegionExtractStatus;
  method: "text_layer" | "ocr" | null;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  confidence: DimensionalRowConfidence;
  bbox: { x0: number; y0: number; x1: number; y1: number } | null;
  measurementBlock?: { x0: number; y0: number; x1: number; y1: number } | null;
  balloonCircle: { centerX: number; centerY: number; radius: number } | null;
  rawText: string;
  proposalCount: number;
  candidates?: Array<{ dimensionText: string; minValue: string | null; maxValue: string | null }>;
}

export type ApplyLinkEntry = {
  action: "link" | "add" | "rerun";
  rowId?: number;
  balloonRef?: number;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  method: "text_layer" | "ocr" | "manual";
  bbox?: { x0: number; y0: number; x1: number; y1: number } | null;
  measurementBlock?: { x0: number; y0: number; x1: number; y1: number } | null;
  balloonCircle?: { centerX: number; centerY: number; radius: number } | null;
  page?: number;
  rect?: { x: number; y: number; width: number; height: number } | null;
  clearConfirmed?: boolean;
};

export interface DimensionalRowChangeHistoryEntry {
  id: number;
  planRowId: number;
  balloonRef: number;
  oldDimensionText: string | null;
  newDimensionText: string | null;
  oldMinValue: string | null;
  oldMaxValue: string | null;
  newMinValue: string | null;
  newMaxValue: string | null;
  method: "text_layer" | "ocr" | "manual";
  userId: number | null;
  note: string | null;
  createdAt: string;
}

export interface DimensionalVersionDetail extends DimensionalVersionSummary {
  drawingAttachmentRef: DimensionalDrawingAttachmentRef | null;
  headerSnapshotJson: Record<string, unknown> | null;
  rows: DimensionalPlanRow[];
}

export type DimensionalExtractionRunStatus = "pending" | "running" | "completed" | "failed";

export type DimensionalExtractionMode = "text_layer" | "ocr_whole" | "click_ocr";

export interface DimensionalRasterViewportMeta {
  page: number;
  dpi: number;
  scale: number;
  width: number;
  height: number;
  viewBox: [number, number, number, number];
  rotationDeg: number;
  userUnit: number;
  drawingFileSha256: string | null;
}

export interface DimensionalExtractionRun {
  id: number;
  planVersionId: number;
  status: DimensionalExtractionRunStatus;
  mode: DimensionalExtractionMode;
  dpi: number | null;
  drawingPage: number | null;
  statsJson: Record<string, unknown> | null;
  logJson: Record<string, unknown> | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface DimensionalPlanSummaryResponse {
  plan: {
    id: number;
    salesOrderItemJobId: number;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
  };
  draft: DimensionalVersionSummary | null;
  finals: DimensionalVersionSummary[];
  versions: DimensionalVersionSummary[];
}

const base = (jobId: number) => `/api/jobs/${jobId}/dimensional-inspection`;

export const jobDimensionalInspectionApi = {
  async uploadJobDrawing(
    jobId: number,
    file: File
  ): Promise<{ path: string; drawingAttachmentRef: DimensionalDrawingAttachmentRef; fileName: string }> {
    const form = new FormData();
    form.append("file", file);
    const res = await api.post<{
      ok: boolean;
      data: { path: string; drawingAttachmentRef: DimensionalDrawingAttachmentRef; fileName: string };
    }>(`${base(jobId)}/upload-drawing`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },

  async getSummary(jobId: number): Promise<DimensionalPlanSummaryResponse> {
    const res = await api.get<{ ok: boolean; data: DimensionalPlanSummaryResponse }>(base(jobId));
    return res.data.data;
  },

  async getVersion(jobId: number, versionId: number): Promise<DimensionalVersionDetail> {
    const res = await api.get<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}`
    );
    return res.data.data;
  },

  async createVersion(
    jobId: number,
    payload: {
      fromVersionId?: number;
      drawingAttachmentRef?: DimensionalDrawingAttachmentRef | null;
      drawingPage?: number;
      units?: string | null;
      headerSnapshotJson?: Record<string, unknown> | null;
    }
  ): Promise<DimensionalVersionDetail> {
    const res = await api.post<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions`,
      payload
    );
    return res.data.data;
  },

  async patchVersion(
    jobId: number,
    versionId: number,
    payload: {
      units?: string | null;
      drawingAttachmentRef?: DimensionalDrawingAttachmentRef | null;
      drawingPage?: number;
      headerSnapshotJson?: Record<string, unknown> | null;
    }
  ): Promise<DimensionalVersionDetail> {
    const res = await api.patch<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}`,
      payload
    );
    return res.data.data;
  },

  async putRows(
    jobId: number,
    versionId: number,
    rows: Array<{
      id?: number;
      ref?: number;
      sortIndex?: number;
      dimensionText?: string;
      minValue?: string | null;
      maxValue?: string | null;
      source?: DimensionalRowSource;
      confidence?: DimensionalRowConfidence;
      locked?: boolean;
      userEdited?: boolean;
      extractionMetaJson?: Record<string, unknown> | null;
    }>
  ): Promise<DimensionalVersionDetail> {
    const res = await api.put<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}/rows`,
      { rows }
    );
    return res.data.data;
  },

  async postRow(
    jobId: number,
    versionId: number,
    payload: {
      sortIndex?: number;
      dimensionText?: string;
      minValue?: string | null;
      maxValue?: string | null;
      source?: DimensionalRowSource;
      confidence?: DimensionalRowConfidence;
      locked?: boolean;
      userEdited?: boolean;
      extractionMetaJson?: Record<string, unknown> | null;
    }
  ): Promise<DimensionalVersionDetail> {
    const res = await api.post<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}/rows`,
      payload
    );
    return res.data.data;
  },

  async deleteRow(
    jobId: number,
    versionId: number,
    rowId: number
  ): Promise<DimensionalVersionDetail> {
    const res = await api.delete<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}/rows/${rowId}`
    );
    return res.data.data;
  },

  async finalize(jobId: number, versionId: number): Promise<DimensionalVersionDetail> {
    const res = await api.post<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}/finalize`
    );
    return res.data.data;
  },

  async startExtract(jobId: number, versionId: number): Promise<{ runId: number; run: DimensionalExtractionRun }> {
    const res = await api.post<{ ok: boolean; runId: number; data: DimensionalExtractionRun }>(
      `${base(jobId)}/versions/${versionId}/extract`
    );
    const runId = Number(res.data.runId ?? res.data.data?.id);
    const run = res.data.data;
    if (!Number.isFinite(runId)) {
      throw new Error("Extraction started but run id was missing from the server response");
    }
    if (run && typeof run.id === "number") {
      return { runId, run };
    }
    return { runId, run: await jobDimensionalInspectionApi.getExtractionRun(jobId, versionId, runId) };
  },

  async getExtractionRun(
    jobId: number,
    versionId: number,
    runId: number
  ): Promise<DimensionalExtractionRun> {
    const res = await api.get<{ ok: boolean; data: DimensionalExtractionRun }>(
      `${base(jobId)}/versions/${versionId}/extraction-runs/${runId}`
    );
    return res.data.data;
  },

  async listExtractionRuns(jobId: number, versionId: number): Promise<DimensionalExtractionRun[]> {
    const res = await api.get<{ ok: boolean; data: DimensionalExtractionRun[] }>(
      `${base(jobId)}/versions/${versionId}/extraction-runs`
    );
    return res.data.data;
  },

  rasterUrl(jobId: number, versionId: number, page?: number): string {
    const q = page != null ? `?page=${encodeURIComponent(String(page))}` : "";
    return `${base(jobId)}/versions/${versionId}/raster${q}`;
  },

  async getRasterMeta(
    jobId: number,
    versionId: number,
    page?: number
  ): Promise<DimensionalRasterViewportMeta> {
    const res = await api.get<{ ok: boolean; data: DimensionalRasterViewportMeta }>(
      `${base(jobId)}/versions/${versionId}/raster/meta`,
      { params: page != null ? { page } : undefined }
    );
    return res.data.data;
  },

  pdfUrl(jobId: number, versionId: number): string {
    return `${base(jobId)}/versions/${versionId}/pdf`;
  },

  /** Source engineering drawing PDF attached to this version (not the QC report). */
  drawingPdfUrl(jobId: number, versionId: number): string {
    return `${base(jobId)}/versions/${versionId}/drawing`;
  },

  async downloadPdf(jobId: number, versionId: number, filename: string): Promise<void> {
    const res = await api.get(`${base(jobId)}/versions/${versionId}/pdf`, {
      responseType: "blob",
    });
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  async downloadBalloonedDrawing(jobId: number, versionId: number, filename?: string): Promise<void> {
    const res = await api.get(`${base(jobId)}/versions/${versionId}/ballooned-drawing`, {
      responseType: "blob",
    });
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || `ballooned-job-${jobId}-v${versionId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  },

  async extractRegion(
    jobId: number,
    versionId: number,
    rect: { x: number; y: number; width: number; height: number; page: number }
  ): Promise<RegionExtractResult> {
    const res = await api.post<{ ok: boolean; data: RegionExtractResult }>(
      `${base(jobId)}/versions/${versionId}/regions/extract`,
      rect
    );
    return res.data.data;
  },

  async reextractMarkedRows(
    jobId: number,
    versionId: number,
    rowIds: number[]
  ): Promise<Array<RegionExtractResult & { rowId: number; balloonRef: number }>> {
    const res = await api.post<{
      ok: boolean;
      data: Array<RegionExtractResult & { rowId: number; balloonRef: number }>;
    }>(`${base(jobId)}/versions/${versionId}/regions/reextract`, { rowIds });
    return res.data.data;
  },

  async applyRegionLinks(
    jobId: number,
    versionId: number,
    entries: ApplyLinkEntry[]
  ): Promise<DimensionalVersionDetail> {
    const res = await api.post<{ ok: boolean; data: DimensionalVersionDetail }>(
      `${base(jobId)}/versions/${versionId}/regions/apply`,
      { entries }
    );
    return res.data.data;
  },

  async listChangeHistory(
    jobId: number,
    versionId: number,
    rowId?: number
  ): Promise<DimensionalRowChangeHistoryEntry[]> {
    const res = await api.get<{ ok: boolean; data: DimensionalRowChangeHistoryEntry[] }>(
      `${base(jobId)}/versions/${versionId}/change-history`,
      { params: rowId != null ? { rowId } : undefined }
    );
    return res.data.data;
  },

  async attachPdfToJob(
    jobId: number,
    versionId: number
  ): Promise<{ relativePath: string; itemId: number; attachments: string[] }> {
    const res = await api.post<{
      ok: boolean;
      data: { relativePath: string; itemId: number; attachments: string[] };
    }>(`${base(jobId)}/versions/${versionId}/pdf/attach-to-job`);
    return res.data.data;
  },
};
