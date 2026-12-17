import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../../lib/api";
import { showConfirmModal } from "../../ui/ConfirmModal";
import {
  jobDimensionalInspectionApi,
  type DimensionalDrawingAttachmentRef,
  type DimensionalExtractionRun,
  type DimensionalPlanRow,
  type DimensionalPlanSummaryResponse,
  type DimensionalVersionDetail,
} from "../../../api/jobDimensionalInspectionApi";
import { rowMissingMinMax } from "../../../lib/dimensionalDisplay";
import { isPdfUploadFile } from "../../../lib/itemUploadFormData";
import { DimensionalInspectionWorkspaceModal } from "./DimensionalInspectionWorkspaceModal";
import { BallooningWorkspace } from "./ballooning/BallooningWorkspace";
import type { BallooningTab } from "./ballooning/BallooningTabBar";
import { buildBallooningRunFeedMessages, extractionRunErrorMessage, isExtractionActive } from "./ballooning/ballooningRunFeedModel";
import { resolveBallooningWorkspaceMode } from "./ballooning/ballooningWorkspaceMode";
import { buildBallooningHistoryEntries } from "./ballooning/buildBallooningHistory";
import { buildDimensionalReportDisplayFilename } from "../../../lib/dimensionalReportNaming";
import type { BallooningQuickAction } from "./ballooning/ballooningTypes";
import {
  EXTRACTION_REPLACE_CANCEL,
  EXTRACTION_REPLACE_CONFIRM,
  EXTRACTION_REPLACE_MESSAGE,
  EXTRACTION_REPLACE_TITLE,
  shouldPromptExtractionReplace,
} from "./ballooning/ballooningAttachFlow";
import {
  isDraftExistsError,
  resolveQuietDraftFork,
  switchToExistingDraftIfConfirmed,
} from "./ballooning/ballooningEditFromFinal";
import { BallooningAttachSheet } from "./ballooning/BallooningAttachSheet";
import { requestPdfAttachPicker } from "./ballooning/ballooningAttachPicker";
import { filterJobPdfAttachments } from "./ballooning/ballooningJobPdfAttachments";
import { logBallooning, logBallooningWarn } from "./ballooning/ballooningDebug";
import { resolveNewDrawingAction } from "./ballooning/ballooningNewDrawing";
import type { UnifiedJobAttachment } from "./JobAttachmentsTab";
import { useExtractionRunPoll } from "../../../hooks/useExtractionRunPoll";
import {
  preservePrintedCircleSnapshot,
  renumberRowsInsertShift,
} from "../../../lib/balloonPlacement";

const MAX_PDF_BYTES = 25 * 1024 * 1024;

function normPath(p?: string | null): string {
  return (p || "").trim().replace(/\\/g, "/");
}

function attachmentToRef(att: UnifiedJobAttachment): DimensionalDrawingAttachmentRef {
  return {
    source: att.source as DimensionalDrawingAttachmentRef["source"],
    ...(att.id != null ? { id: att.id } : {}),
    ...(att.path ? { path: att.path } : {}),
  };
}

function findMatchingAttachmentKey(
  attachments: UnifiedJobAttachment[],
  ref: DimensionalDrawingAttachmentRef | null | undefined,
  drawingFilePath?: string | null
): string {
  if (!attachments.length) return "";
  if (ref) {
    const byRef = attachments.find((a) => {
      if (ref.source === "item_file" && a.source === "item_file" && ref.path && a.path) {
        return normPath(ref.path) === normPath(a.path);
      }
      if (ref.id != null && a.id != null && a.source === ref.source) {
        return Number(ref.id) === Number(a.id);
      }
      return false;
    });
    if (byRef) return byRef.key;
  }
  if (drawingFilePath) {
    const byPath = attachments.find((a) => a.path && normPath(a.path) === normPath(drawingFilePath));
    if (byPath) return byPath.key;
  }
  return "";
}

function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || e?.message || fallback;
}

function attachmentDisplayName(
  attachments: UnifiedJobAttachment[],
  attachmentKey: string,
  drawingFilePath: string | null | undefined
): string | null {
  const att = attachments.find((a) => a.key === attachmentKey);
  if (att?.label) return att.label;
  if (drawingFilePath) {
    const parts = drawingFilePath.split("/");
    return parts[parts.length - 1] || drawingFilePath;
  }
  return null;
}

function historySwitchLabel(
  fileName: string | null | undefined,
  kind: "draft" | "final",
  versionNo: number
): string {
  const base = fileName ?? (kind === "draft" ? `Draft v${versionNo}` : `Report v${versionNo}`);
  return base;
}

interface Props {
  jobId: number;
  jobLabel?: string;
  jobNumber?: string;
  itemCode?: string;
  catalogItemId?: number | null;
  onDirtyChange?: (dirty: boolean) => void;
  onRequestClose?: () => void;
}

