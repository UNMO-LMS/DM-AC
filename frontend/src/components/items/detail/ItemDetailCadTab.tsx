import React, { useEffect, useRef, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import { Box, ChevronLeft, ChevronRight, Download, Eye, Plus, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { Button, ConfigProvider, Spin } from "antd";
import { InventoryV2SectionCard } from "../../../pages/inventory-v2/components/InventoryV2SectionCard";
import { useFileDropzone } from "../../../hooks/useFileDropzone";
import { fetchAuthenticatedBlobUrl } from "../../../lib/fetchAuthenticatedBlob";
import { formatItemDate } from "../../../lib/itemDetailUtils";
import { AuthenticatedThumb } from "../../shared/AuthenticatedThumb";
import toast from "react-hot-toast";
import { useCad } from "../../../hooks/useCad";
import { cadService } from "../../../api/cadService";
import type { CadModel } from "../../../types/cad.types";
import { CadViewerModal } from "../../cad/CadViewerModal";
import { STEP_ACCEPT, formatCadBytes, validateStepFile } from "../../../lib/cadUtils";
import { generateAndUploadCadThumbnail } from "../../../lib/generateCadThumbnail";
import type { CatalogItem } from "../../../types/item.types";

interface Props {
  item: CatalogItem;
}

export const ItemDetailCadTab: React.FC<Props> = ({ item }) => {
  const { loading, models, refetch } = useCad(item.id);
  const [viewerModel, setViewerModel] = useState<CadModel | null>(null);
  const [uploading, setUploading] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceModelRef = useRef<CadModel | null>(null);
  const thumbBackfillRef = useRef<Set<number>>(new Set());

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone((list) => {
    const file = Array.from(list)[0];
    if (file && !uploading) void uploadStepFile(file);
  });

  // Backfill gallery previews for STEP files that never got a thumbnail.
  useEffect(() => {
    let cancelled = false;
    const missing = models.filter((m) => m.rawUrl && !m.thumbnailUrl && !thumbBackfillRef.current.has(m.id));
    if (!missing.length) return;

    (async () => {
      let anySaved = false;
      for (const model of missing) {
        if (cancelled) break;
        thumbBackfillRef.current.add(model.id);
        const updated = await generateAndUploadCadThumbnail(item.id, model);
        if (updated) anySaved = true;
      }
      if (!cancelled && anySaved) await refetch({ silent: true });
    })();

    return () => {
      cancelled = true;
    };
  }, [item.id, models, refetch]);

  const uploadStepFile = async (file: File, replaceModel?: CadModel | null) => {
    const err = validateStepFile(file);
    if (err) {
      toast.error(err);
      return;
    }

    setUploading(true);
    try {
      let uploaded: CadModel | undefined;
      if (replaceModel) {
        const res = await cadService.replaceItemModel(item.id, replaceModel.id, file);
        uploaded = res.cadModel;
        toast.success("STEP file replaced");
      } else {
        const res = await cadService.uploadItemModel(item.id, file);
        uploaded = res.cadModel;
        toast.success("STEP file added to gallery");
      }
      if (uploaded && !uploaded.thumbnailUrl) {
        await generateAndUploadCadThumbnail(item.id, uploaded);
      }
      await refetch({ silent: true });
      if (uploaded) setSelectedId(uploaded.id);
    } catch (uploadErr: any) {
      toast.error(uploadErr?.response?.data?.message || uploadErr?.message || "Could not upload STEP file");
    } finally {
      setUploading(false);
      replaceModelRef.current = null;
    }
  };

  const handleReplaceRequest = (model: CadModel) => {
    replaceModelRef.current = model;
    replaceInputRef.current?.click();
  };

  const handleDelete = async (model: CadModel) => {
    if (
      !window.confirm(
        "Delete this 3D model? The STEP file and thumbnail will be removed."
      )
    ) {
      return;
    }

    setUploading(true);
    try {
      await cadService.deleteItemModel(item.id, model.id);
      if (viewerModel?.id === model.id) setViewerModel(null);
      toast.success("3D model deleted");
      await refetch({ silent: true });
    } catch (deleteErr: any) {
      toast.error(deleteErr?.response?.data?.message || deleteErr?.message || "Could not delete model");
    } finally {
      setUploading(false);
    }
  };

  // Keep the open viewer mounted — never swap the whole tab for a loading spinner
  // while a modal is open (refetch used to set loading=true and remount the STEP parser).
  if (loading && !viewerModel) {
    return (
      <ItemTabSkeleton tab="cadmodel" />
    );
  }

  const activeIndex = Math.max(0, models.findIndex((m) => m.id === selectedId));
  const active: CadModel | undefined = models[activeIndex];
  const step = (by: number) =>
    setSelectedId(models[(activeIndex + by + models.length) % models.length]?.id ?? null);
  const add = () => {
    replaceModelRef.current = null;
    addInputRef.current?.click();
  };
  const download = async (model: CadModel) => {
    try {
      const { objectUrl, revoke } = await fetchAuthenticatedBlobUrl(model.rawUrl);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = model.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(revoke, 1000);
    } catch {
      toast.error("Could not download the file");
    }
  };
  const thumb = (model: CadModel) => {
    const icon = <Box className="w-8 h-8 text-gray-400" />;
    return model.thumbnailUrl ? (
      <AuthenticatedThumb key={model.thumbnailUrl} url={model.thumbnailUrl} alt={model.fileName} fallback={icon} />
    ) : (
      icon
    );
  };

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
      <InventoryV2SectionCard
        iconSrc=""
        plainHeader
        title={
          <span className="flex items-center gap-2">
            3D Models ({models.length})
            <span className="group relative inline-flex">
              <button
                type="button"
                aria-label="About 3D Models"
                aria-describedby="cad-info"
                className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
              >
                i
              </button>
              <span
                id="cad-info"
                role="tooltip"
                className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
              >
                STEP (.stp) files, for example exported from Fusion 360.
              </span>
            </span>
          </span>
        }
        bodyClassName="p-0"
      >
        <div
          className="relative p-4"
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          {dragOver && (
            <div className="absolute inset-2 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-[#A00000] bg-[#FDF2F2]/95 text-sm font-semibold text-[#A00000] pointer-events-none">
              Drop STEP file to upload
            </div>
          )}

          {!active ? (
            <button
              type="button"
              onClick={add}
              disabled={uploading}
              className="flex min-h-[330px] w-full flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#e2e4e8] bg-[#f3f5f7] px-6 text-center enabled:hover:border-[#A00000]"
            >
              {uploading ? <Spin /> : <UploadCloud size={32} className="text-[#A00000]" />}
              <span className="text-sm font-semibold text-[#1c1c1e]">
                {uploading ? "Uploading..." : "Drag & drop a STEP file here, or click to browse"}
              </span>
              <span className="text-xs text-[#85888d]">STEP or STP</span>
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button htmlType="button" disabled={uploading} icon={<RefreshCw className="w-4 h-4" />} onClick={() => handleReplaceRequest(active)}>
                  Replace
                </Button>
                <Button htmlType="button" danger disabled={uploading} title="Delete model" icon={<Trash2 className="w-4 h-4" />} onClick={() => void handleDelete(active)} />
                <Button htmlType="button" type="primary" loading={uploading} icon={<Plus className="w-4 h-4" />} onClick={add}>
                  Add STEP
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex h-[480px] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
                  <button
                    type="button"
                    onClick={() => setViewerModel(active)}
                    className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
                  >
                    {thumb(active)}
                    <span className="absolute bottom-3 inline-flex items-center gap-2 rounded-lg bg-[#A00000] px-4 py-2 text-sm font-semibold text-white">
                      <Eye className="w-4 h-4" /> Open 3D viewer
                    </span>
                  </button>
                  <div className="flex min-h-[36px] flex-none items-center gap-2 bg-black px-3 text-xs text-white">
                    <span className="min-w-0 flex-1 truncate" title={active.fileName}>{active.fileName}</span>
                    <button type="button" aria-label="Previous model" disabled={models.length < 2} onClick={() => step(-1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-40">
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="tabular-nums">{activeIndex + 1} / {models.length}</span>
                    <button type="button" aria-label="Next model" disabled={models.length < 2} onClick={() => step(1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-40">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <div className="flex flex-1 justify-end">
                      <button type="button" title="Download" aria-label="Download" onClick={() => void download(active)} className="rounded-md bg-[#555b63] px-2 py-1 hover:bg-[#6a717a]">
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 gap-3 overflow-x-auto custom-scrollbar sm:h-[480px] sm:w-[128px] sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto">
                  {models.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      title={m.fileName}
                      onClick={() => setSelectedId(m.id)}
                      className={`flex aspect-[4/3] w-[104px] shrink-0 items-center justify-center overflow-hidden rounded-lg border sm:w-full ${
                        i === activeIndex ? "border-[#A00000] bg-[#fff1f0]" : "border-[#f0f0f0] bg-white hover:border-[#d9d9d9]"
                      }`}
                    >
                      {thumb(m)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                {active.uploadedAt && <span>Date: {formatItemDate(active.uploadedAt)}</span>}
                {active.revision && <span>Revision: {active.revision}</span>}
                <span>Size: {formatCadBytes(active.fileSize)}</span>
              </div>
            </div>
          )}
        </div>
      </InventoryV2SectionCard>
      <input
        ref={addInputRef}
        type="file"
        accept={STEP_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadStepFile(file, replaceModelRef.current);
          e.currentTarget.value = "";
          replaceModelRef.current = null;
        }}
      />

      <input
        ref={replaceInputRef}
        type="file"
        accept={STEP_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const model = replaceModelRef.current;
          if (file && model) void uploadStepFile(file, model);
          e.currentTarget.value = "";
          replaceModelRef.current = null;
        }}
      />

      <CadViewerModal
        open={!!viewerModel}
        itemId={item.id}
        model={viewerModel}
        models={models}
        title={viewerModel ? `${item.itemName || "Item"} — 3D Model` : undefined}
        onClose={() => setViewerModel(null)}
        onSelectModel={setViewerModel}
        onChanged={() => {
          void refetch({ silent: true });
        }}
        onThumbnailSaved={(updated) => {
          // Update open model + gallery without remounting the viewer
          setViewerModel((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
        }}
      />
    </ConfigProvider>
  );
};
