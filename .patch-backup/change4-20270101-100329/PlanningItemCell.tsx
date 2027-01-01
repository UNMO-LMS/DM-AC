import { AttachmentPreview } from "../shared/AttachmentPreview";
import { getItemPreviewSource } from "../../lib/itemDetailUtils";
import { resolveItemSecondaryDescription } from "../../lib/catalogItemDisplay";
import { ProcurementBadge } from "./PlanningTypeLegend";
import type { DemandLine } from "../../types/purchasePlanning.types";

export function PlanningItemCell({ line }: { line: DemandLine }) {
  const preview = getItemPreviewSource({ itemImage: line.itemImage });
  const description =
    line.itemSubtitle?.trim() ||
    resolveItemSecondaryDescription({
      itemName: line.itemName,
      itemSubtitle: line.itemSubtitle,
    });

  return (
    <div className="flex items-start gap-3 min-w-[220px]">
      <div className="w-11 h-11 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0 overflow-hidden">
        {preview ? (
          <AttachmentPreview
            path={preview}
            name={line.itemName}
            className="w-full h-full"
            thumbnailClassName="w-11 h-11 object-cover rounded-xl"
            showName={false}
            showHoverPreview
            compact
          />
        ) : (
          <span className="text-[10px] font-bold text-gray-400 uppercase">Img</span>
        )}
      </div>
      <div className="min-w-0">
        <p className="font-medium text-sm text-gray-900 leading-snug">{line.itemName}</p>
        {description ? (
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">{description}</p>
        ) : null}
        <ProcurementBadge action={line.procurementAction} itemType={line.itemType} />
        {line.needsManualReview && (
          <p className="text-[10px] text-amber-700 mt-1 font-medium">Manual review · partial subcontract</p>
        )}
      </div>
    </div>
  );
}
