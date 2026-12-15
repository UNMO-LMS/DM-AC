import React from "react";
import { ExternalLink, X } from "lucide-react";
import {
  buildBomRoutingItemHref,
  isNonMakeCatalogItemType,
  resolveBomRoutingTargetTab,
} from "../../lib/salesOrderBomRoutingLink";

function plainMessage(raw: string): string {
  const text = String(raw || "").trim();
  if (!text) return "BOM and routing must be set up on this item before a job can be created.";
  return text.replace(/^Cannot create job:\s*/i, "").trim();
}

type Props = {
  itemTitle: string;
  apiMessage: string;
  catalogItemId: number;
  itemType?: string | null;
  missingStep?: "bom" | "routing" | null;
  onClose: () => void;
  embedded?: boolean;
};

export const SalesOrderBomRoutingMissingPanel: React.FC<Props> = ({
  itemTitle,
  apiMessage,
  catalogItemId,
  itemType,
  missingStep,
  onClose,
  embedded = false,
}) => {
  const label = itemTitle.trim() || "this item";
  const detail = plainMessage(apiMessage);
  const targetTab = resolveBomRoutingTargetTab(apiMessage, missingStep);
  const targetHref = buildBomRoutingItemHref(catalogItemId, apiMessage, missingStep);
  const actionLabel = targetTab === "routing" ? "Open Routing" : "Open BOM & routing";
  const nonMakeType = isNonMakeCatalogItemType(itemType);

  const openBom = () => {
    window.open(targetHref, "_blank", "noopener,noreferrer");
  };

  if (embedded) {
    return (
      <div
        className="so-add-line-jobs__fulfill"
        role="group"
        aria-label={`BOM and routing required for ${label}`}
      >
        <div className="so-add-line-jobs__fulfill-head">
          <div className="min-w-0">
            <p className="so-add-line-jobs__fulfill-title m-0">BOM or routing missing</p>
            <p className="so-add-line-jobs__fulfill-meta m-0">
              <span className="font-semibold text-gray-800">{label}</span> — {detail} Open the item
              master to add BOM and routing, then try <strong>Set up job</strong> again.
              {nonMakeType ? (
                <>
                  {" "}
                  This item is currently set to <strong>{itemType}</strong>; opening the link lets you switch it to <strong>Make Sell</strong> and configure BOM &amp; routing directly.
                </>
              ) : null}
            </p>
          </div>
          <button type="button" onClick={onClose} className="so-add-line-jobs__fulfill-close" aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="so-add-line-jobs__fulfill-actions">
          <button
            type="button"
            onClick={onClose}
            className="so-add-line-jobs__fulfill-btn so-add-line-jobs__fulfill-btn--ghost"
          >
            Close
          </button>
          <button
            type="button"
            onClick={openBom}
            className="so-add-line-jobs__fulfill-btn so-add-line-jobs__action-btn inline-flex items-center gap-1"
          >
            <ExternalLink className="w-3 h-3" aria-hidden />
            {actionLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4">
      <div className="so-inline-production-panel__header border-b border-gray-100">
        <h3 className="q-card-title-lg m-0">BOM or routing missing</h3>
        <button type="button" className="so-inline-form__close" onClick={onClose} aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="so-inline-production-panel__body">
        <p className="text-sm text-gray-700 m-0 leading-relaxed">
          <span className="font-semibold text-gray-900">{label}</span> — {detail}
          {nonMakeType ? (
            <>
              {" "}
              This item is currently set to <span className="font-semibold text-gray-900">{itemType}</span>; opening the link lets you switch it to <span className="font-semibold text-gray-900">Make Sell</span> and configure BOM &amp; routing directly.
            </>
          ) : null}
        </p>
      </div>
      <div className="so-inline-production-panel__footer">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          Close
        </button>
        <button
          type="button"
          onClick={openBom}
          className="px-5 py-2 rounded-xl bg-[#9e0b14] text-white text-xs font-bold hover:bg-[#8a0000] inline-flex items-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {actionLabel}
        </button>
      </div>
    </div>
  );
};