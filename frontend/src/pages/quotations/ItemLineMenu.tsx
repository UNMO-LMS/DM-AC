import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, FileText, MoreVertical, Upload } from "lucide-react";
import { AppAnchoredPanel } from "../../components/ui/anchored-select";
import type { QuotationItemPricingMode, QuotationLineItem } from "../../types/quotation.types";
import { inferPricingMode } from "../../types/quotation.types";
import { bomService } from "../../api/bomService";
import { quotationService } from "../../api/quotationService";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import { lineFilesForPanel } from "../../lib/lineDocuments";
import { freeIssueCostOptionsForLine } from "../../lib/freeIssueItemCost";
import { bomComponentDisplayName } from "../../lib/bomComponentDisplayName";
import { itemDetailHref } from "../../lib/itemDetailUtils";
import { HoverPopover } from "../../components/ui/HoverPopover";

const modeStyles: Record<string, string> = {
  subcon: "bg-purple-100 text-purple-700",
  manual: "bg-amber-100 text-amber-700",
  calculator: "bg-[#E7F4FC] text-[#3B82C4]",
};

const modeLabel: Record<string, string> = {
  subcon: "Subcontract",
  manual: "Manual",
  calculator: "Calculate",
};

const PRICING_MODE_OPTIONS: { value: QuotationItemPricingMode; label: string }[] = [
  { value: "calculator", label: "Calculate" },
  { value: "manual", label: "Manual" },
  { value: "subcon", label: "Subcontract" },
];