export const JobDimensionalTab: React.FC<Props> = ({
  jobId,
  jobLabel,
  jobNumber,
  itemCode,
  catalogItemId,
  onDirtyChange,
  onRequestClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<DimensionalPlanSummaryResponse | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DimensionalVersionDetail | null>(null);
  const [rows, setRows] = useState<DimensionalPlanRow[]>([]);
  const [rowsDirty, setRowsDirty] = useState(false);
  const [editedRowIds, setEditedRowIds] = useState<Set<number>>(new Set());
  const [attachments, setAttachments] = useState<UnifiedJobAttachment[]>([]);
  const [activeExtractionRun, setActiveExtractionRun] = useState<DimensionalExtractionRun | null>(null);
  const [lastExtractionRun, setLastExtractionRun] = useState<DimensionalExtractionRun | null>(null);
  const [uploadingDrawing, setUploadingDrawing] = useState(false);
  const [reportPdfBusy, setReportPdfBusy] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<BallooningTab>("drawing");
  const [selectedBalloonRef, setSelectedBalloonRef] = useState<number | null>(null);
  const [sessionAttachFileName, setSessionAttachFileName] = useState<string | null>(null);
  const [switchedToLabel, setSwitchedToLabel] = useState<string | null>(null);
  const [feedRejectReason, setFeedRejectReason] = useState<string | null>(null);
  const [versionRowCounts, setVersionRowCounts] = useState<Record<number, number>>({});
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const rowsDirtyRef = useRef(rowsDirty);
  rowsDirtyRef.current = rowsDirty;

  useEffect(() => {
    onDirtyChange?.(rowsDirty);
  }, [rowsDirty, onDirtyChange]);

  useEffect(() => {
    if (!rowsDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [rowsDirty]);

  const jobPdfAttachments = useMemo(() => filterJobPdfAttachments(attachments), [attachments]);
  const pdfDrawingAttachments = jobPdfAttachments;

  const applyVersionDetail = useCallback((d: DimensionalVersionDetail) => {
    setDetail(d);
    setRows(d.rows || []);
    setRowsDirty(false);
    setEditedRowIds(new Set());
    setVersionRowCounts((prev) => ({ ...prev, [d.id]: d.rows?.length ?? 0 }));
  }, []);

  const syncExtractionRuns = useCallback(
    async (versionId: number) => {
      try {
        const runs = (await jobDimensionalInspectionApi.listExtractionRuns(jobId, versionId)).filter(
          (r): r is DimensionalExtractionRun => r != null && typeof r.id === "number"
        );
        const active = runs.find((r) => isExtractionActive(r)) ?? null;
        setActiveExtractionRun(active);
        setLastExtractionRun(runs[0] ?? null);
      } catch {
        setActiveExtractionRun(null);
        setLastExtractionRun(null);
      }
    },
    [jobId]
  );

  const refreshAll = useCallback(
    async (preferVersionId?: number | null) => {
      setLoading(true);
      try {
        const [sum, attRes] = await Promise.all([
          jobDimensionalInspectionApi.getSummary(jobId),
          api.get(`/api/jobs/${jobId}/attachments`).catch(() => ({ data: { attachments: [] } })),
        ]);
        setSummary(sum);
        setAttachments((attRes.data?.attachments || []) as UnifiedJobAttachment[]);

        const pickId =
          preferVersionId ??
          sum.draft?.id ??
          sum.finals[0]?.id ??
          sum.versions[0]?.id ??
          null;
        setSelectedVersionId(pickId);
        if (pickId) {
          const v = await jobDimensionalInspectionApi.getVersion(jobId, pickId);
          applyVersionDetail(v);
          await syncExtractionRuns(pickId);
        } else {
          setDetail(null);
          setRows([]);
          setRowsDirty(false);
          setEditedRowIds(new Set());
        }
      } catch (err) {
        toast.error(apiErrorMessage(err, "Failed to load dimensional inspection"));
      } finally {
        setLoading(false);
      }
    },
    [applyVersionDetail, jobId, syncExtractionRuns]
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const isDraft = detail?.status === "draft";
  const extractionInProgress = isExtractionActive(activeExtractionRun);

  const selectedAttachmentKey = useMemo(
    () =>
      findMatchingAttachmentKey(
        pdfDrawingAttachments,
        detail?.drawingAttachmentRef,
        detail?.drawingFilePath
      ),
    [pdfDrawingAttachments, detail?.drawingAttachmentRef, detail?.drawingFilePath]
  );

  const hasDrawing = Boolean(
    selectedAttachmentKey ||
      detail?.drawingFilePath ||
      detail?.drawingAttachmentRef?.source === "ballooning_upload"
  );

  const ensureDraftForEdit = useCallback(async (): Promise<DimensionalVersionDetail | null> => {
    if (detail?.status === "draft") return detail;
    if (!detail || detail.status !== "final") return null;
    const action = resolveQuietDraftFork({
      viewingStatus: detail.status,
      existingDraftId: summary?.draft?.id,
    });
    const loadExistingDraft = async (draftId: number) => {
      const v = await jobDimensionalInspectionApi.getVersion(jobId, draftId);
      applyVersionDetail(v);
      setSelectedVersionId(v.id);
      await syncExtractionRuns(v.id);
    };

    if (action === "switch_existing_draft" && summary?.draft?.id) {
      await switchToExistingDraftIfConfirmed(summary.draft.id, loadExistingDraft);
      return null;
    }
    if (action === "create_from_final") {
      try {
        const created = await jobDimensionalInspectionApi.createVersion(jobId, { fromVersionId: detail.id });
        const sum = await jobDimensionalInspectionApi.getSummary(jobId);
        setSummary(sum);
        applyVersionDetail(created);
        setSelectedVersionId(created.id);
        await syncExtractionRuns(created.id);
        return created;
      } catch (err) {
        if (isDraftExistsError(err)) {
          const sum = await jobDimensionalInspectionApi.getSummary(jobId);
          setSummary(sum);
          if (sum.draft?.id) {
            await switchToExistingDraftIfConfirmed(sum.draft.id, loadExistingDraft);
          }
        }
        return null;
      }
    }
    return null;
  }, [applyVersionDetail, detail, jobId, summary?.draft?.id, syncExtractionRuns]);

  const persistRowPayloads = async (
    nextRows: DimensionalPlanRow[],
    extraEditedIds?: Iterable<number>,
    forceManualIds?: Set<number>,
    opts?: { includeRefs?: boolean; silent?: boolean }
  ): Promise<boolean> => {
    const draft = detail?.status === "draft" ? detail : await ensureDraftForEdit();
    if (!draft || draft.status !== "draft") return false;
    const mergedEdited = new Set(editedRowIds);
    if (extraEditedIds) {
      for (const id of extraEditedIds) mergedEdited.add(id);
    }
    if (!opts?.silent) setBusy(true);
    try {
      const payload = nextRows.map((r, idx) => {
        const userEdited = mergedEdited.has(r.id) || (forceManualIds?.has(r.id) ?? false);
        return {
          id: r.id,
          ...(opts?.includeRefs ? { ref: r.ref } : {}),
          sortIndex: opts?.includeRefs ? r.sortIndex ?? idx : idx,
          dimensionText: r.dimensionText,
          minValue: r.minValue === "" ? null : r.minValue,
          maxValue: r.maxValue === "" ? null : r.maxValue,
          source: r.source,
          confidence: r.confidence,
          locked: r.locked,
          extractionMetaJson: r.extractionMetaJson ?? null,
          ...(userEdited ? { userEdited: true } : {}),
        };
      });
      const updated = await jobDimensionalInspectionApi.putRows(jobId, draft.id, payload);
      applyVersionDetail(updated);
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save rows"));
      return false;
    } finally {
      if (!opts?.silent) setBusy(false);
    }
  };

  const flushIfDirty = async (): Promise<boolean> => {
    if (!rowsDirtyRef.current) return true;
    return persistRowPayloads(rowsRef.current);
  };

  const selectVersion = async (versionId: number, switchLabel?: string | null) => {
    if (versionId === selectedVersionId) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    setSelectedVersionId(versionId);
    setActiveExtractionRun(null);
    setLastExtractionRun(null);
    setSessionAttachFileName(null);
    setSwitchedToLabel(switchLabel ?? null);
    setFeedRejectReason(null);
    setBusy(true);
    try {
      const v = await jobDimensionalInspectionApi.getVersion(jobId, versionId);
      applyVersionDetail(v);
      await syncExtractionRuns(versionId);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load version"));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectHistory = async (versionId: number) => {
    const fileNames: Record<number, string | null> = {};
    for (const v of summary?.versions ?? []) {
      fileNames[v.id] = attachmentDisplayName(
        attachments,
        findMatchingAttachmentKey(attachments, undefined, v.drawingFilePath),
        v.drawingFilePath
      );
    }
    const entry = buildBallooningHistoryEntries(summary, versionRowCounts, fileNames).find(
      (e) => e.id === versionId
    );
    const ver = summary?.versions.find((v) => v.id === versionId);
    const file =
      entry?.fileName ??
      attachmentDisplayName(attachments, findMatchingAttachmentKey(attachments, undefined, ver?.drawingFilePath ?? null), ver?.drawingFilePath);
    const kind = summary?.draft?.id === versionId ? "draft" : "final";
    const label = historySwitchLabel(file, kind, ver?.versionNo ?? versionId);
    await selectVersion(versionId, label);
  };

  const forkDraftFromFinal = async (fromFinalId: number): Promise<DimensionalVersionDetail | null> => {
    if (summary?.draft?.id) {
      await selectVersion(summary.draft.id, null);
      return detail?.status === "draft" ? detail : await jobDimensionalInspectionApi.getVersion(jobId, summary.draft.id);
    }
    setBusy(true);
    try {
      const created = await jobDimensionalInspectionApi.createVersion(jobId, { fromVersionId: fromFinalId });
      await refreshAll(created.id);
      return created;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not start a new draft"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openAttachForNewDrawing = useCallback((reason: string) => {
    logBallooning("attach_sheet_open", { jobId, reason });
    setAttachSheetOpen(true);
    if (reason === "new_drawing_on_draft") {
      toast(
        "Pick a PDF to use on this draft. History gets a new entry after you Download PDF (finalize).",
        { duration: 5000 }
      );
    }
  }, [jobId]);

  const handleAttachRequest = () => {
    if (extractionInProgress) {
      toast.error("Wait for extraction to finish before attaching a drawing.");
      return;
    }
    setAttachSheetOpen(true);
  };

  const triggerUploadNewPdf = () => {
    requestPdfAttachPicker({
      uploadInputRef,
      reason: "upload_new",
      jobId,
    });
  };

  const handleNewDrawing = async () => {
    const draftId = summary?.draft?.id ?? null;
    const action = resolveNewDrawingAction({
      extractionInProgress,
      draftId,
      viewingVersionId: detail?.id ?? selectedVersionId,
      viewingStatus: detail?.status,
    });
    logBallooning("new_drawing_click", {
      jobId,
      action,
      draftId,
      viewingVersionId: detail?.id ?? selectedVersionId,
      viewingStatus: detail?.status,
      busy,
      uploadingDrawing,
      catalogItemId: catalogItemId ?? null,
      hasDrawing,
    });

    if (extractionInProgress) {
      toast.error("Wait for extraction to finish before starting a new drawing.");
      return;
    }

    if (action === "attach_on_current_draft") {
      openAttachForNewDrawing("new_drawing_on_draft");
      return;
    }

    if (action === "switch_draft_then_attach") {
      const file = attachmentDisplayName(
        attachments,
        findMatchingAttachmentKey(attachments, undefined, detail?.drawingFilePath),
        detail?.drawingFilePath
      );
      const ver = summary?.versions?.find((v) => v.id === draftId);
      await selectVersion(
        draftId!,
        historySwitchLabel(file, "draft", ver?.versionNo ?? draftId!)
      );
      openAttachForNewDrawing("new_drawing_switch_to_draft");
      return;
    }

    setBusy(true);
    try {
      logBallooning("new_drawing_create_version_request", { jobId, drawingPage: 1 });
      const created = await jobDimensionalInspectionApi.createVersion(jobId, { drawingPage: 1 });
      logBallooning("new_drawing_create_version_ok", { jobId, versionId: created.id, versionNo: created.versionNo });
      const sum = await jobDimensionalInspectionApi.getSummary(jobId);
      setSummary(sum);
      await refreshAll(created.id);
      setSwitchedToLabel(historySwitchLabel(null, "draft", created.versionNo));
      setSessionAttachFileName(null);
      openAttachForNewDrawing("new_drawing_after_create");
    } catch (err) {
      logBallooningWarn("new_drawing_create_version_failed", {
        jobId,
        message: apiErrorMessage(err, "unknown"),
        draftExists: isDraftExistsError(err),
      });
      if (isDraftExistsError(err)) {
        const sum = await jobDimensionalInspectionApi.getSummary(jobId);
        setSummary(sum);
        if (sum.draft?.id) {
          const ver = sum.versions?.find((v) => v.id === sum.draft!.id);
          await selectVersion(sum.draft.id, historySwitchLabel(null, "draft", ver?.versionNo ?? sum.draft.id));
          openAttachForNewDrawing("new_drawing_draft_exists");
          return;
        }
      }
      toast.error(apiErrorMessage(err, "Could not create a new draft"));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAction = (action: BallooningQuickAction) => {
    if (action === "attach") void handleAttachRequest();
    else if (action === "rerun") void runAutoPrefillExtraction();
    else if (action === "download") handleDownloadClick();
    else if (action === "new_drawing") void handleNewDrawing();
  };

  const handlePdfRejected = (reason: string) => {
    setFeedRejectReason(reason);
  };

  const ensureWorkingDraft = async (): Promise<DimensionalVersionDetail | null> => {
    if (detail?.status === "draft") return detail;
    if (summary?.draft?.id) {
      const v = await jobDimensionalInspectionApi.getVersion(jobId, summary.draft.id);
      applyVersionDetail(v);
      setSelectedVersionId(v.id);
      await syncExtractionRuns(v.id);
      return v;
    }
    setBusy(true);
    try {
      const latestFinalId = summary?.finals?.[0]?.id;
      const primaryDrawing =
        pdfDrawingAttachments.find((a) => a.isPrimary) || pdfDrawingAttachments[0] || null;
      const created = await jobDimensionalInspectionApi.createVersion(jobId, {
        ...(latestFinalId ? { fromVersionId: latestFinalId } : {}),
        ...(!latestFinalId && primaryDrawing
          ? { drawingAttachmentRef: attachmentToRef(primaryDrawing) }
          : {}),
        drawingPage: 1,
      });
      await refreshAll(created.id);
      return created;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not open a draft workspace"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const startExtractionOnDraft = async (draftId: number) => {
    setBusy(true);
    try {
      const { runId, run } = await jobDimensionalInspectionApi.startExtract(jobId, draftId);
      if (!run || typeof run.id !== "number") {
        throw new Error("Extraction run response was invalid");
      }
      setActiveExtractionRun(run);
      setLastExtractionRun(run);
      if (run.status === "completed") {
        const v = await jobDimensionalInspectionApi.getVersion(jobId, draftId);
        applyVersionDetail(v);
      } else if (run.status === "failed") {
        toast.error(extractionRunErrorMessage(run) ?? "Extraction failed");
      } else if (runId) {
        /* feed shows progress */
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not start extraction"));
    } finally {
      setBusy(false);
    }
  };

  const runAutoPrefillExtraction = async () => {
    if (extractionInProgress) return;
    const draft = detail?.status === "draft" ? detail : await ensureWorkingDraft();
    if (!draft || draft.status !== "draft") return;
    if (!draft.drawingFilePath && !draft.drawingAttachmentRef) {
      toast.error("Select a PDF drawing before extraction.");
      return;
    }
    const saved = await flushIfDirty();
    if (!saved) return;
    const rowCount = rowsRef.current.length;
    const lockedCount = rowsRef.current.filter((r) => r.locked).length;
    if (shouldPromptExtractionReplace(rowCount)) {
      const lockedNote =
        lockedCount > 0 ? ` Locked rows (${lockedCount}) will be kept.` : "";
      showConfirmModal({
        title: EXTRACTION_REPLACE_TITLE,
        message: `${EXTRACTION_REPLACE_MESSAGE}${lockedNote}`,
        confirmText: EXTRACTION_REPLACE_CONFIRM,
        cancelText: EXTRACTION_REPLACE_CANCEL,
        type: "warning",
        onConfirm: () => {
          void startExtractionOnDraft(draft.id);
        },
      });
      return;
    }
    await startExtractionOnDraft(draft.id);
  };

  const handleExtractionCompleted = useCallback(
    async (run: DimensionalExtractionRun) => {
      setActiveExtractionRun(run);
      setLastExtractionRun(run);
      if (!detail?.id) return;
      const v = await jobDimensionalInspectionApi.getVersion(jobId, detail.id);
      applyVersionDetail(v);
    },
    [applyVersionDetail, detail?.id, jobId]
  );

  const handleExtractionFailed = useCallback((run: DimensionalExtractionRun) => {
    setActiveExtractionRun(run);
    setLastExtractionRun(run);
    toast.error(extractionRunErrorMessage(run) ?? "Extraction failed");
  }, []);

  useExtractionRunPoll({
    jobId,
    versionId: detail?.id ?? null,
    activeRun: activeExtractionRun,
    onUpdate: (run) => {
      setActiveExtractionRun(run);
      setLastExtractionRun(run);
    },
    onCompleted: (run) => {
      void handleExtractionCompleted(run);
    },
    onFailed: handleExtractionFailed,
  });

  const handlePatchUnits = async (unitsVal: string) => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    const units = unitsVal ? unitsVal : null;
    setBusy(true);
    try {
      const updated = await jobDimensionalInspectionApi.patchVersion(jobId, draft.id, { units });
      applyVersionDetail(updated);
      const sum = await jobDimensionalInspectionApi.getSummary(jobId);
      setSummary(sum);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update units"));
    } finally {
      setBusy(false);
    }
  };

  const updateLocalRow = (rowId: number, patch: Partial<DimensionalPlanRow>) => {
    void (async () => {
      const draft = await ensureDraftForEdit();
      if (!draft) return;
      setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
      setEditedRowIds((prev) => new Set(prev).add(rowId));
      setRowsDirty(true);
    })();
  };

  const handleMoveRow = async (index: number, delta: -1 | 1) => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const copy = [...rows];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    const renumbered = copy.map((r, idx) => ({ ...r, ref: idx + 1, sortIndex: idx }));
    await persistRowPayloads(renumbered, undefined, undefined, { includeRefs: true });
  };

  const handleRenumberRef = async (rowId: number, newRef: number) => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    try {
      const shifted = renumberRowsInsertShift(rows, rowId, newRef);
      const next = shifted.map((r) => {
        const meta = preservePrintedCircleSnapshot(
          (r.extractionMetaJson ?? {}) as Record<string, unknown>
        );
        return { ...r, extractionMetaJson: meta };
      });
      setSelectedBalloonRef(Math.max(1, Math.min(rows.length, Math.floor(newRef))));
      await persistRowPayloads(next, [rowId], new Set([rowId]), { includeRefs: true });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to renumber balloon"));
    }
  };

  const handleRowsLocalPatch = (next: DimensionalPlanRow[]) => {
    setRows(next);
    setRowsDirty(true);
  };

  const handlePersistBalloonMeta = async (nextRows: DimensionalPlanRow[]) => {
    // Meta-only save — keep existing refs (printed balloons may be non-contiguous until renumber).
    await persistRowPayloads(nextRows, nextRows.map((r) => r.id), undefined, { silent: true });
  };

  const handleAddBalloonAtPdf = async (pdfX: number, pdfY: number, pageNo: number) => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    setBusy(true);
    try {
      const meta: Record<string, unknown> = {
        page: pageNo,
        balloonGenerated: true,
        balloonCircle: { centerX: pdfX, centerY: pdfY, radius: 12 },
      };
      const updated = await jobDimensionalInspectionApi.postRow(jobId, draft.id, {
        dimensionText: "",
        minValue: null,
        maxValue: null,
        source: "manual",
        confidence: "manual",
        locked: true,
        userEdited: true,
        extractionMetaJson: meta,
      });
      applyVersionDetail(updated);
      const maxRef = Math.max(0, ...(updated.rows ?? []).map((r) => r.ref));
      setSelectedBalloonRef(maxRef || null);
      setWorkspaceTab("measurements");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to add balloon"));
    } finally {
      setBusy(false);
    }
  };

  const handleAddRow = async () => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    setBusy(true);
    try {
      const updated = await jobDimensionalInspectionApi.postRow(jobId, draft.id, {
        dimensionText: "",
        minValue: null,
        maxValue: null,
        source: "manual",
        confidence: "manual",
        locked: true,
        userEdited: true,
      });
      applyVersionDetail(updated);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to add row"));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRow = async (rowId: number) => {
    const draft = await ensureDraftForEdit();
    if (!draft) return;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return;
    }
    setBusy(true);
    try {
      const updated = await jobDimensionalInspectionApi.deleteRow(jobId, draft.id, rowId);
      applyVersionDetail(updated);
      setSelectedBalloonRef(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete row"));
    } finally {
      setBusy(false);
    }
  };

  const executeFinalize = async (): Promise<number | null> => {
    if (!detail || !isDraft) return selectedVersionId;
    if (rowsDirtyRef.current) {
      const saved = await flushIfDirty();
      if (!saved) return null;
    }
    if (!detail.units?.trim()) {
      toast.error("Choose units (MM or IN) before download.");
      return null;
    }
    setBusy(true);
    try {
      const finalized = await jobDimensionalInspectionApi.finalize(jobId, detail.id);
      const sum = await jobDimensionalInspectionApi.getSummary(jobId);
      setSummary(sum);
      setSelectedVersionId(finalized.id);
      await refreshAll(finalized.id);
      return finalized.id;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Cannot save permanent record"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const resolveDraftVersionIdForAttach = async (): Promise<number | null> => {
    if (detail?.status === "final") {
      const forked = await forkDraftFromFinal(detail.id);
      return forked?.id ?? null;
    }
    if (detail?.status === "draft") return detail.id;
    const draft = await ensureWorkingDraft();
    return draft?.id ?? null;
  };

  const runExtractionAfterAttach = async (draftVersionId: number) => {
    const fresh = await jobDimensionalInspectionApi.getVersion(jobId, draftVersionId);
    const rowCount = fresh.rows?.length ?? 0;
    if (rowCount === 0) {
      await startExtractionOnDraft(draftVersionId);
      return;
    }
    if (!shouldPromptExtractionReplace(rowCount)) return;
    const lockedCount = fresh.rows?.filter((r) => r.locked).length ?? 0;
    const lockedNote = lockedCount > 0 ? ` Locked rows (${lockedCount}) will be kept.` : "";
    showConfirmModal({
      title: EXTRACTION_REPLACE_TITLE,
      message: `${EXTRACTION_REPLACE_MESSAGE}${lockedNote}`,
      confirmText: EXTRACTION_REPLACE_CONFIRM,
      cancelText: EXTRACTION_REPLACE_CANCEL,
      type: "warning",
      onConfirm: () => {
        void startExtractionOnDraft(draftVersionId);
      },
    });
  };

  const bindDrawingToDraft = async (
    draftVersionId: number,
    ref: DimensionalDrawingAttachmentRef,
    displayName: string
  ) => {
    setBusy(true);
    try {
      const updated = await jobDimensionalInspectionApi.patchVersion(jobId, draftVersionId, {
        drawingAttachmentRef: ref,
      });
      if (selectedVersionId === draftVersionId) applyVersionDetail(updated);
      const sum = await jobDimensionalInspectionApi.getSummary(jobId);
      setSummary(sum);
      setSessionAttachFileName(displayName);
      setFeedRejectReason(null);
      await runExtractionAfterAttach(draftVersionId);
    } finally {
      setBusy(false);
    }
  };

  const handlePickJobFile = async (att: UnifiedJobAttachment) => {
    if (extractionInProgress) {
      toast.error("Wait for extraction to finish before attaching a drawing.");
      return;
    }
    const draftVersionId = await resolveDraftVersionIdForAttach();
    if (!draftVersionId) return;
    setUploadingDrawing(true);
    logBallooning("attach_from_job_file", { jobId, key: att.key, label: att.label });
    try {
      await bindDrawingToDraft(draftVersionId, attachmentToRef(att), att.label);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not use job file"));
    } finally {
      setUploadingDrawing(false);
    }
  };

  const handleUploadDrawing = async (file: File) => {
    logBallooning("upload_drawing_selected", {
      jobId,
      fileName: file.name,
      size: file.size,
      detailStatus: detail?.status,
      detailId: detail?.id,
    });
    if (!isPdfUploadFile(file)) {
      setFeedRejectReason("Only PDF drawings are allowed.");
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      toast.error("PDF must be 25 MB or smaller.");
      return;
    }

    const draftVersionId = await resolveDraftVersionIdForAttach();
    if (!draftVersionId) return;

    setUploadingDrawing(true);
    try {
      const uploaded = await jobDimensionalInspectionApi.uploadJobDrawing(jobId, file);
      await bindDrawingToDraft(
        draftVersionId,
        uploaded.drawingAttachmentRef,
        uploaded.fileName || file.name
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, "Upload failed"));
    } finally {
      setUploadingDrawing(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  };

  const reportPdfFilename = useMemo(() => {
    const ver = summary?.versions?.find((v) => v.id === (detail?.id ?? selectedVersionId));
    if (ver?.reportDisplayName) return ver.reportDisplayName;
    const vNo = detail?.versionNo ?? ver?.versionNo ?? 1;
    return buildDimensionalReportDisplayFilename({
      jobNumber: jobNumber || jobLabel || String(jobId),
      itemCode: itemCode || "Item",
      versionNo: vNo,
      finalizedAt: detail?.finalizedAt ?? ver?.finalizedAt,
      pdfGeneratedAt: detail?.pdfGeneratedAt ?? ver?.pdfGeneratedAt,
    });
  }, [
    detail?.finalizedAt,
    detail?.id,
    detail?.pdfGeneratedAt,
    detail?.versionNo,
    itemCode,
    jobId,
    jobLabel,
    jobNumber,
    selectedVersionId,
    summary?.versions,
  ]);

  const handleDownloadReportPdf = async (versionId: number) => {
    setReportPdfBusy(true);
    try {
      await jobDimensionalInspectionApi.downloadPdf(jobId, versionId, reportPdfFilename);
      toast.success("Report downloaded");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not generate report PDF"));
    } finally {
      setReportPdfBusy(false);
    }
  };

  const handleDownloadClick = () => {
    if (!detail) return;
    if (!isDraft) {
      if (selectedVersionId) void handleDownloadReportPdf(selectedVersionId);
      return;
    }
    const missing = rows.filter(rowMissingMinMax).length;
    const permanent =
      "Download saves a permanent quality record. This version is finalized and cannot be edited until you start a new draft.";
    const message = missing > 0 ? `${missing} row(s) have no min/max. ${permanent}` : permanent;
    if (!detail.units?.trim()) {
      toast.error("Choose units (MM or IN) before download.");
      return;
    }
    showConfirmModal({
      title: "Download PDF?",
      message,
      confirmText: "Download",
      cancelText: "Cancel",
      type: "warning",
      onConfirm: () => {
        void (async () => {
          const finalId = await executeFinalize();
          if (finalId) await handleDownloadReportPdf(finalId);
        })();
      },
    });
  };

  const handleWorkspaceClose = () => {
    if (!onRequestClose) return;
    if (rowsDirtyRef.current) {
      showConfirmModal({
        title: "Unsaved ballooning edits",
        message: "Close the workspace and discard unsaved grid changes?",
        confirmText: "Discard & close",
        cancelText: "Stay",
        type: "warning",
        onConfirm: onRequestClose,
      });
      return;
    }
    onRequestClose();
  };

  const rasterPreviewUrl = useMemo(() => {
    if (!detail?.id) return "";
    const page = Math.max(1, detail.drawingPage ?? 1);
    return jobDimensionalInspectionApi.rasterUrl(jobId, detail.id, page);
  }, [detail?.drawingPage, detail?.id, jobId]);

  const attachmentFileNames = useMemo(() => {
    const map: Record<number, string | null> = {};
    for (const v of summary?.versions ?? []) {
      map[v.id] = attachmentDisplayName(
        attachments,
        findMatchingAttachmentKey(attachments, undefined, v.drawingFilePath),
        v.drawingFilePath
      );
    }
    return map;
  }, [attachments, summary?.versions]);

  const rowCountsForHistory = useMemo(() => {
    const counts = { ...versionRowCounts };
    if (detail?.id) counts[detail.id] = rows.length;
    return counts;
  }, [detail?.id, rows.length, versionRowCounts]);

  const historyEntries = useMemo(
    () => buildBallooningHistoryEntries(summary, rowCountsForHistory, attachmentFileNames),
    [attachmentFileNames, rowCountsForHistory, summary]
  );

  const displayFileName =
    sessionAttachFileName ??
    attachmentDisplayName(attachments, selectedAttachmentKey, detail?.drawingFilePath);

  const workspaceMode = resolveBallooningWorkspaceMode({
    isDraft,
    hasDrawing,
    extractionInProgress,
    lastRunFailed:
      !extractionInProgress &&
      lastExtractionRun?.status === "failed" &&
      (activeExtractionRun == null || activeExtractionRun.status === "failed"),
    viewingHistoryFinal: !isDraft,
  });

  const feedMessages = useMemo(
    () =>
      buildBallooningRunFeedMessages({
        attachedFileName: sessionAttachFileName,
        activeRun: activeExtractionRun,
        lastRun: lastExtractionRun,
        rows,
        switchedToLabel,
        rejectReason: feedRejectReason,
        hasDrawing,
        extractionComplete: lastExtractionRun?.status === "completed",
      }),
    [
      activeExtractionRun,
      feedRejectReason,
      hasDrawing,
      lastExtractionRun?.status,
      lastExtractionRun,
      rows,
      sessionAttachFileName,
      switchedToLabel,
    ]
  );

  const canDownload =
    (isDraft &&
      workspaceMode !== "running" &&
      workspaceMode !== "empty" &&
      rows.length > 0 &&
      !extractionInProgress) ||
    (!isDraft && rows.length > 0);

  const workspaceBody = loading ? (
    <div className="flex items-center justify-center gap-2 py-24 text-sm text-[#6b6b70]">
      <Loader2 className="h-5 w-5 animate-spin text-[#A00000]" />
      Loading…
    </div>
  ) : (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col" data-testid="job-dimensional-tab">
      <BallooningWorkspace
        jobId={jobId}
        versionId={detail?.id ?? selectedVersionId}
        jobLabel={jobLabel}
        mode={workspaceMode}
        isDraft={isDraft}
        tab={workspaceTab}
        onTab={setWorkspaceTab}
        historyEntries={historyEntries}
        selectedVersionId={selectedVersionId}
        onSelectHistory={(id) => void handleSelectHistory(id)}
        feedMessages={feedMessages}
        canDownload={canDownload}
        onRetryExtraction={() => void runAutoPrefillExtraction()}
        onAttachRequest={() => void handleAttachRequest()}
        onQuickAction={handleQuickAction}
        onPdfRejected={handlePdfRejected}
        retryBusy={busy || extractionInProgress}
        uploadInputRef={uploadInputRef}
        onUploadFile={(f) => void handleUploadDrawing(f)}
        onNewDrawing={() => void handleNewDrawing()}
        attachBusy={uploadingDrawing}
        fileName={displayFileName}
        units={detail?.units?.toUpperCase() === "IN" ? "IN" : "MM"}
        onUnitsChange={(v) => void handlePatchUnits(v)}
        onDownload={handleDownloadClick}
        downloadBusy={reportPdfBusy}
        busy={busy}
        hasDrawing={hasDrawing}
        rasterUrl={rasterPreviewUrl}
        page={Math.max(1, detail?.drawingPage ?? 1)}
        rows={rows}
        extractionInProgress={extractionInProgress}
        onAddRow={() => void handleAddRow()}
        onDeleteRow={(id) => void handleDeleteRow(id)}
        onMoveRow={(i, d) => void handleMoveRow(i, d)}
        onRenumberRef={(id, n) => void handleRenumberRef(id, n)}
        updateLocalRow={updateLocalRow}
        selectedBalloonRef={selectedBalloonRef}
        onSelectBalloonRef={(ref) => {
          setSelectedBalloonRef(ref);
          setWorkspaceTab("measurements");
        }}
        onRowsLocalPatch={handleRowsLocalPatch}
        onPersistBalloonMeta={(next) => void handlePersistBalloonMeta(next)}
        onAddBalloonAtPdf={(x, y, p) => void handleAddBalloonAtPdf(x, y, p)}
      />
    </div>
  );

  return (
  <>
    <DimensionalInspectionWorkspaceModal
      open
      title={jobLabel ? `Ballooning · ${jobLabel}` : "Ballooning"}
      onClose={handleWorkspaceClose}
    >
      {workspaceBody}
    </DimensionalInspectionWorkspaceModal>
    <BallooningAttachSheet
      open={attachSheetOpen}
      busy={uploadingDrawing || busy || extractionInProgress}
      jobPdfFiles={jobPdfAttachments}
      onClose={() => setAttachSheetOpen(false)}
      onUploadNew={triggerUploadNewPdf}
      onPickJobFile={(att) => void handlePickJobFile(att)}
    />
  </>
  );
};
