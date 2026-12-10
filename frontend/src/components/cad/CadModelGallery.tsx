import React, { useState } from "react";
import { Box } from "lucide-react";
import type { CadModel } from "../../types/cad.types";
import { formatCadBytes } from "../../lib/cadUtils";
import { formatItemDate } from "../../lib/itemDetailUtils";

interface Props {
  models: CadModel[];
  onView: (model: CadModel) => void;
  onReplace: (model: CadModel) => void;
  onDelete: (model: CadModel) => void;
}

function CadThumb({ model }: { model: CadModel }) {
  const [broken, setBroken] = useState(false);

  if (!model.thumbnailUrl || broken) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gray-100">
        <Box className="w-10 h-10 text-gray-400" />
      </div>
    );
  }

  return (
    <img
      src={model.thumbnailUrl}
      alt=""
      loading="lazy"
      className="w-full h-full object-contain bg-gray-50"
      onError={() => setBroken(true)}
    />
  );
}

export const CadModelGallery: React.FC<Props> = ({ models, onView, onReplace, onDelete }) => {
  if (!models.length) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-500">
        No STEP files yet. Upload a model from Fusion 360 above.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {models.map((model) => {
        const dateStr = model.uploadedAt ? formatItemDate(model.uploadedAt) : "—";
        const rev = model.revision ? ` · ${model.revision}` : "";

        return (
          <div
            key={model.id}
            className="group rounded-xl border border-gray-200 bg-white overflow-hidden hover:border-[#A00000] hover:shadow-sm transition cursor-pointer"
            onClick={() => onView(model)}
          >
            <div className="aspect-[4/3] bg-gray-100 overflow-hidden">
              <CadThumb model={model} />
            </div>
            <div className="p-4">
              <div className="font-semibold text-sm text-gray-900 truncate">{model.fileName}</div>
              <div className="text-xs text-gray-500 mt-1 leading-relaxed">
                {dateStr}
                {rev}
                <br />
                {formatCadBytes(model.fileSize)}
              </div>
              <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => onView(model)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000]"
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => onReplace(model)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000]"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(model)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
