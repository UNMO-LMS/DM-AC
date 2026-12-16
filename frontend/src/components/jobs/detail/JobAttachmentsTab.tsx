import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Star,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../../lib/api";
import { CadStepViewer } from "../../cad/CadStepViewer";
import { PdfBlobViewer } from "../../shared/PdfBlobViewer";
import { AuthenticatedImagePreview } from "../../shared/AuthenticatedImagePreview";
import { AuthenticatedThumb } from "../../shared/AuthenticatedThumb";
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import type { CadModel } from "../../../types/cad.types";

export type UnifiedAttSource =
  | "item_file"
  | "so_attachment"
  | "cad_model"
  | "dimensional_report";
export type UnifiedPreviewKind = "image" | "pdf" | "step" | "other";

export interface UnifiedJobAttachment {
  key: string;
  source: UnifiedAttSource;
  label: string;
  previewKind: UnifiedPreviewKind;
  url: string;
  thumbUrl?: string | null;
  id?: number;
  path?: string;
  isPrimary: boolean;
}

interface Props {
  jobId: number;
  catalogItemId?: number | null;
  salesOrderId?: number | null;
  salesOrderItemId?: number | null;
  /** When true, hide Set Primary (machinist) */
  readOnlyPrimary?: boolean;
}

export const JobAttachmentsTab: React.FC<Props> = ({
  jobId,
  catalogItemId,
  readOnlyPrimary = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [attachments, setAttachments] = useState<UnifiedJobAttachment[]>([]);
  const [primaryKey, setPrimaryKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [savingPrimary, setSavingPrimary] = useState(false);

  const load = useCallback(async () => {
    if (!jobId) {
      setAttachments([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/api/jobs/${jobId}/attachments`);
      const list = (res.data?.attachments || []) as UnifiedJobAttachment[];
      setAttachments(list);
      const pk = res.data?.primaryKey || list.find((a) => a.isPrimary)?.key || list[0]?.key || null;
      setPrimaryKey(pk);
      setPreviewKey(pk);
      setZoom(1);
    } catch {
      setAttachments([]);
      toast.error("Failed to load attachments");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeIndex = useMemo(() => {
    if (!attachments.length) return -1;
    const idx = attachments.findIndex((a) => a.key === previewKey);
    if (idx >= 0) return idx;
    const primaryIdx = attachments.findIndex((a) => a.key === primaryKey);
    return primaryIdx >= 0 ? primaryIdx : 0;
  }, [attachments, previewKey, primaryKey]);

  const active = activeIndex >= 0 ? attachments[activeIndex] : null;

  const selectAt = (index: number) => {
    const att = attachments[index];
    if (!att) return;
    setPreviewKey(att.key);
    setZoom(1);
  };

  const goPrev = () => {
    if (attachments.length < 2 || activeIndex < 0) return;
    selectAt((activeIndex - 1 + attachments.length) % attachments.length);
  };

  const goNext = () => {
    if (attachments.length < 2 || activeIndex < 0) return;
    selectAt((activeIndex + 1) % attachments.length);
  };

  const setPrimary = async (att: UnifiedJobAttachment) => {
    if (readOnlyPrimary) return;
    setSavingPrimary(true);
    try {
      const res = await api.patch(`/api/jobs/${jobId}/primary-attachment`, {
        source: att.source,
        id: att.id,
        path: att.path,
      });
      const list = (res.data?.attachments || []) as UnifiedJobAttachment[];
      setAttachments(list);
      const pk = res.data?.primaryKey || att.key;
      setPrimaryKey(pk);
      setPreviewKey(pk);
      toast.success("Primary attachment updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to set primary");
    } finally {
      setSavingPrimary(false);
    }
  };

  const downloadActive = () => {
    if (!active?.url) {
      toast.error("No file selected to download");
      return;
    }
    window.open(active.url.split("#")[0], "_blank", "noopener,noreferrer");
  };

  const cadModel: CadModel | null =
    active?.previewKind === "step" && catalogItemId && active.id
      ? {
          id: active.id,
          itemId: catalogItemId,
          fileName: active.label,
          rawUrl: active.url,
          thumbnailUrl: active.thumbUrl || null,
          fileSize: 0,
          uploadedAt: "",
          revision: null,
        }
      : null;

  const canSetPrimary =
    !readOnlyPrimary &&
    !!active &&
    active.key !== primaryKey &&
    active.source !== "dimensional_report";
  const showDocZoom = active?.previewKind === "pdf" || active?.previewKind === "image";
  const pageLabel =
    attachments.length > 0 && activeIndex >= 0
      ? `${activeIndex + 1} / ${attachments.length}`
      : `0 / ${attachments.length}`;

  const thumbSlots = useMemo(() => {
    // Show real attachments only — scroll the rail when there are many
    return attachments;
  }, [attachments]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  if (!attachments.length) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="job-att-title text-[17px] font-bold text-[#1c1c1e]">Attachments</h3>
          <p className="job-att-desc text-[13px] text-[#8a8a90] mt-0.5">
            Documents, drawings, and 3D models for this make line
          </p>
        </div>
        <div className="job-att-empty rounded-[16px] border-2 border-dashed border-[#e8e8ea] bg-[#fafafa] px-6 py-16 text-center">
          <div className="mx-auto w-14 h-14 rounded-[14px] bg-white border border-[#e8e8ea] flex items-center justify-center mb-4">
            <FileText className="w-7 h-7 text-[#d1d1d6]" />
          </div>
          <p className="text-[15px] font-semibold text-[#1c1c1e]">No attachments yet</p>
          <p className="text-[13px] text-[#8a8a90] mt-1.5 max-w-sm mx-auto">
            This make line has no documents, drawings, or 3D models linked from the catalog item.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h3 className="job-att-title text-[17px] font-bold text-[#1c1c1e]">Attachments</h3>
          <p className="job-att-desc text-[13px] text-[#8a8a90] mt-0.5">
            Documents, drawings, and 3D models for this make line
          </p>
        </div>
        {active ? (
          <div className="flex items-center gap-2 shrink-0">
            {showDocZoom && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                  className="h-8 w-8 rounded-[10px] border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5] inline-flex items-center justify-center"
                  title="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="min-w-[3.25rem] px-2 h-8 rounded-[10px] border border-[#e8e8ea] text-[11px] font-semibold text-[#6b6b70]"
                  title="Reset zoom"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
                  className="h-8 w-8 rounded-[10px] border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5] inline-flex items-center justify-center"
                  title="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            )}
            {canSetPrimary ? (
              <button
                type="button"
                disabled={savingPrimary}
                onClick={() => active && void setPrimary(active)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#A00000] text-white text-xs font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
              >
                {savingPrimary ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Star className="w-3.5 h-3.5" />}
                Set as Primary
              </button>
            ) : active.key === primaryKey ? (
              <span className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-[#fdecec] border border-[#f5c2c2] text-xs font-semibold text-[#A00000]">
                <Star className="w-3.5 h-3.5 fill-current" />
                Primary
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="job-att-box bg-white border border-[#e8e8ea] rounded-[16px] overflow-hidden">
        <div className="job-att-row flex flex-col sm:flex-row gap-3 p-3 sm:p-4 min-h-[420px]">
          {/* Main preview */}
          <div className="job-att-preview flex-1 min-w-0 rounded-[12px] border border-[#ebebeb] bg-[#f5f5f5] overflow-hidden min-h-[360px] h-[420px] sm:h-[520px] relative">
            {!active ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#8a8a90]">
                <FileText className="w-10 h-10 text-[#d1d1d6]" />
                <p className="text-[14px] font-medium text-[#6b6b70]">Select a file to preview</p>
              </div>
            ) : active.previewKind === "step" && cadModel && catalogItemId ? (
              <div className="h-full w-full">
                <CadStepViewer itemId={catalogItemId} model={cadModel} className="h-full" readOnly />
              </div>
            ) : active.previewKind === "pdf" ? (
              <div className="h-full w-full">
                <PdfBlobViewer
                  url={active.url.split("#")[0]}
                  title={active.label}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  className="h-full"
                />
              </div>
            ) : active.previewKind === "image" ? (
              <div className="h-full w-full">
                <AuthenticatedImagePreview
                  url={active.url}
                  title={active.label}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  className="h-full"
                />
              </div>
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                <FileText className="w-12 h-12 text-[#d1d1d6]" />
                <p className="font-semibold text-[#1c1c1e]">{active.label}</p>
                <a
                  href={active.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-[10px] bg-[#A00000] text-white text-xs font-semibold"
                >
                  Open file
                </a>
              </div>
            )}
        <div className="job-att-bar flex items-center justify-end gap-2">
<span className="job-att-file">{active?.label}</span>
          <div className="inline-flex items-center gap-1 rounded-[10px] border border-[#e8e8ea] bg-[#fafafa] px-1.5 py-1">
            <button
              type="button"
              onClick={goPrev}
              disabled={attachments.length < 2}
              className="h-7 w-7 rounded-lg text-[#6b6b70] hover:bg-white hover:text-[#1c1c1e] disabled:opacity-40 inline-flex items-center justify-center"
              title="Previous file"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="min-w-[3.5rem] text-center text-[12px] font-semibold text-[#6b6b70] tabular-nums">
              {pageLabel}
            </span>
            <button
              type="button"
              onClick={goNext}
              disabled={attachments.length < 2}
              className="h-7 w-7 rounded-lg text-[#6b6b70] hover:bg-white hover:text-[#1c1c1e] disabled:opacity-40 inline-flex items-center justify-center"
              title="Next file"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={downloadActive}
            disabled={!active}
            className="h-9 w-9 rounded-[10px] bg-[#3f3f46] text-white hover:bg-[#27272a] disabled:opacity-40 inline-flex items-center justify-center"
            title="Download / open file"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
          </div>

          {/* Thumbnail rail — only real files */}
          <div className="job-att-rail sm:w-[112px] shrink-0 flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto sm:overflow-x-hidden custom-scrollbar max-h-[420px] sm:max-h-[520px]">
            {thumbSlots.map((att) => {
              const selected = att.key === active?.key;
              const isPrimary = att.key === primaryKey;
              return (
                <button
                  key={att.key}
                  type="button"
                  onClick={() => {
                    setPreviewKey(att.key);
                    setZoom(1);
                  }}
                  className={`job-att-thumb ${selected ? "is-selected" : ""} relative w-[96px] sm:w-full aspect-[4/3] rounded-[10px] border overflow-hidden shrink-0 transition-all bg-white ${
                    selected
                      ? "border-[#A00000] ring-2 ring-[#A00000]/20"
                      : "border-[#e8e8ea] hover:border-[#cfcfd4]"
                  }`}
                  title={att.label}
                >
                  {att.previewKind === "pdf" ? (
                    <PdfThumbnail url={att.url} height={90} className="w-full h-full object-cover" />
                  ) : att.thumbUrl || att.previewKind === "image" ? (
                    <AuthenticatedThumb
                      url={att.thumbUrl || att.url}
                      alt={att.label}
                      className="w-full h-full object-contain bg-white"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#f5f5f5]">
                      <FileText className="w-6 h-6 text-[#a1a1aa]" />
                    </div>
                  )}
                  {isPrimary ? (
                    <span className="absolute top-1 right-1 bg-[#A00000] text-white rounded p-0.5 shadow-xs">
                      <Star className="w-2.5 h-2.5 fill-current" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>


      </div>

      {active ? (
        <p className="job-att-meta text-[12px] text-[#8a8a90] truncate px-0.5">
          <span className="font-semibold text-[#1c1c1e]">{active.label}</span>
          <span className="uppercase tracking-wide"> · {active.previewKind}</span>
          {active.key === primaryKey ? " · Primary" : ""}
        </p>
      ) : null}
    </div>
  );
};
