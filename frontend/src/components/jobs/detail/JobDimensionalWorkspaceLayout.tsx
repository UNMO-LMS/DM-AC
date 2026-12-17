/* Presentational workspace layout for JobDimensionalTab */
import React from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  GripVertical,
  Info,
  Loader2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import type {
  DimensionalPlanRow,
  DimensionalPlanSummaryResponse,
  DimensionalRowConfidence,
  DimensionalRowSource,
  DimensionalVersionDetail,
} from "../../../api/jobDimensionalInspectionApi";
import type { GeneralToleranceRuleOption } from "../../../lib/dimensionalGeneralTolerance";
import {
  displayRowSource,
  formatDimensionDisplayText,
  formatDimensionalNumber,
  rowMissingMinMax,
  DIMENSIONAL_SOURCE_LABELS,
} from "../../../lib/dimensionalDisplay";
import { DimensionalDrawingPreview } from "./DimensionalDrawingPreview";
import { DimensionalGenTolPopover } from "./DimensionalGenTolPopover";
import type { UnifiedJobAttachment } from "./JobAttachmentsTab";
import { useMediaQuery } from "../../../hooks/useMediaQuery";

const SOURCE_BADGE: Record<DimensionalRowSource, string> = {
  printed: "bg-sky-50 text-sky-700 border-sky-100",
  limit_stack: "bg-indigo-50 text-indigo-800 border-indigo-100",
  general_tolerance: "bg-amber-50 text-amber-900 border-amber-100",
  note_derived: "bg-violet-50 text-violet-800 border-violet-100",
  manual: "bg-gray-50 text-gray-700 border-gray-100",
};

const CONFIDENCE_BADGE: Record<DimensionalRowConfidence, string> = {
  high: "bg-emerald-50 text-emerald-800 border-emerald-100",
  medium: "bg-amber-50 text-amber-900 border-amber-100",
  low: "bg-rose-50 text-rose-800 border-rose-100",
  manual: "bg-slate-50 text-slate-700 border-slate-100",
};

export type WorkspaceLayoutProps = {
  summary: DimensionalPlanSummaryResponse | null;
  detail: DimensionalVersionDetail | null;
  rows: DimensionalPlanRow[];
  isDraft: boolean;
  busy: boolean;
  rowsDirty: boolean;
  hasAnyDraft: boolean;
  selectedVersionId: number | null;
  pdfDrawingAttachments: UnifiedJobAttachment[];
  selectedAttachmentKey: string;
  pageInput: string;
  catalogItemId?: number | null;
  uploadingDrawing: boolean;
  uploadInputRef: React.RefObject<HTMLInputElement | null>;
  generalToleranceOptions: GeneralToleranceRuleOption[];
  generalTolerancesRaw: string[] | undefined;
  drawingDetailsOpen: boolean;
  setDrawingDetailsOpen: (v: boolean) => void;
  extractionModeLabel: string;
  runStatusLabel: string;
  extractionInProgress: boolean;
  extractionFailedMessage: string | null;
  missingMinMaxCount: number;
  showPreview: boolean;
  setShowPreview: (v: boolean) => void;
  leftPanePct: number;
  workspaceRef: React.RefObject<HTMLDivElement | null>;
  onSplitDragStart: () => void;
  rasterPreviewUrl: string;
  drawingSha256: string | null;
  genTolPickerRowId: number | null;
  genTolRuleId: GeneralToleranceRuleOption["id"] | "";
  setGenTolPickerRowId: React.Dispatch<React.SetStateAction<number | null>>;
  setGenTolRuleId: (id: GeneralToleranceRuleOption["id"] | "") => void;
  selectVersion: (id: number) => void;
  onNewVersion: () => void;
  onDrawingChange: (key: string) => void;
  onPageInput: (v: string) => void;
  onPageBlur: () => void;
  onUnitsChange: (v: string) => void;
  onUploadFile: (file: File) => void;
  onAutoPrefill: () => void;
  onAddRow: () => void;
  onSaveRows: () => void;
  onFinalize: () => void;
  onDownloadReportPdf: () => void;
  onSaveReportToAttachments: () => void;
  reportPdfBusy: boolean;
  onToggleLock: (row: DimensionalPlanRow) => void;
  onMoveRow: (idx: number, delta: -1 | 1) => void;
  onDeleteRow: (id: number) => void;
  onApplyGenTol: (row: DimensionalPlanRow) => void;
  updateLocalRow: (id: number, patch: Partial<DimensionalPlanRow>) => void;
  selectedAttachmentKeyForPreview: boolean;
  noPdfTooltip: boolean;
};

