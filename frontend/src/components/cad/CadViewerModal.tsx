import React, { useEffect, useRef, useState } from "react";
import { Download, Loader2, Trash2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { createPortal } from "react-dom";
import type { CadModel } from "../../types/cad.types";
import { cadService } from "../../api/cadService";
import { validateStepFile } from "../../lib/cadUtils";
import { CadStepViewer } from "./CadStepViewer";

interface Props {
  open: boolean;
  itemId: number;
  model: CadModel | null;
  models: CadModel[];
  title?: string;
  readOnly?: boolean;
  onClose: () => void;
  onChanged?: () => void;
  onSelectModel?: (model: CadModel) => void;
  /** Prefer this over onChanged for thumbnails — avoids remounting the STEP viewer */
  onThumbnailSaved?: (model: CadModel) => void;
}

export const CadViewerModal: React.FC<Props> = ({
  open,
  itemId,
  model,
  models,
  title,
  readOnly = false,
  onClose,
  onChanged,
  onSelectModel,
  onThumbnailSaved,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [activeModel, setActiveModel] = useState<CadModel | null>(model);

  useEffect(() => {
    // Sync from parent only when opening or switching to a different model id —
    // not when parent refreshes the same model (e.g. thumbnailUrl), which remounted the parser.
    if (open && model) {
      setActiveModel((prev) => {
        if (prev?.id === model.id) {
          return { ...prev, ...model, rawUrl: prev.rawUrl || model.rawUrl };
        }
        return model;
      });
    }
  }, [open, model?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !activeModel) return null;

  const selectModel = (m: CadModel) => {
    setActiveModel(m);
    onSelectModel?.(m);
  };

  const handleReplace = async (file: File) => {
    const err = validateStepFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    setBusy(true);
    try {
      await cadService.replaceItemModel(itemId, activeModel.id, file);
      toast.success("CAD model replaced");
      onChanged?.();
    } catch (replaceErr: any) {
      toast.error(replaceErr?.response?.data?.message || "Replace failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this 3D model? The STEP file and thumbnail will be removed.")) return;
    setBusy(true);
    try {
      await cadService.deleteItemModel(itemId, activeModel.id);
      toast.success("CAD model deleted");
      onChanged?.();
      onClose();
    } catch (deleteErr: any) {
      toast.error(deleteErr?.response?.data?.message || "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 p-3 sm:p-8 lg:px-28" onClick={onClose}>
      <div
        className="bg-white rounded-2xl w-full max-w-[1120px] h-[86vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-2.5 min-h-[57px] border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-gray-900 truncate">
              {title || `${activeModel.fileName} — 3D Model`}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5 truncate">{activeModel.fileName}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!readOnly && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold hover:bg-gray-50 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Replace
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </>
            )}
            <a
              href={activeModel.rawUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
            {busy && <Loader2 className="w-4 h-4 text-[#A00000] animate-spin" />}
            <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 min-h-0 lg:min-h-[420px] min-w-0 overflow-y-auto lg:overflow-hidden border-b lg:border-b-0 lg:border-r border-gray-200">
            <CadStepViewer
              key={activeModel.id}
              itemId={itemId}
              model={activeModel}
              className="h-full"
              readOnly={readOnly}
              enableMeasurementPanel
              onThumbnailSaved={(updated) => {
                setActiveModel((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
                onThumbnailSaved?.(updated);
                // Do NOT call onChanged here — gallery refetch was remounting the parser mid-view
              }}
            />
          </div>

          {models.length > 1 && (
            <aside className="w-full lg:w-56 shrink-0 overflow-y-auto p-3 bg-gray-50 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 px-1">Models</p>
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectModel(m)}
                  className={`w-full text-left p-3 rounded-xl border text-sm transition ${m.id === activeModel.id
                    ? "border-[#A00000] bg-[#FFF7F7]"
                    : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                >
                  <div className="font-semibold text-gray-900 truncate">{m.fileName}</div>
                  <div className="text-xs text-gray-500 mt-0.5">Model #{m.id}</div>
                </button>
              ))}
            </aside>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".step,.stp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleReplace(f);
            e.currentTarget.value = "";
          }}
        />
      </div>
    </div>,
    document.body
  );
};
