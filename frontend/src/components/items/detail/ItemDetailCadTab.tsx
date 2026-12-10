import React, { useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { useCad } from "../../../hooks/useCad";
import { cadService } from "../../../api/cadService";
import type { CadModel } from "../../../types/cad.types";
import { CadViewerModal } from "../../cad/CadViewerModal";
import { CadStepUploadZone } from "../../cad/CadStepUploadZone";
import { CadModelGallery } from "../../cad/CadModelGallery";
import { STEP_ACCEPT, validateStepFile } from "../../../lib/cadUtils";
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
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-[#BF0B1B] animate-spin" />
        <span className="text-sm text-gray-500">Loading 3D models…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header — matches legacy item-detail sequence */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-[#1F192F]">3D Models</h3>
          <p className="text-sm text-gray-500 mt-1">
            Export from Fusion 360 as STEP (.stp). Upload multiple revisions — each appears as a gallery card.
          </p>
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            replaceModelRef.current = null;
            addInputRef.current?.click();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Add STEP
        </button>
      </div>

      {/* Upload zone (top, before gallery — same as legacy) */}
      <CadStepUploadZone uploading={uploading} onUpload={(file) => uploadStepFile(file)} />

      {/* Gallery grid */}
      <CadModelGallery
        models={models}
        onView={setViewerModel}
        onReplace={handleReplaceRequest}
        onDelete={handleDelete}
      />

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
    </div>
  );
};
