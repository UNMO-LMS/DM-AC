import { AlertTriangle } from "lucide-react";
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
    <div className="flex items-start gap-2.5 min-w-0">
      <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0 overflow-hidden">
        {preview ? (
          <AttachmentPreview
            path={preview}
            name={line.itemName}
            className="w-full h-full"
            thumbnailClassName="w-8 h-8 object-cover rounded-lg"
            showName={false}
            showHoverPreview
            compact
          />
        ) : (
          <span className="text-[10px] font-bold text-gray-400 uppercase">Img</span>
        )}
      </div>
      <div className="min-w-0">
        <p className="font-semibold text-[12.5px] leading-4 text-[#252833] break-words">{line.itemName}</p>
        {description ? (
          <p className="text-[11px] leading-[15px] text-[#737983] mt-0.5 line-clamp-2">{description}</p>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          <ProcurementBadge action={line.procurementAction} itemType={line.itemType} />
        {line.needsManualReview && (
          <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-[#FFF7E8] text-[10.5px] font-semibold text-[#9A4D16]">
            <AlertTriangle className="w-3 h-3" />
            Manual review · partial subcontract
          </span>
        )}
        </div>
      </div>
    </div>
  );
}
