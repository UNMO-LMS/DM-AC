import React from "react";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { isImagePathNormalized, normalizeUploadPath } from "../../lib/itemDetailUtils";

type Props = {
  partNo?: string | null;
  partCoverPath?: string | null;
};

export const ContractPartNoCell: React.FC<Props> = ({ partNo, partCoverPath }) => {
  const trimmed = String(partNo || "").trim();
  if (!trimmed) {
    return <span className="text-gray-600 whitespace-nowrap">—</span>;
  }

  const coverPath = partCoverPath ? normalizeUploadPath(partCoverPath) : null;
  const treatAsPdf = Boolean(coverPath && !isImagePathNormalized(coverPath));

  return (
    <div className="flex items-center gap-2 min-w-0 max-w-[220px]">
      {coverPath ? (
        <AttachmentPreview
          path={coverPath}
          name={trimmed}
          showName={false}
          compact
          thumbnailClassName="w-8 h-8 rounded-lg border border-[#A00000] bg-[#F7F8FA]"
          showHoverPreview
          popupZoom
          interactive={false}
          treatAsPdf={treatAsPdf}
        />
      ) : (
        <div
          className="w-8 h-8 shrink-0 rounded-lg border border-[#A00000] bg-[#F7F8FA] flex items-center justify-center text-[10px] font-bold text-[#858585]"
          title={`No cover for ${trimmed}`}
          aria-hidden
        >
          {trimmed.slice(0, 2).toUpperCase()}
        </div>
      )}
      <span className="text-gray-600 whitespace-nowrap truncate" title={trimmed}>
        {trimmed}
      </span>
    </div>
  );
};