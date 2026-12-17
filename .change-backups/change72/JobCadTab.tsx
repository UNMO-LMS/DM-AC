import React, { useEffect, useMemo, useState } from "react";
import { Box, Eye, Loader2, Upload } from "lucide-react";
import { jobService } from "../../../api/jobService";
import { CadViewerModal } from "../../cad/CadViewerModal";
import type { JobCadItemGroup } from "../../../types/job.types";
import type { CadModel } from "../../../types/cad.types";
import { CadStepViewer } from "../../cad/CadStepViewer";

const formatCadBytes = (bytes?: number) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

interface Props {
  jobId: number;
}

type FlatModel = CadModel & { itemName: string; itemCode: string };

export const JobCadTab: React.FC<Props> = ({ jobId }) => {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<JobCadItemGroup[]>([]);
  const [viewerModel, setViewerModel] = useState<FlatModel | null>(null);
  const [selectedModel, setSelectedModel] = useState<FlatModel | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await jobService.getCadModels(jobId);
        if (!cancelled) setGroups(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  const allModels = useMemo<FlatModel[]>(
    () =>
      groups.flatMap((g) =>
        (g.cadModels || []).map((m) => ({
          id: m.id,
          itemId: g.itemId,
          fileName: m.fileName || "CAD Model",
          rawUrl: m.rawUrl || `/api/items/${g.itemId}/cad-models/${m.id}/raw`,
          thumbnailUrl: m.thumbnailUrl,
          fileSize: m.fileSize,
          uploadedAt: m.uploadedAt,
          itemName: g.itemName,
          itemCode: g.itemCode,
        }))
      ),
    [groups]
  );

  useEffect(() => {
    if (!selectedModel && allModels.length) setSelectedModel(allModels[0]);
  }, [allModels, selectedModel]);

  const viewerSiblings = useMemo(() => {
    if (!viewerModel) return [];
    return allModels.filter((m) => m.itemId === viewerModel.itemId);
  }, [allModels, viewerModel]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  if (!allModels.length) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-[#1F192F]">3D Models</h3>
          <p className="text-sm text-gray-500 mt-1">Product design assets and CAD files</p>
        </div>
        <div className="border-2 border-dashed border-gray-200 rounded-2xl py-16 text-center bg-gray-50">
          <Box className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <p className="font-medium text-gray-600">No 3D model attached</p>
          <p className="text-sm text-gray-400 mt-1">Upload CAD files from the linked catalog item.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-[#1F192F]">3D Models</h3>
          <p className="text-sm text-gray-500 mt-1">Product design assets and CAD files — click a model to view</p>
        </div>

        {/* Rotating preview (selected model) */}
        {selectedModel && (
          <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{selectedModel.fileName}</p>
                <p className="text-xs text-gray-500 truncate">{selectedModel.itemName} · {selectedModel.itemCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewerModel(selectedModel)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Eye className="w-3.5 h-3.5" /> Open
              </button>
            </div>
            <CadStepViewer itemId={selectedModel.itemId} model={selectedModel} autoRotate className="h-[320px]" />
          </div>
        )}

        {/* File list */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {allModels.map((model) => {
            const thumb = model.thumbnailUrl;
            const active = selectedModel?.id === model.id && selectedModel?.itemId === model.itemId;
            return (
              <button
                key={`${model.itemId}-${model.id}`}
                type="button"
                onClick={() => setSelectedModel(model)}
                className={`group text-left flex items-center gap-4 p-4 bg-white border rounded-xl hover:border-[#A00000] hover:shadow-md transition-all cursor-pointer ${
                  active ? "border-[#A00000] bg-[#FFF7F7]" : "border-gray-100"
                }`}
              >
                <div className="w-16 h-16 rounded-lg bg-[#F3E8FF] flex items-center justify-center shrink-0 overflow-hidden">
                  {thumb ? (
                    <img src={thumb} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <Box className="w-6 h-6 text-[#7C3AED]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate group-hover:text-[#A00000]">
                    {model.fileName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {model.itemName} · {model.itemCode}
                  </p>
                  {model.fileSize != null && (
                    <p className="text-[11px] text-gray-400 mt-0.5">{formatCadBytes(model.fileSize)}</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-gray-400 flex items-center gap-1.5">
          <Upload className="w-3.5 h-3.5" />
          Manage 3D models from the Items catalog
        </p>
      </div>

      <CadViewerModal
        open={!!viewerModel}
        itemId={viewerModel?.itemId || 0}
        model={viewerModel}
        models={viewerSiblings}
        title={viewerModel ? `${viewerModel.itemName} — 3D Model` : undefined}
        readOnly
        onClose={() => setViewerModel(null)}
        onSelectModel={(m) => {
          const match = allModels.find((x) => x.id === m.id && x.itemId === m.itemId);
          if (match) setViewerModel(match);
        }}
      />
    </>
  );
};
