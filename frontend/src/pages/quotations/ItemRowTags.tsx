import React, { useRef } from "react";
import { AlertTriangle, FileText, Upload } from "lucide-react";
import { HoverPopover } from "../../components/ui/HoverPopover";
import type { QuotationLineItem } from "../../types/quotation.types";
import { bomComponentDisplayName } from "../../lib/bomComponentDisplayName";
import { inferPricingMode } from "../../types/quotation.types";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import { itemDetailHref, quotationLineHasSupportingDocument } from "../../lib/itemDetailUtils";

const tagBase =
  "inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide cursor-default whitespace-nowrap shadow-2xs";

const docHref = (path: string) => (path.startsWith("/") ? path : `/${path}`);

const fileLabel = (path: string) => {
  const name = path.split("/").pop() || "Document";
  return name.length > 22 ? `${name.slice(0, 18)}…` : name;
};

/** Renders per-line mode (Calculator / Manual / Sub-Contract) plus BOM / Routing.
 *  Mode comes from the line itself — not from the add-form tab. */
export const ItemRowTags: React.FC<{
  item: QuotationLineItem;
  onRequestAttachment?: (item: QuotationLineItem) => void;
  /** Upload a supporting document directly onto this line (no edit-form round-trip). */
  onUploadAttachment?: (item: QuotationLineItem, file: File) => void | Promise<void>;
  allVendors?: { id: number; name: string }[];
  readOnly?: boolean;
  showMissingDocsAlert?: boolean;
}> = ({
  item,
  onRequestAttachment,
  onUploadAttachment,
  allVendors,
  readOnly = false,
  showMissingDocsAlert = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mode = inferPricingMode(item);
  const isSubcon = mode === "subcon";
  const hasDoc = Boolean(item.subcontract_document) || quotationLineHasSupportingDocument(item);
  const needsSupportingDoc = mode === "manual" && !hasDoc;
  const isDocMissing = !hasDoc;
  const showDocAlert = showMissingDocsAlert && isDocMissing;

  const modeTag =
    mode === "manual" ? (
      <span className={`${tagBase} bg-violet-50/90 text-violet-800 border border-violet-200/80`}>
        Manual
        {!(Number(item.price) > 0) && (
          <span title="Price must be greater than zero" className="ml-1 inline-flex">
            <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
          </span>
        )}
      </span>
    ) : mode === "subcon" ? (
      <span className={`${tagBase} bg-purple-50/90 text-purple-800 border border-purple-200/80`}>
        Sub-Contract
      </span>
    ) : (
      <span className={`${tagBase} bg-sky-50/90 text-sky-800 border border-sky-200/80`}>
        Calculator
      </span>
    );

  const vendorName = allVendors?.find((v) => v.id === item.vendor_id)?.name;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (onUploadAttachment) {
      await onUploadAttachment(item, file);
    } else if (onRequestAttachment) {
      onRequestAttachment(item);
    }
  };

  const attachmentControls = readOnly ? (
    item.subcontract_document ? (
      <div className="inline-flex items-center gap-1">
        <a
          href={docHref(item.subcontract_document)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={item.subcontract_document.split("/").pop() || "Open supporting document"}
          className={`${tagBase} bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer gap-1`}
        >
          <FileText className="w-3 h-3" />
          View Doc · {fileLabel(item.subcontract_document)}
        </a>
      </div>
    ) : null
  ) : (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept={TRANSACTION_ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={handleFileSelect}
      />
      {item.subcontract_document ? (
        <div className="inline-flex items-center gap-1">
          <a
            href={docHref(item.subcontract_document)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={item.subcontract_document.split("/").pop() || "Open supporting document"}
            className={`${tagBase} bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer gap-1`}
          >
            <FileText className="w-3 h-3" />
            View Doc · {fileLabel(item.subcontract_document)}
          </a>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            title="Change supporting document"
            className={`${tagBase} bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200 cursor-pointer p-1`}
          >
            <Upload className="w-3 h-3" />
          </button>
        </div>
      ) : (
        <div className="inline-flex flex-col items-start gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            title="Attach supporting document (e.g. quote, spec sheet) to this line item"
            className={`${tagBase} ${
              showDocAlert
                ? "bg-rose-50 text-rose-700 border border-rose-300"
                : needsSupportingDoc
                ? "bg-rose-600 text-white border border-rose-700 hover:bg-rose-700 animate-pulse shadow-sm"
                : "bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200"
            } cursor-pointer gap-1.5`}
          >
            <Upload className="w-3 h-3" />
            {needsSupportingDoc ? "⚠ Attach supporting doc" : "Attach doc"}
          </button>
          {showDocAlert && (
            <span className="text-[11px] font-semibold text-red-500 flex items-center gap-1 mt-0.5">
              <AlertTriangle className="w-3 h-3 text-red-500" />
              Missing field
            </span>
          )}
        </div>
      )}
    </>
  );

  const freeIssueCoverQty = Math.max(
    0,
    Number(item.quantity || 0) - Number(item.reserve_qty || 0)
  );
  const freeIssueReceived =
    !!item.free_issue && Number(item.received_qty || 0) >= Math.max(1, freeIssueCoverQty || Number(item.quantity || 0));

  const freeIssueTag = item.free_issue ? (
    <span
      className={`${tagBase} ${freeIssueReceived
        ? "bg-emerald-50/90 text-emerald-800 border border-emerald-200/80"
        : "bg-rose-50/90 text-rose-800 border border-rose-200/80"
        }`}
    >
      {freeIssueReceived
        ? "Free Issue (Received)"
        : `Free Issue${item.free_issue_eta ? ` (ETA: ${item.free_issue_eta})` : ""}`}
    </span>
  ) : null;

  const stockBadge =
    item.available_stock != null ? (
      <span
        className={`${tagBase} ${item.available_stock > 0
          ? "bg-emerald-50/90 text-emerald-800 border border-emerald-200/80 font-extrabold"
          : "bg-gray-50/80 text-gray-500 border border-gray-200/80 font-semibold"
          }`}
        title="Available uncommitted warehouse stock (Physical On-Hand - Reserved)"
      >
        {item.available_stock > 0 ? `${item.available_stock} Available in Warehouse` : "0 Available in Stock"}
      </span>
    ) : null;

  if (isSubcon) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {modeTag}
        {stockBadge}
        {vendorName && (
          <span className={`${tagBase} bg-purple-50 text-purple-700 border border-purple-200`}>
            Vendor: {vendorName}
          </span>
        )}
        {attachmentControls}
        {freeIssueTag}
      </div>
    );
  }

  if (!item.itemId) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {modeTag}
        {stockBadge}
        {attachmentControls}
        {freeIssueTag}
      </div>
    );
  }

  const catalogItemId = Number(
    item.itemId ??
    (item as any).item_id ??
    (item as any).catalog_item_id ??
    (item as any).item?.id ??
    0
  ) || null;

  const bomMissing = !item.hasBom;
  const routingMissing = !item.hasRouting;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {modeTag}
      {stockBadge}
      {attachmentControls}
      {freeIssueTag}

      <HoverPopover
        trigger={
          <span
            className={`${tagBase} ${bomMissing
              ? "bg-amber-50 text-amber-800 border border-amber-300 animate-pulse"
              : "bg-indigo-50/90 text-indigo-800 border border-indigo-200/80"
              }`}
          >
            {bomMissing ? "⚠ BOM Components" : "BOM Components"}
          </span>
        }
      >
        <div className="font-bold text-sm text-gray-900 mb-2">BOM Components</div>
        <ul className="list-disc list-inside text-[13px] text-gray-700 mb-3 space-y-0.5 max-h-48 overflow-y-auto">
          {item.bomComponents && item.bomComponents.length > 0 ? (
            item.bomComponents.map((c: any, i: number) => (
              <li key={i}>
                {typeof c === "string" ? c : bomComponentDisplayName(c)}
              </li>
            ))
          ) : (
            <li className="list-none text-gray-400">No components</li>
          )}
        </ul>
        <div className="flex gap-2">
          {catalogItemId && (
            <a
              href={itemDetailHref(catalogItemId, { tab: "bom" })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-white bg-[#A00000] hover:bg-[#800000] rounded-md px-3 py-1.5 transition-colors"
            >
              View Details
            </a>
          )}
        </div>
      </HoverPopover>

      <HoverPopover
        trigger={
          <span
            className={`${tagBase} ${routingMissing
              ? "bg-amber-50 text-amber-800 border border-amber-300 animate-pulse"
              : "bg-emerald-50/90 text-emerald-800 border border-emerald-200/80"
              }`}
          >
            {routingMissing ? "⚠ Routing Operations" : "Routing Operations"}
          </span>
        }
      >
        <div className="font-bold text-sm text-gray-900 mb-2">Routing Operations</div>
        <ul className="list-disc list-inside text-[13px] text-gray-700 mb-3 space-y-0.5 max-h-48 overflow-y-auto">
          {item.routingOperations && item.routingOperations.length > 0 ? (
            item.routingOperations.map((r: any, i: number) => (
              <li key={i}>
                {r.operationName || r.displayName || r.name || r.operation_name || (typeof r === "string" ? r : `Operation ${i + 1}`)}
              </li>
            ))
          ) : (
            <li className="list-none text-gray-400">No operations</li>
          )}
        </ul>
        {catalogItemId && (
          <a
            href={itemDetailHref(catalogItemId, { tab: "routing" })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-xs font-semibold text-white bg-[#A00000] hover:bg-[#800000] rounded-md px-3 py-1.5 transition-colors"
          >
            View Details
          </a>
        )}
      </HoverPopover>
    </div>
  );
};

export function getManualItemsMissingDocs(items: QuotationLineItem[]): QuotationLineItem[] {
  return items.filter((i) => inferPricingMode(i) === "manual" && !quotationLineHasSupportingDocument(i));
}

export function getManualItemsMissingPrice(items: QuotationLineItem[]): QuotationLineItem[] {
  return items.filter((i) => inferPricingMode(i) === "manual" && !(Number(i.price) > 0));
}

/** Free-issue lines that have BOM options but no selected customer-supplied components. */
export function getFreeIssueItemsMissingBomSelection(
  items: QuotationLineItem[]
): QuotationLineItem[] {
  return items.filter((i) => {
    if (!i.free_issue) return false;
    try {
      const raw = i.free_issue_components;
      if (raw == null || raw === "") return true;
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return !Array.isArray(parsed) || parsed.length === 0;
    } catch {
      return true;
    }
  });
}

export function getItemsMissingLeadTime(items: QuotationLineItem[]): QuotationLineItem[] {
  return items.filter((i) => !String(i.lead_time || i.leadTime || "").trim());
}

export function quotationLineMissingSubconVendor(item: QuotationLineItem): boolean {
  const mode = inferPricingMode(item);
  if (mode !== "subcon" && !item.is_subcontracted) return false;
  const vid = Number(item.vendor_id);
  return !Number.isFinite(vid) || vid <= 0;
}

export function getSubconItemsMissingVendor(
  items: QuotationLineItem[],
  opts?: { onlyWonLines?: boolean }
): QuotationLineItem[] {
  return items.filter((i) => {
    if (opts?.onlyWonLines && i.isWon === false) return false;
    return quotationLineMissingSubconVendor(i);
  });
}

export function getSubcontractItemsMissingDocs(items: QuotationLineItem[]): QuotationLineItem[] {
  return items.filter((i) => i.is_subcontracted && !i.subcontract_document);
}