type RowUiProps = Pick<
  WorkspaceLayoutProps,
  | "isDraft"
  | "busy"
  | "extractionInProgress"
  | "generalToleranceOptions"
  | "genTolPickerRowId"
  | "genTolRuleId"
  | "rows"
  | "setGenTolPickerRowId"
  | "setGenTolRuleId"
  | "onApplyGenTol"
  | "onDeleteRow"
  | "onMoveRow"
  | "onToggleLock"
  | "updateLocalRow"
>;

function DimensionalMobileRowList(props: RowUiProps) {
  const {
    rows,
    isDraft,
    busy,
    extractionInProgress,
    generalToleranceOptions,
    genTolPickerRowId,
    genTolRuleId,
    setGenTolPickerRowId,
    setGenTolRuleId,
    onApplyGenTol,
    onDeleteRow,
    onMoveRow,
    onToggleLock,
    updateLocalRow,
  } = props;

  if (rows.length === 0) {
    return (
      <p className="px-3 py-10 text-center text-xs text-[#8a8a90]">No rows — use Auto pre-fill or Add row.</p>
    );
  }

  return (
    <ul className="divide-y divide-[#f0f0f2]">
      {rows.map((r, idx) => {
        const src = displayRowSource(r);
        const missing = rowMissingMinMax(r);
        return (
          <li key={r.id} className="px-3 py-3 space-y-2 bg-white">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-bold tabular-nums text-[#1c1c1e]">
                  Balloon #{r.ref}
                  {missing ? (
                    <span title="Missing min or max">
                      <AlertTriangle className="inline w-3 h-3 text-amber-600 ml-0.5" />
                    </span>
                  ) : null}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${SOURCE_BADGE[src]}`}>
                    {DIMENSIONAL_SOURCE_LABELS[src]}
                  </span>
                  <span
                    className={`inline-flex rounded-md border px-1.5 py-0.5 text-[9px] font-semibold capitalize ${CONFIDENCE_BADGE[r.confidence]}`}
                  >
                    {r.confidence}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={!isDraft || busy}
                onClick={() => onToggleLock(r)}
                className="shrink-0 p-1.5 rounded-lg border border-[#e8e8ea] disabled:opacity-40"
              >
                {r.locked ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Unlock className="w-3.5 h-3.5 text-[#c0c0c5]" />}
              </button>
            </div>

            <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#8a8a90]">Dimensions</label>
            {isDraft ? (
              <input
                value={r.dimensionText}
                disabled={busy}
                onChange={(e) => updateLocalRow(r.id, { dimensionText: e.target.value })}
                className="w-full rounded-lg border border-[#e8e8ea] px-2.5 py-2 text-xs"
              />
            ) : (
              <p className="text-xs font-medium text-[#1c1c1e]">{formatDimensionDisplayText(r.dimensionText)}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#8a8a90] mb-1">Min</label>
                {isDraft ? (
                  <input
                    value={r.minValue ?? ""}
                    disabled={busy}
                    onChange={(e) => updateLocalRow(r.id, { minValue: e.target.value || null })}
                    className="w-full rounded-lg border border-[#e8e8ea] px-2 py-2 text-xs tabular-nums"
                  />
                ) : (
                  <p className="text-xs tabular-nums">{formatDimensionalNumber(r.minValue)}</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#8a8a90] mb-1">Max</label>
                {isDraft ? (
                  <input
                    value={r.maxValue ?? ""}
                    disabled={busy}
                    onChange={(e) => updateLocalRow(r.id, { maxValue: e.target.value || null })}
                    className="w-full rounded-lg border border-[#e8e8ea] px-2 py-2 text-xs tabular-nums"
                  />
                ) : (
                  <p className="text-xs tabular-nums">{formatDimensionalNumber(r.maxValue)}</p>
                )}
              </div>
            </div>

            {isDraft ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 relative">
                <button
                  type="button"
                  disabled={busy || idx === 0}
                  onClick={() => onMoveRow(idx, -1)}
                  className="p-2 rounded-lg border border-[#e8e8ea] disabled:opacity-30"
                  aria-label="Move row up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy || idx === rows.length - 1}
                  onClick={() => onMoveRow(idx, 1)}
                  className="p-2 rounded-lg border border-[#e8e8ea] disabled:opacity-30"
                  aria-label="Move row down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                {generalToleranceOptions.length ? (
                  <div className="relative">
                    <button
                      type="button"
                      disabled={busy || extractionInProgress}
                      onClick={() => {
                        setGenTolPickerRowId((cur) => (cur === r.id ? null : r.id));
                        setGenTolRuleId(generalToleranceOptions[0]?.id ?? "");
                      }}
                      className="px-2 py-2 rounded-lg border border-amber-200 bg-amber-50 text-[10px] font-bold text-amber-900"
                    >
                      Gen tol
                    </button>
                    {genTolPickerRowId === r.id ? (
                      <DimensionalGenTolPopover
                        rules={generalToleranceOptions}
                        ruleId={genTolRuleId}
                        onRuleIdChange={setGenTolRuleId}
                        onCancel={() => setGenTolPickerRowId(null)}
                        onApply={() => onApplyGenTol(r)}
                      />
                    ) : null}
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDeleteRow(r.id)}
                  className="ml-auto p-2 rounded-lg border border-rose-200 text-rose-700"
                  aria-label="Delete row"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Side-by-side only on very wide viewports; typical laptops stack table then preview. */
const SPLIT_MIN_WIDTH = "(min-width: 1536px)";

export const JobDimensionalWorkspaceLayout: React.FC<WorkspaceLayoutProps> = (p) => {
  const isWideSplit = useMediaQuery(SPLIT_MIN_WIDTH);
  const useCompactRows = !isWideSplit;

  const statusChip = p.isDraft ? (
    <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
      Draft
    </span>
  ) : (
    <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
      Final
    </span>
  );

  return (
    <div className="w-full min-w-0 max-w-full">
      <div className="rounded-xl sm:rounded-2xl border border-[#e8e8ea] bg-white px-3 py-3 sm:px-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="space-y-2.5">
          <h3 className="sr-only">Balloon Drawing</h3>

          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
            <select
              aria-label="Drawing"
              title={p.noPdfTooltip ? "No PDF attachments on this job — upload a drawing PDF" : undefined}
              value={p.selectedAttachmentKey}
              disabled={!p.isDraft || p.busy}
              onChange={(e) => p.onDrawingChange(e.target.value)}
              className="min-w-0 w-full md:flex-1 rounded-xl border border-[#e8e8ea] bg-[#fafafa] px-2.5 py-2 md:py-1.5 text-xs text-[#1c1c1e] disabled:opacity-60"
            >
              <option value="">Drawing PDF…</option>
              {p.pdfDrawingAttachments.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={p.onNewVersion}
              disabled={p.busy || p.hasAnyDraft}
              className="shrink-0 w-full md:w-auto inline-flex items-center justify-center gap-1 rounded-xl bg-[#A00000] px-3 py-2 md:py-1.5 text-xs font-semibold text-white hover:bg-[#880000] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              New version
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!p.catalogItemId || p.uploadingDrawing || p.busy}
              title={!p.catalogItemId ? "Link a catalog item to upload" : "Upload PDF to item attachments"}
              onClick={() => p.uploadInputRef.current?.click()}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl border border-[#e8e8ea] px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-[#1c1c1e] hover:bg-[#f5f5f5] disabled:opacity-50"
            >
              {p.uploadingDrawing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Upload
            </button>
            <input
              ref={p.uploadInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) p.onUploadFile(f);
              }}
            />

            <input
              aria-label="Page"
              type="number"
              min={1}
              value={p.pageInput}
              disabled={!p.detail || !p.isDraft || p.busy}
              onChange={(e) => p.onPageInput(e.target.value)}
              onBlur={p.onPageBlur}
              className="w-16 rounded-xl border border-[#e8e8ea] px-2 py-2 sm:py-1.5 text-xs text-center tabular-nums"
            />

            <select
              aria-label="Units"
              value={p.detail?.units ?? ""}
              disabled={!p.detail || !p.isDraft || p.busy}
              onChange={(e) => p.onUnitsChange(e.target.value)}
              className="rounded-xl border border-[#e8e8ea] px-2 py-2 sm:py-1.5 text-xs font-semibold"
            >
              <option value="">Units…</option>
              <option value="IN">IN</option>
              <option value="MM">MM</option>
            </select>

            {p.summary?.versions?.length ? (
              <select
                aria-label="Version"
                value={p.selectedVersionId ?? ""}
                onChange={(e) => p.selectVersion(Number(e.target.value))}
                disabled={p.busy}
                className="min-w-0 flex-1 sm:flex-none rounded-xl border border-[#e8e8ea] px-2 py-2 sm:py-1.5 text-xs font-semibold"
              >
                {p.summary.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNo} {v.status === "draft" ? "Draft" : "Final"}
                  </option>
                ))}
              </select>
            ) : null}

            {statusChip}

            {p.drawingSha256 ? (
              <span className="text-[#8a8a90]" title={`SHA-256: ${p.drawingSha256}`}>
                <Info className="w-4 h-4" />
              </span>
            ) : null}
          </div>
        </div>

        {p.detail ? (
          <div className="mt-3 pt-3 border-t border-[#f0f0f2] space-y-2 xl:space-y-0 xl:flex xl:flex-wrap xl:items-center xl:gap-2">
            <div className="flex flex-wrap gap-2">
            {p.isDraft ? (
              <>
                <button
                  type="button"
                  onClick={p.onAutoPrefill}
                  disabled={p.busy || p.extractionInProgress || !p.selectedAttachmentKey}
                  className="inline-flex flex-1 min-[480px]:flex-none items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 md:py-1.5 text-xs font-semibold text-indigo-900 disabled:opacity-50"
                >
                  {p.extractionInProgress ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Auto pre-fill
                </button>
                <button
                  type="button"
                  onClick={p.onAddRow}
                  disabled={p.busy || p.extractionInProgress}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl border border-[#e8e8ea] px-3 py-2 sm:py-1.5 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add row
                </button>
                {p.rowsDirty ? (
                  <button type="button" onClick={p.onSaveRows} disabled={p.busy} className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl bg-[#1c1c1e] px-3 py-2 sm:py-1.5 text-xs font-semibold text-white">
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={p.onFinalize}
                  disabled={p.busy}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Finalize
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={p.busy || p.reportPdfBusy}
                  onClick={p.onDownloadReportPdf}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl border border-[#e8e8ea] px-3 py-2 sm:py-1.5 text-xs font-semibold text-[#1c1c1e] hover:bg-[#f5f5f5] disabled:opacity-50"
                >
                  {p.reportPdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download Inspection Reports
                </button>
                <button
                  type="button"
                  disabled={p.busy || p.reportPdfBusy || !p.catalogItemId}
                  title={!p.catalogItemId ? "Link a catalog item to attach the report" : "Save SI-QC-043 PDF to item attachments"}
                  onClick={p.onSaveReportToAttachments}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 sm:py-1.5 text-xs font-semibold text-indigo-900 disabled:opacity-50"
                >
                  {p.reportPdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save to job attachments
                </button>
              </>
            )}
            </div>

            <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            {p.runStatusLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f5] px-2.5 py-1 text-[11px] font-medium text-[#6b6b70] capitalize">
                {p.extractionInProgress ? <Loader2 className="w-3 h-3 animate-spin text-[#A00000]" /> : null}
                {p.runStatusLabel}
              </span>
            ) : null}

            {p.missingMinMaxCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 flex-1 sm:flex-none">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {p.missingMinMaxCount} row(s) missing min/max
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => p.setShowPreview(!p.showPreview)}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#e8e8ea] px-2.5 py-1.5 md:py-1 text-[11px] font-semibold text-[#6b6b70] w-full min-[520px]:w-auto"
            >
              {p.showPreview ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
              {p.showPreview ? "Hide preview" : "Show preview"}
            </button>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#8a8a90]">No inspection version yet — create a draft to begin.</p>
        )}
      </div>

      {p.detail ? (
        <div className="rounded-2xl border border-[#e8e8ea] bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => p.setDrawingDetailsOpen(!p.drawingDetailsOpen)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-xs font-semibold text-[#6b6b70] hover:bg-[#fafafa]"
          >
            {p.drawingDetailsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            Drawing details
          </button>
          {p.drawingDetailsOpen ? (
            <div className="px-4 pb-3 text-xs border-t border-[#f0f0f2] grid sm:grid-cols-3 gap-3 pt-3">
              <div>
                <span className="text-[#8a8a90]">Units</span>
                <p className="font-semibold text-[#1c1c1e]">{p.detail.units ?? "—"}</p>
              </div>
              <div>
                <span className="text-[#8a8a90]">Extraction mode</span>
                <p className="font-semibold text-[#1c1c1e]">{p.extractionModeLabel || "—"}</p>
              </div>
              <div>
                <span className="text-[#8a8a90]">Status</span>
                <p className="font-semibold text-[#1c1c1e] capitalize">{p.runStatusLabel || "—"}</p>
                {p.extractionFailedMessage ? (
                  <p className="text-[11px] text-rose-700 mt-0.5">{p.extractionFailedMessage}</p>
                ) : null}
              </div>
              <div className="sm:col-span-3">
                <span className="text-[#8a8a90]">General tolerances</span>
                {p.generalToleranceOptions.length ? (
                  <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
                    {p.generalToleranceOptions.map((o) => (
                      <li key={o.id}>
                        {o.label}: {o.value}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#8a8a90] mt-1">Run auto pre-fill to parse title block.</p>
                )}
                {p.generalTolerancesRaw?.length ? (
                  <details className="mt-2 text-[10px] text-[#8a8a90]">
                    <summary className="cursor-pointer font-semibold">Details</summary>
                    <ul className="mt-1 list-disc pl-4 max-h-28 overflow-y-auto">
                      {p.generalTolerancesRaw.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {p.detail ? (
        <div
          ref={p.workspaceRef}
          className={`flex min-h-0 ${
            p.showPreview ? "flex-col gap-3 2xl:flex-row 2xl:gap-0 2xl:min-h-[min(72vh,760px)]" : ""
          }`}
        >
          <div
            className="min-w-0 flex flex-col w-full 2xl:w-auto"
            style={p.showPreview && isWideSplit ? { flex: `0 0 ${p.leftPanePct}%`, minWidth: 0 } : undefined}
          >
            {!useCompactRows ? (
            <div className="rounded-xl sm:rounded-2xl border border-[#e8e8ea] bg-white overflow-hidden flex-1 min-w-0 w-full">
              <div className="overflow-x-auto max-w-full">
              <table className="w-full min-w-[44rem] text-xs">
                <thead className="sticky top-0 z-10 bg-[#fafafa] text-[10px] font-semibold uppercase tracking-wide text-[#8a8a90] border-b border-[#ebebeb]">
                  <tr>
                    <th className="w-10 px-2 py-2.5 text-left whitespace-nowrap">Balloon #</th>
                    <th className="min-w-[9rem] px-2 py-2.5 text-left">Dimensions</th>
                    <th className="w-[5.5rem] px-1 py-2.5 text-left whitespace-nowrap">Min</th>
                    <th className="w-[5.5rem] px-1 py-2.5 text-left whitespace-nowrap">Max</th>
                    <th className="w-[5.25rem] px-1 py-2.5 text-left whitespace-nowrap">Src</th>
                    <th className="w-[4.5rem] px-1 py-2.5 text-left whitespace-nowrap hidden xl:table-cell">Conf</th>
                    <th className="w-9 px-1 py-2.5 text-center"> </th>
                    {p.isDraft ? <th className="min-w-[7.5rem] px-1 py-2.5 text-right whitespace-nowrap"> </th> : null}
                  </tr>
                </thead>
                <tbody>
                  {p.rows.length === 0 ? (
                    <tr>
                      <td colSpan={p.isDraft ? 8 : 7} className="px-4 py-10 text-center text-[#8a8a90]">
                        No rows — use Auto pre-fill or Add row.
                      </td>
                    </tr>
                  ) : (
                    p.rows.map((r, idx) => {
                      const src = displayRowSource(r);
                      const missing = rowMissingMinMax(r);
                      return (
                        <tr
                          key={r.id}
                          className={`border-b border-[#f5f5f5] h-11 ${idx % 2 === 0 ? "bg-white" : "bg-[#fafafa]/80"} hover:bg-[#f0f4ff]/40`}
                        >
                          <td className="px-2 py-1.5 font-bold tabular-nums text-[#1c1c1e]">
                            {r.ref}
                            {missing ? (
                              <span title="Missing min or max">
                                <AlertTriangle className="inline w-3 h-3 text-amber-600 ml-0.5" />
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-1">
                            {p.isDraft ? (
                              <input
                                value={r.dimensionText}
                                disabled={p.busy}
                                onChange={(e) => p.updateLocalRow(r.id, { dimensionText: e.target.value })}
                                className="w-full rounded-lg border border-[#e8e8ea] px-2 py-1 text-xs"
                              />
                            ) : (
                              <span className="font-medium text-[#1c1c1e]">{formatDimensionDisplayText(r.dimensionText)}</span>
                            )}
                          </td>
                          <td className="px-1 py-1">
                            {p.isDraft ? (
                              <input
                                value={r.minValue ?? ""}
                                disabled={p.busy}
                                onChange={(e) => p.updateLocalRow(r.id, { minValue: e.target.value || null })}
                                className="w-full rounded-lg border border-[#e8e8ea] px-1 py-1 text-xs tabular-nums"
                              />
                            ) : (
                              <span className="tabular-nums">{formatDimensionalNumber(r.minValue)}</span>
                            )}
                          </td>
                          <td className="px-1 py-1">
                            {p.isDraft ? (
                              <input
                                value={r.maxValue ?? ""}
                                disabled={p.busy}
                                onChange={(e) => p.updateLocalRow(r.id, { maxValue: e.target.value || null })}
                                className="w-full rounded-lg border border-[#e8e8ea] px-1 py-1 text-xs tabular-nums"
                              />
                            ) : (
                              <span className="tabular-nums">{formatDimensionalNumber(r.maxValue)}</span>
                            )}
                          </td>
                          <td className="px-1 py-1">
                            <span className={`inline-flex rounded-md border px-1 py-0.5 text-[9px] font-semibold ${SOURCE_BADGE[src]}`}>
                              {DIMENSIONAL_SOURCE_LABELS[src]}
                            </span>
                          </td>
                          <td className="px-1 py-1 hidden xl:table-cell">
                            <span className={`inline-flex rounded-md border px-1 py-0.5 text-[9px] font-semibold capitalize ${CONFIDENCE_BADGE[r.confidence]}`}>
                              {r.confidence}
                            </span>
                          </td>
                          <td className="px-1 py-1 text-center">
                            <button
                              type="button"
                              disabled={!p.isDraft || p.busy}
                              onClick={() => p.onToggleLock(r)}
                              className="p-1 rounded-lg border border-[#e8e8ea] disabled:opacity-40"
                            >
                              {r.locked ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Unlock className="w-3.5 h-3.5 text-[#c0c0c5]" />}
                            </button>
                          </td>
                          {p.isDraft ? (
                            <td className="px-1 py-1 text-right relative">
                              <div className="inline-flex items-center gap-0.5">
                                <button type="button" disabled={p.busy || idx === 0} onClick={() => p.onMoveRow(idx, -1)} className="p-1 rounded border border-[#e8e8ea] disabled:opacity-30">
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button type="button" disabled={p.busy || idx === p.rows.length - 1} onClick={() => p.onMoveRow(idx, 1)} className="p-1 rounded border border-[#e8e8ea] disabled:opacity-30">
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {p.generalToleranceOptions.length ? (
                                  <div className="relative">
                                    <button
                                      type="button"
                                      disabled={p.busy || p.extractionInProgress}
                                      onClick={() => {
                                        p.setGenTolPickerRowId((cur) => (cur === r.id ? null : r.id));
                                        p.setGenTolRuleId(p.generalToleranceOptions[0]?.id ?? "");
                                      }}
                                      className="p-1 rounded border border-amber-200 bg-amber-50 text-[9px] font-bold text-amber-900"
                                    >
                                      T
                                    </button>
                                    {p.genTolPickerRowId === r.id ? (
                                      <DimensionalGenTolPopover
                                        rules={p.generalToleranceOptions}
                                        ruleId={p.genTolRuleId}
                                        onRuleIdChange={p.setGenTolRuleId}
                                        onCancel={() => p.setGenTolPickerRowId(null)}
                                        onApply={() => p.onApplyGenTol(r)}
                                      />
                                    ) : null}
                                  </div>
                                ) : null}
                                <button type="button" disabled={p.busy} onClick={() => p.onDeleteRow(r.id)} className="p-1 rounded border border-rose-200 text-rose-700">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
            </div>
            ) : (
            <div className="rounded-xl sm:rounded-2xl border border-[#e8e8ea] bg-white overflow-hidden flex-1 min-w-0 w-full max-h-[min(58vh,560px)] overflow-y-auto">
              <DimensionalMobileRowList
                rows={p.rows}
                isDraft={p.isDraft}
                busy={p.busy}
                extractionInProgress={p.extractionInProgress}
                generalToleranceOptions={p.generalToleranceOptions}
                genTolPickerRowId={p.genTolPickerRowId}
                genTolRuleId={p.genTolRuleId}
                setGenTolPickerRowId={p.setGenTolPickerRowId}
                setGenTolRuleId={p.setGenTolRuleId}
                onApplyGenTol={p.onApplyGenTol}
                onDeleteRow={p.onDeleteRow}
                onMoveRow={p.onMoveRow}
                onToggleLock={p.onToggleLock}
                updateLocalRow={p.updateLocalRow}
              />
            </div>
            )}
          </div>

          {p.showPreview ? (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                onMouseDown={p.onSplitDragStart}
                className="hidden 2xl:flex w-2 shrink-0 cursor-col-resize items-center justify-center text-[#d1d1d6] hover:bg-[#f5f5f5]"
              >
                <GripVertical className="w-3 h-3" />
              </div>
              <div className="flex-1 min-w-0 w-full min-h-[min(36vh,320px)] max-xl:max-h-[min(40vh,400px)] 2xl:min-h-0 2xl:max-h-none 2xl:max-w-[40%]">
                <DimensionalDrawingPreview
                  rasterUrl={p.rasterPreviewUrl}
                  page={Math.max(1, p.detail.drawingPage ?? 1)}
                  disabled={!p.selectedAttachmentKeyForPreview}
                  className="h-full min-h-[min(36vh,320px)] max-xl:max-h-[min(40vh,400px)] 2xl:min-h-[280px] 2xl:max-h-none"
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