export function ItemModePill({
  item,
  editable = false,
  lockTitle,
  onModeChange,
}: {
  item: QuotationLineItem;
  editable?: boolean;
  lockTitle?: string;
  onModeChange?: (mode: QuotationItemPricingMode) => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const mode = inferPricingMode(item);
  const canChange = editable && Boolean(onModeChange);

  const pillClass = `inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
    modeStyles[mode] || modeStyles.calculator
  }`;

  if (!canChange) {
    return (
      <span className={pillClass} title={lockTitle}>
        {modeLabel[mode] || "Calculate"}
      </span>
    );
  }

  return (
    <div data-stop-row-select className="relative inline-flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Change item type"
        aria-expanded={open}
        title="Change item type"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${pillClass} cursor-pointer hover:brightness-[0.97] focus:outline-none focus:ring-2 focus:ring-[#3B82C4]/40`}
      >
        {modeLabel[mode] || "Calculate"}
        <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
      </button>

      <AppAnchoredPanel
        anchorRef={buttonRef}
        isOpen={open}
        onClose={() => setOpen(false)}
        minPanelWidth={176}
        panelRole="menu"
        className="!p-0 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
      >
        <div className="w-44">
          {PRICING_MODE_OPTIONS.map((opt) => {
            const active = mode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  if (!active) onModeChange?.(opt.value);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13px] font-semibold transition-colors hover:bg-gray-50 ${
                  active ? "text-[#A00000]" : "text-gray-800"
                }`}
              >
                {opt.label}
                {active ? <span className="text-[11px] font-bold text-gray-400">✓</span> : null}
              </button>
            );
          })}
        </div>
      </AppAnchoredPanel>
    </div>
  );
}

export function ItemAttachButton({
  item,
  readOnly = false,
  showMissingDocsAlert = false,
  onUpload,
  onSelect,
}: {
  item: QuotationLineItem;
  readOnly?: boolean;
  showMissingDocsAlert?: boolean;
  onUpload?: (item: QuotationLineItem, file: File) => void | Promise<void>;
  onSelect?: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mode = inferPricingMode(item);
  const attachedCount = lineFilesForPanel(item).length;
  const hasDoc = attachedCount > 0;
  const needsSupportingDoc = mode === "manual" && !hasDoc;
  const showDocAlert = showMissingDocsAlert && !hasDoc;

  if (readOnly && !hasDoc) return null;

  const openPicker = () => {
    if (readOnly) return;
    fileInputRef.current?.click();
  };

  return (
    <div data-stop-row-select className="inline-flex items-center gap-1.5">
      <input
        ref={fileInputRef}
        type="file"
        accept={TRANSACTION_ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onUpload?.(item, file);
        }}
      />
      {hasDoc ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.();
            }}
            title="View documents for this item"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#b7e4c7] bg-[#e8f8ee] px-3 py-1.5 text-[12px] font-semibold text-[#1b7f4a]"
          >
            <FileText className="h-3.5 w-3.5" />
            {attachedCount === 1 ? "1 Doc" : `${attachedCount} Docs`}
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect?.();
                openPicker();
              }}
              title="Attach another document"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 hover:border-[#b7e4c7] hover:text-[#1b7f4a]"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.();
            openPicker();
          }}
          title="Attach a document to this line item"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
            showDocAlert || needsSupportingDoc
              ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
              : "border-transparent bg-[#f3f4f6] text-gray-500 hover:bg-gray-200"
          } ${needsSupportingDoc ? "animate-pulse" : ""}`}
        >
          <Upload className="w-3 h-3" />
          Attach Doc
        </button>
      )}
    </div>
  );
}

export function ItemLineMenu({
  item,
}: {
  item: QuotationLineItem;
  readOnly?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fetchedItemRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [liveBom, setLiveBom] = useState<any[] | null>(null);
  const [liveRouting, setLiveRouting] = useState<any[] | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);

  const resolvedItemId =
    Number(
      item.itemId ??
      (item as any).item_id ??
      (item as any).catalog_item_id ??
      (item as any).item?.id ??
      0
    ) || null;

  const mode = inferPricingMode(item);
  const hasCatalog = Boolean(resolvedItemId);
  const bomMissing = hasCatalog && item.hasBom === false;
  const routingMissing = hasCatalog && item.hasRouting === false;
  const showAlert = bomMissing || routingMissing;
  const stockCount =
    item.available_stock != null
      ? Number(item.available_stock)
      : item.quantityOnHand != null
        ? Number(item.quantityOnHand)
        : null;

  const bomList =
    item.bomComponents && item.bomComponents.length > 0 ? item.bomComponents : liveBom;
  const routingList =
    item.routingOperations && item.routingOperations.length > 0
      ? item.routingOperations
      : liveRouting;
  const bomPending = (!bomList || bomList.length === 0) && (metaLoading || (Boolean(resolvedItemId) && liveBom === null));
  const routingPending =
    (!routingList || routingList.length === 0) &&
    (metaLoading || (Boolean(resolvedItemId) && liveRouting === null));

  useEffect(() => {
    if (!open || !resolvedItemId) return;
    const lineBom = item.bomComponents ?? [];
    const lineRouting = item.routingOperations ?? [];
    if (lineBom.length > 0 && lineRouting.length > 0) return;
    if (fetchedItemRef.current === resolvedItemId) return;

    let cancelled = false;
    setMetaLoading(true);
    (async () => {
      try {
        const [rows, cost] = await Promise.all([
          lineBom.length > 0
            ? Promise.resolve(lineBom)
            : bomService.getBom(resolvedItemId).catch(() => []),
          lineRouting.length > 0
            ? Promise.resolve(null)
            : quotationService
                .getItemCost(
                  resolvedItemId,
                  Math.max(1, Number(item.quantity) || 1),
                  freeIssueCostOptionsForLine(item)
                )
                .catch(() => null),
        ]);
        if (cancelled) return;
        fetchedItemRef.current = resolvedItemId;
        if (lineBom.length === 0) setLiveBom(Array.isArray(rows) ? rows : []);
        if (lineRouting.length === 0) {
          const ops = Array.isArray(cost?.routingOperations) ? cost.routingOperations : [];
          setLiveRouting(ops);
        }
      } catch {
        if (!cancelled) {
          fetchedItemRef.current = resolvedItemId;
          setLiveBom([]);
          setLiveRouting([]);
        }
      } finally {
        if (!cancelled) setMetaLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, resolvedItemId, item.quantity, item.bomComponents, item.routingOperations]);

  const lineAssemblyQty = Math.max(1, Math.round(Number(item.quantity) || 1));

  const bomHref = resolvedItemId
    ? itemDetailHref(resolvedItemId, {
        tab: "bom",
        ...(lineAssemblyQty > 0 ? { assemblyQty: String(lineAssemblyQty) } : {}),
      })
    : "";

  const routingHref = resolvedItemId
    ? itemDetailHref(resolvedItemId, { tab: "routing" })
    : "";

  const openBom = () => {
    setOpen(false);
    if (resolvedItemId && bomHref) {
      window.open(bomHref, "_blank", "noopener,noreferrer");
    }
  };

  const openRouting = () => {
    setOpen(false);
    if (resolvedItemId && routingHref) {
      window.open(routingHref, "_blank", "noopener,noreferrer");
    }
  };

  if (mode === "subcon") return null;

  return (
    <div data-stop-row-select className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={showAlert ? "Line details — BOM or routing is missing" : "Line details"}
        aria-expanded={open}
        title={showAlert ? "BOM or routing is missing" : "BOM, routing, and stock"}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="relative inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-900 transition-colors hover:bg-gray-100"
      >
        <MoreVertical className="h-5 w-5" strokeWidth={2.25} />
        {showAlert && (
          <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white">
            <AlertTriangle className="h-3.5 w-3.5 text-red-500" aria-hidden />
          </span>
        )}
      </button>

      <AppAnchoredPanel
        anchorRef={buttonRef}
        isOpen={open}
        onClose={() => setOpen(false)}
        minPanelWidth={248}
        panelRole="menu"
        ignoreOutsideSelector="[data-hover-popover-panel]"
        className="!p-0 w-[248px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
      >
        <div data-stop-row-select>
          <HoverPopover
            width={280}
            placement="right"
            trigger={
              <button
                type="button"
                onClick={openBom}
                className="flex w-full items-center gap-2.5 border-b border-gray-100 px-3.5 py-3 text-left text-[13px] font-semibold text-gray-900 transition-colors hover:bg-red-50"
              >
                {bomMissing && <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />}
                <span>BOM Components</span>
              </button>
            }
          >
            <div className="mb-2 inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
              BOM Components
            </div>
            <ul className="mb-3 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-4 text-[13px] text-gray-700">
              {bomList && bomList.length > 0 ? (
                bomList.map((c: any, i: number) => (
                  <li key={i}>{typeof c === "string" ? c : bomComponentDisplayName(c)}</li>
                ))
              ) : (
                <li className="list-none text-gray-400">{bomPending ? "Loading…" : "No components"}</li>
              )}
            </ul>
            {resolvedItemId && bomHref ? (
              <a
                href={bomHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  setTimeout(() => setOpen(false), 100);
                }}
                className="inline-block rounded-md bg-[#A00000] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#800000]"
              >
                View Details
              </a>
            ) : null}
          </HoverPopover>
          <HoverPopover
            width={280}
            placement="right"
            trigger={
              <button
                type="button"
                onClick={openRouting}
                className="flex w-full items-center gap-2.5 border-b border-gray-100 px-3.5 py-3 text-left text-[13px] font-semibold text-gray-900 transition-colors hover:bg-red-50"
              >
                {routingMissing && <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />}
                <span>Routing Operations</span>
              </button>
            }
          >
            <div className="mb-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              Routing Operations
            </div>
            <ul className="mb-3 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-4 text-[13px] text-gray-700">
              {routingList && routingList.length > 0 ? (
                routingList.map((r: any, i: number) => (
                  <li key={i}>
                    {r.operationName ||
                      r.displayName ||
                      r.name ||
                      r.operation_name ||
                      (typeof r === "string" ? r : `Operation ${i + 1}`)}
                  </li>
                ))
              ) : (
                <li className="list-none text-gray-400">{routingPending ? "Loading…" : "No operations"}</li>
              )}
            </ul>
            {resolvedItemId && routingHref ? (
              <a
                href={routingHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  setTimeout(() => setOpen(false), 100);
                }}
                className="inline-block rounded-md bg-[#A00000] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#800000]"
              >
                View Details
              </a>
            ) : null}
          </HoverPopover>
          <div className="px-3.5 py-3 text-[13px] font-semibold text-gray-900">
            {stockCount != null ? `${stockCount} Items In Stock` : "Stock not available"}
          </div>
        </div>
      </AppAnchoredPanel>
    </div>
  );
}
