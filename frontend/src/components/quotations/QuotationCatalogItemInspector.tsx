import { isPromotedTemporaryLine } from "../../lib/promotedTemporaryLine";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { QuotationDesignContext } from "./design/designContext";
import { QuotationTextField } from "./design/QuotationTextField";
import { QTextArea } from "./design/QField";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  restrictInternalNoteInput,
} from "../../lib/internalNoteLimits";
import "./inspectorNoteCount.css";
import { AlertTriangle, ExternalLink } from "lucide-react";
import type { QuotationLineItem } from "../../types/quotation.types";
import { quotationService } from "../../api/quotationService";
import { api } from "../../lib/api";
import {
  formatMoney,
  getCurrencySymbol,
  lineFieldsFromItemCost,
  roundMoney,
  syncCalculatorLineTotals,
} from "../../lib/quotationMath";
import { freeIssueCostOptionsForLine, parseFreeIssueComponentIds } from "../../lib/freeIssueItemCost";
import { bomService } from "../../api/bomService";
import { FreeIssueBomSelector } from "./FreeIssueBomSelector";
import {
  isManualQuotationLine,
  isSubcontractQuotationLine,
  isTemporaryQuotationCanvasLine,
  quotationLineSupportsBomRouting,
} from "../../lib/quotationCatalogLine";
import { focusQuotationFieldControl } from "./quotationFieldUtils";
import { itemDetailHref } from "../../lib/itemDetailUtils";
import { QuotationItemAttachmentsField } from "./QuotationItemAttachmentsField";
import type { LineDocumentFile } from "../../lib/lineDocuments";
import { vendorService } from "../../api/vendorService";
import { SubcontractVendorSummary } from "./SubcontractVendorSummary";
import { QuotationItemPriceBreakPanel } from "./QuotationItemPriceBreakPanel";
import { InspectorCloseButton } from "./InspectorCloseButton";
import { InspectorOpenItemLink } from "./InspectorOpenItemLink";
import { ManualItemBadgeLabel } from "./ManualItemBadgeLabel";
import {
  resolvePriceBreakAmounts,
} from "../../lib/quotationMath";
import {
  getVendorDisplayName,
  type VendorOption,
} from "../shared/SearchableVendorSelect";
import { quotationLineCatalogCostFrozen } from "../../lib/quotationLineCatalogCost";

type Props = {
  item: QuotationLineItem;
  allowPriceBreaks?: boolean;
  currencyCode?: string;
  quotationStatus?: string;
  useMaterialFormulaPricing?: boolean;
  readOnly?: boolean;
  /** Keep Internal Item Note editable even when the rest of the inspector is read-only (locked quotations). */
  allowNotesWhenReadOnly?: boolean;
  onClose: () => void;
  onUpdateItem: (patch: Partial<QuotationLineItem>) => void;
  onOpenPriceBreaks?: () => void;
  onOpenBomRouting?: () => void;
  /** Subcontract vendor locked after quotation is linked to a sales order. */
  subconVendorLocked?: boolean;
  /** Rendered after Item Details (e.g. sales order deliverable timeline). */
  afterItemDetailsSlot?: React.ReactNode;
  /** Sales order production job label (e.g. Job #524). */
  linkedJobLabel?: string | null;
  attachmentsAnchorId?: string;
  attachmentsRequired?: boolean;
  attachmentsRequiredHint?: string | null;
  attachmentsUploading?: boolean;
  onLineDocumentUpload?: (fileList: FileList | File[]) => void | Promise<void>;
  onLineDocumentRemove?: (index: number) => void;
};

function InspectorToggle({
  label,
  on,
  onChange,
  disabled,
}: {
  label: string;
  on: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="q-insp-toggle">
      <span className="q-insp-toggle__label">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={`q-insp-toggle__track ${on ? "q-insp-toggle__track--on" : ""}`}
      >
        <span className="q-insp-toggle__knob" />
      </button>
    </div>
  );
}

function DetailTile({ label, value }: { label: string; value: string; truncate?: boolean }) {
  const id = `q-insp-${React.useId()}`;
  const required = label.endsWith(" *");
  return (
    <QuotationTextField
      id={id}
      label={required ? label.slice(0, -2) : label}
      required={required}
      value={value || "\u2014"}
      locked
    />
  );
}
function ViewPerUnitToggle({
  on,
  onChange,
  disabled,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="q-insp-view-per-unit">
      <span className="q-insp-view-per-unit__label">View per Unit</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={`q-insp-toggle__track q-insp-toggle__track--compact ${on ? "q-insp-toggle__track--on" : ""}`}
      >
        <span className="q-insp-toggle__knob q-insp-toggle__knob--compact" />
      </button>
    </div>
  );
}

function InventoryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="q-insp-inv-stat">
      <span className="q-insp-inv-stat__label">{label}</span>
      <span className="q-insp-inv-stat__value">{value}</span>
    </div>
  );
}

function CostStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="q-insp-cost-stat">
      <span className="q-insp-cost-stat__label">{label}</span>
      <span className="q-insp-cost-stat__value">{value}</span>
    </div>
  );
}

/* change57: stock numbers yaad rakho */
const inventoryCache = new Map<string, { onHand: number; reserved: number; available: number }>();

export const QuotationCatalogItemInspector: React.FC<Props> = ({
  item,
  allowPriceBreaks = true,
  currencyCode = "GBP",
  quotationStatus = "Draft",
  useMaterialFormulaPricing = false,
  readOnly = false,
  allowNotesWhenReadOnly = false,
  onClose,
  onUpdateItem,
  onOpenPriceBreaks,
  onOpenBomRouting,
  subconVendorLocked = false,
  afterItemDetailsSlot,
  linkedJobLabel,
  attachmentsAnchorId,
  attachmentsRequired = false,
  attachmentsRequiredHint,
  attachmentsUploading = false,
  onLineDocumentUpload,
  onLineDocumentRemove,
}) => {
  const sym = getCurrencySymbol(currencyCode);
  const markupPct = Number(item.markup_pct ?? 0);
  const [markupOn, setMarkupOn] = useState(markupPct > 0);
  const [priceBreakOn, setPriceBreakOn] = useState(
    allowPriceBreaks !== false && (item.priceTiers?.length ?? 0) > 0
  );
  const [viewPerUnit, setViewPerUnit] = useState(false);
  const [costLoading, setCostLoading] = useState(false);
  const [inventoryLive, setInventoryLive] = useState<{
    onHand: number | null;
    reserved: number | null;
    available: number | null;
    loading: boolean;
  }>({ onHand: null, reserved: null, available: null, loading: false });
  const notesReadOnly = readOnly && !allowNotesWhenReadOnly;
  const design = useContext(QuotationDesignContext);
  const [noteDraft, setNoteDraft] = useState(item.item_notes ?? (item as any).notes ?? "");
  const [subconVendor, setSubconVendor] = useState<VendorOption | null>(null);
  const [allVendors, setAllVendors] = useState<VendorOption[]>([]);

  const isManualLine = isManualQuotationLine(item);
  const isTempLine = isTemporaryQuotationCanvasLine(item);
  const isSubconLine = isSubcontractQuotationLine(item);
  const bomRoutingMissing =
    !isSubconLine &&
    !isTempLine &&
    Boolean(item.itemId) &&
    !costLoading &&
    (item.hasBom === false || item.hasRouting === false);

  useEffect(() => {
    setMarkupOn(markupPct > 0);
  }, [item.key, markupPct]);

  useEffect(() => {
    setPriceBreakOn(allowPriceBreaks !== false && (item.priceTiers?.length ?? 0) > 0);
  }, [item.key, item.priceTiers?.length, allowPriceBreaks]);

  useEffect(() => {
    setNoteDraft(item.item_notes ?? (item as any).notes ?? "");
  }, [item.key, item.item_notes, (item as any).notes]);

  useEffect(() => {
    if (!isSubconLine || !item.vendor_id) {
      setSubconVendor(null);
      return;
    }
    let cancelled = false;
    vendorService
      .getVendor(item.vendor_id)
      .then((data) => {
        if (cancelled || !data) return;
        setSubconVendor(data as VendorOption);
      })
      .catch(() => {
        if (!cancelled) {
          setSubconVendor(
            item.vendor_name
              ? ({ id: item.vendor_id, vendorName: item.vendor_name } as VendorOption)
              : null
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSubconLine, item.vendor_id, item.vendor_name, item.key]);

  const [bomComponents, setBomComponents] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!item.itemId || !item.free_issue) {
      setBomComponents([]);
      return;
    }
    void bomService
      .explodeBom(item.itemId, 1)
      .then((comps) => {
        if (!cancelled) setBomComponents(comps || []);
      })
      .catch(() => {
        if (!cancelled) setBomComponents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [item.itemId, item.free_issue]);

  useEffect(() => {
    if (!isSubconLine || subconVendorLocked) return;
    let cancelled = false;
    vendorService
      .getAllVendors()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setAllVendors((res.vendors || []) as VendorOption[]);
      })
      .catch(() => {
        if (!cancelled) setAllVendors([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isSubconLine, subconVendorLocked, item.key]);

  const itemType =
    (item.item as { item_type?: string; inventory_category?: string })?.item_type ||
    (item.item as { inventory_category?: string })?.inventory_category ||
    "—";
  const uom = (item.item as { unit_of_measure?: string })?.unit_of_measure || "—";

  const docs: LineDocumentFile[] = useMemo(
    () =>
      (item.documents || [])
        .map((d) => ({ name: d.name, path: d.path }))
        .filter((d) => d.path),
    [item.documents]
  );

  const qty = Math.max(1, Number(item.quantity) || 1);
  const unitPrice = Number(item.price) || 0;
  const effectiveMarkup = markupOn ? markupPct : 0;
  const lineSubtotal = roundMoney(unitPrice * qty * (1 + effectiveMarkup / 100));
  const catalogCostFrozen = quotationLineCatalogCostFrozen(quotationStatus, item);

  useEffect(() => {
    if (catalogCostFrozen || isSubconLine || !item.itemId) return;
    let cancelled = false;
    setCostLoading(true);
    quotationService
      .getItemCost(item.itemId, qty, {
        ...freeIssueCostOptionsForLine(item),
        useMaterialFormulaPricing,
      })
      .then((cost) => {
        if (cancelled) return;
        if (isManualLine) {
          onUpdateItem({
            hasBom: cost.hasBom,
            hasRouting: cost.hasRouting,
          });
          return;
        }
        const priced = lineFieldsFromItemCost(cost, qty, Number(item.manualCostPerUnit) || 0);
        const synced = syncCalculatorLineTotals(
          {
            ...item,
            ...priced,
            quantity: qty,
            hasBom: cost.hasBom,
            hasRouting: cost.hasRouting,
            setupCost: cost.setupCost,
            firstOffCost: cost.firstOffCost,
            unitBomCost: cost.unitBomCost,
            unitRuntimeCost: cost.unitRuntimeCost,
            bomComponents: cost.bomComponents,
            routingOperations: cost.routingOperations,
          },
          { materialFormulaPricing: useMaterialFormulaPricing }
        );
        onUpdateItem({
          price: synced.price,
          total: synced.total,
          hasBom: cost.hasBom,
          hasRouting: cost.hasRouting,
          setupCost: cost.setupCost,
          firstOffCost: cost.firstOffCost,
          unitBomCost: cost.unitBomCost,
          unitRuntimeCost: cost.unitRuntimeCost,
          bomComponents: cost.bomComponents,
          routingOperations: cost.routingOperations,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCostLoading(false);
      });
    return () => {
      cancelled = true;
      setCostLoading(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    catalogCostFrozen,
    isManualLine,
    isSubconLine,
    item.itemId,
    item.free_issue,
    item.free_issue_components,
    qty,
    useMaterialFormulaPricing,
  ]);

  useEffect(() => {
    if (!item.itemId) {
      setInventoryLive({ onHand: null, reserved: null, available: null, loading: false });
      return;
    }
    let cancelled = false;
    const invKey = `${item.itemId}:${qty}`;
    const hit = inventoryCache.get(invKey);
    setInventoryLive(
      hit ? { ...hit, loading: false } : { onHand: null, reserved: null, available: null, loading: true }
    );
    api
      .get(`/api/inventory/check-availability?itemId=${item.itemId}&quantity=${qty}`)
      .then((res) => {
        if (cancelled || !res.data?.ok) return;
        const onHand = Number(res.data.quantityOnHand ?? 0);
        const reserved = Number(res.data.quantityReserved ?? 0);
        const available = Number(res.data.quantityAvailable ?? 0);
        inventoryCache.set(invKey, { onHand, reserved, available });
        setInventoryLive({ onHand, reserved, available, loading: false });
        // Warehouse-wide reserved is display-only. Never write it into the line's reserve_qty:
        // that field means "reserved for THIS line" and drives stock-fulfilled / SO status logic.
        onUpdateItem({
          quantityOnHand: onHand,
          available_stock: available,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setInventoryLive((prev) => ({ ...prev, loading: false }));
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.itemId, item.key, qty]);

  const onHand = inventoryLive.onHand ?? item.quantityOnHand ?? null;
  const reserved = inventoryLive.reserved ?? 0;
  const available = inventoryLive.available ?? item.available_stock ?? null;
  const inventoryLoading = inventoryLive.loading;

  const showWon =
    quotationStatus.toLowerCase() === "partially won" && item.isWon === true;

  const statusLower = quotationStatus.toLowerCase().trim();
  const attachmentsReadOnly =
    readOnly ||
    statusLower === "won" ||
    (statusLower === "partially won" && item.isWon === true);

  const setupDisplay = isManualLine
    ? 0
    : viewPerUnit
      ? Number(item.setupCost ?? 0) / qty + Number(item.firstOffCost ?? 0) / qty
      : Number(item.setupCost ?? 0);
  const bomDisplay = isManualLine
    ? 0
    : viewPerUnit
      ? Number(item.unitBomCost ?? 0)
      : Number(item.unitBomCost ?? 0) * qty;
  const runtimeDisplay = isManualLine
    ? 0
    : viewPerUnit
      ? Number(item.unitRuntimeCost ?? 0)
      : Number(item.unitRuntimeCost ?? 0) * qty;

  const patchTotals = (patch: Partial<QuotationLineItem>) => {
    const next = { ...item, ...patch };
    const q = Math.max(1, Number(next.quantity) || 1);
    const p = Number(next.price) || 0;
    const m = markupOn ? Number(next.markup_pct ?? 0) : 0;
    onUpdateItem({
      ...patch,
      total: roundMoney(p * q * (1 + m / 100)),
    });
  };

  return (
    <div className="q-item-inspector" data-q-keep-item-selection>
      <div className="q-item-inspector__header">
        <div className="q-item-inspector__header-main">
          <div className="q-item-inspector__title-row">
            <h3 className="q-item-inspector__title" title={item.item_title || undefined}>
              {item.item_title}
            </h3>
            <div className="q-item-inspector__header-badges">
              {showWon ? (
                <span className="q-item-inspector__badge q-item-inspector__badge--won">Won</span>
              ) : null}
              {isSubconLine ? (
                <span className="q-item-inspector__badge q-line-badge q-line-badge--subcon">
                  Subcontract
                </span>
              ) : isTempLine ? (
                <span className="q-item-inspector__badge q-line-badge q-line-badge--temporary">
                  Temporary Item
                </span>
              ) : (
                <span
                  className={
                    isManualLine
                      ? "q-item-inspector__badge q-item-inspector__badge--manual"
                      : "q-item-inspector__badge q-item-inspector__badge--catalog"
                  }
                >
                  {isManualLine ? <ManualItemBadgeLabel key={item.key} /> : isPromotedTemporaryLine(item as any) ? "Material" : "Catalog"}
                </span>
              )}
              {linkedJobLabel ? (
                <span className="q-item-inspector__badge q-item-inspector__badge--job" title="Production job">
                  {linkedJobLabel}
                </span>
              ) : null}
            </div>
          </div>
          {item.item_subtitle ? (
            <p className="q-item-inspector__subtitle" title={item.item_subtitle}>
              {item.item_subtitle}
            </p>
          ) : null}
        </div>
        {item.itemId ? (
          <InspectorOpenItemLink href={itemDetailHref(item.itemId)} />
        ) : null}
        <InspectorCloseButton onClick={onClose} />
      </div>

      <div className="q-item-inspector__body">
        <section className="q-insp-section">
          <h4 className="q-insp-section__title">Item Details</h4>
          <div className="q-insp-details-grid">
            <DetailTile label="Item Name *" value={item.item_title} truncate />
            <DetailTile label="Item Subtitle *" value={item.item_subtitle || "—"} truncate />
            <DetailTile
              label="Item Type"
              value={isSubconLine ? "Sub Con" : String(itemType)}
              truncate
            />
            <DetailTile label="UOM" value={String(uom)} />
            {item.free_issue ? (
              <>
                <DetailTile label="Free Issue" value="Yes" />
                {readOnly ? (
                  <DetailTile
                    label="Material ETA"
                    value={item.free_issue_eta || "—"}
                    truncate
                  />
                ) : (
                  <div
                    className="q-field-box q-field-box--date q-field-box--filled relative min-h-0 h-auto"
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-insp-material-eta">
                      Material ETA
                    </label>
                    <input
                      id="q-insp-material-eta"
                      type="date"
                      className="q-insp-free-issue-edit__date q-insp-free-issue-edit__date--inline"
                      value={item.free_issue_eta || ""}
                      onChange={(e) => onUpdateItem({ free_issue_eta: e.target.value || null })}
                    />
                  </div>
                )}
                {bomComponents.length > 0 && (
                  <div className="col-span-full mt-1">
                    <FreeIssueBomSelector
                      components={bomComponents}
                      selectedIds={parseFreeIssueComponentIds(item.free_issue_components)}
                      onChange={(nextIds) => {
                        onUpdateItem({
                          free_issue_components: JSON.stringify(nextIds),
                        });
                      }}
                      readOnly={readOnly}
                    />
                  </div>
                )}
              </>
            ) : null}
          </div>
          {design ? (
            <div className="q-insp-note-wrap q-insp-note-wrap--design">
            <QTextArea
              id="q-insp-internal-note"
              label="Internal Item Note"
              readOnly={notesReadOnly}
              value={noteDraft}
              placeholder={"\u2014"}
              onChange={(v) => setNoteDraft(restrictInternalNoteInput(noteDraft, v))}
              onBlur={() => {
                if (notesReadOnly) return;
                const trimmed = noteDraft.trim();
                const currentNote = String(item.item_notes ?? (item as any).notes ?? "").trim();
                if (trimmed !== currentNote) {
                  onUpdateItem({
                    item_notes: trimmed || null,
                    notes: trimmed || null,
                  } as Partial<QuotationLineItem>);
                }
              }}
            />
            {!notesReadOnly ? (
              <span className="q-insp-note-count" aria-live="polite">
                {countInternalNoteWords(noteDraft)}/{INTERNAL_NOTE_MAX_WORDS}
              </span>
            ) : null}
            </div>
          ) : (
          <div className="q-insp-internal-note q-insp-note-wrap">
            <label className="q-insp-internal-note__label" htmlFor="q-insp-internal-note">
              Internal Item Note
            </label>
            <textarea
              id="q-insp-internal-note"
              className="q-insp-internal-note__box"
              rows={2}
              readOnly={notesReadOnly}
              value={noteDraft}
              placeholder="—"
              onChange={(e) => setNoteDraft(restrictInternalNoteInput(noteDraft, e.target.value))}
              onBlur={() => {
                if (notesReadOnly) return;
                const trimmed = noteDraft.trim();
                const currentNote = String(item.item_notes ?? (item as any).notes ?? "").trim();
                if (trimmed !== currentNote) {
                  onUpdateItem({
                    item_notes: trimmed || null,
                    notes: trimmed || null,
                  } as Partial<QuotationLineItem>);
                }
              }}
            />
            {!notesReadOnly ? (
              <span className="q-insp-note-count" aria-live="polite">
                {countInternalNoteWords(noteDraft)}/{INTERNAL_NOTE_MAX_WORDS}
              </span>
            ) : null}
          </div>
          )}
        </section>

        {afterItemDetailsSlot}

        {isSubconLine ? (
          <SubcontractVendorSummary
            vendor={subconVendor}
            vendors={allVendors}
            vendorId={item.vendor_id}
            locked={subconVendorLocked || readOnly}
            onVendorChange={
              subconVendorLocked || readOnly
                ? undefined
                : (id, v) => {
                    setSubconVendor(v ?? null);
                    onUpdateItem({
                      vendor_id: id,
                      vendor_name: v ? getVendorDisplayName(v) : null,
                    });
                  }
            }
          />
        ) : null}

        <section
          id={attachmentsAnchorId}
          className={`q-insp-section q-insp-section--border q-insp-section--attachments${
            attachmentsRequired ? " q-insp-section--attachments-required" : ""
          }`}
        >
          <h4 className="q-insp-section__title">File Attachments</h4>
          {attachmentsRequired ? (
            <p className="q-insp-attachments-required-hint" role="alert">
              {attachmentsRequiredHint ||
                "A supporting document is required before you can create a job for this line."}
            </p>
          ) : null}
          <div className="q-insp-attachments-panel">
            <QuotationItemAttachmentsField
              files={docs}
              readOnly={attachmentsReadOnly}
              uploading={attachmentsUploading}
              optional={false}
              onUpload={
                onLineDocumentUpload ||
                (async () => {
                  /* quotation canvas handles uploads elsewhere */
                })
              }
              onRemove={onLineDocumentRemove || (() => {})}
            />
          </div>
        </section>

        <section className="q-insp-section q-insp-section--border">
          <div className="q-insp-section__head">
            <h4 className="q-insp-section__title">Pricing</h4>
            <div className="q-insp-section__toggles">
              <InspectorToggle
                label="Markup %"
                on={markupOn}
                disabled={readOnly}
                onChange={(next) => {
                  setMarkupOn(next);
                  if (!next) {
                    patchTotals({ markup_pct: 0 });
                  }
                }}
              />
              {allowPriceBreaks !== false && (
                <InspectorToggle
                  label="Price break"
                  on={priceBreakOn}
                  disabled={readOnly}
                  onChange={(next) => {
                    setPriceBreakOn(next);
                    if (!next) {
                      onUpdateItem({ priceTiers: [] });
                      return;
                    }
                    if ((item.priceTiers?.length ?? 0) === 0) {
                      const qty = Math.max(1, Number(item.quantity) || 1);
                      const { unitPrice } = resolvePriceBreakAmounts(item, { minQty: qty });
                      onUpdateItem({
                        priceTiers: [
                          {
                            minQty: qty,
                            unitPrice,
                            leadTime: item.lead_time || item.leadTime || null,
                            unitPriceLocked: false,
                          },
                        ],
                      });
                    }
                    onOpenPriceBreaks?.();
                  }}
                />
              )}
            </div>
          </div>
          <div className="q-insp-pricing-tiles">
            <PricingTile
              variant="qty"
              label="Quantity"
              value={
                readOnly ? (
                  String(qty)
                ) : (
                  <input
                    type="number"
                    min={1}
                    className="q-insp-pricing-input"
                    value={qty}
                    onChange={(e) =>
                      patchTotals({ quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                    }
                  />
                )
              }
            />
            <PricingTile
              label={isSubconLine ? "Cost" : "Unit Price"}
              value={
                (isManualLine || isSubconLine) && !readOnly ? (
                  <div className="flex items-center gap-0.5 min-w-0">
                    <span className="q-field-currency">{sym}</span>
                    <input
                      type="number"
                      min={0.01}
                      step={0.01}
                      className="q-insp-pricing-input"
                      value={unitPrice || ""}
                      onChange={(e) => {
                        const p = parseFloat(e.target.value) || 0;
                        patchTotals({ price: p });
                      }}
                    />
                  </div>
                ) : (
                  formatMoney(unitPrice, currencyCode)
                )
              }
            />
            <PricingTile
              label="Markup%"
              value={
                markupOn ? (
                  readOnly ? (
                    `${markupPct.toFixed(1)}%`
                  ) : (
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      className="q-insp-pricing-input"
                      value={markupPct}
                      onChange={(e) =>
                        patchTotals({ markup_pct: parseFloat(e.target.value) || 0 })
                      }
                    />
                  )
                ) : (
                  "0%"
                )
              }
            />
            <PricingTile label="Subtotal" value={formatMoney(lineSubtotal, currencyCode)} />
          </div>
        </section>

        {allowPriceBreaks !== false && priceBreakOn ? (
          <section className="q-insp-section q-insp-section--border q-insp-section--price-breaks">
            <QuotationItemPriceBreakPanel
              item={item}
              currencyCode={currencyCode}
              readOnly={readOnly}
              onUpdateItem={onUpdateItem}
            />
          </section>
        ) : null}

        <section className="q-insp-section q-insp-section--border">
          <div className="q-insp-section__head q-insp-section__head--production">
            <h4 className="q-insp-section__title">Production</h4>
            <div className="q-insp-production-actions">
              <ViewPerUnitToggle
                on={viewPerUnit}
                disabled={readOnly}
                onChange={setViewPerUnit}
              />
              {quotationLineSupportsBomRouting(item) ? (
                <button type="button" className="q-insp-bom-simple"
                  title="Quick BOM and routing for this item"
                  onClick={() => onOpenBomRouting?.()}
                >
                  <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
                  <span>BOM / Routing</span>
                </button>
              ) : null}
            </div>
          </div>
          <p className="q-insp-kicker">INVENTORY</p>
          <div className="q-insp-inv-row">
            <InventoryStat
              label="On Hand"
              value={
                inventoryLoading
                  ? "…"
                  : onHand != null
                    ? String(onHand)
                    : "—"
              }
            />
            <InventoryStat
              label={isSubconLine ? "Demand" : "Reserved"}
              value={
                inventoryLoading
                  ? "…"
                  : isSubconLine
                    ? String(qty)
                    : String(reserved)
              }
            />
            <InventoryStat
              label="Available"
              value={
                inventoryLoading
                  ? "…"
                  : available != null
                    ? String(available)
                    : "—"
              }
            />
          </div>
          <p className="q-insp-kicker">COST BREAKDOWN</p>
          {isSubconLine ? (
            <div className="q-insp-inv-row q-insp-subcon-cost-row">
              <InventoryStat
                label="Total Subcon Cost"
                value={`${sym}${(viewPerUnit ? unitPrice : unitPrice * qty).toLocaleString(undefined, {
                  minimumFractionDigits: viewPerUnit ? 2 : 0,
                  maximumFractionDigits: 2,
                })}`}
              />
              <InventoryStat
                label="Margin %"
                value={`${effectiveMarkup.toFixed(1)}%`}
              />
            </div>
          ) : (
            <div className="q-insp-cost-row">
              <CostStat
                label="Setup"
                value={
                  isManualLine || isTempLine
                    ? "—"
                    : costLoading
                      ? "…"
                      : `${sym}${setupDisplay.toFixed(viewPerUnit ? 2 : 0)}`
                }
              />
              <CostStat
                label="BOM"
                value={
                  isManualLine || isTempLine ? "—" : `${sym}${bomDisplay.toFixed(viewPerUnit ? 2 : 0)}`
                }
              />
              <CostStat
                label="Runtime"
                value={
                  isManualLine || isTempLine ? "—" : `${sym}${runtimeDisplay.toFixed(viewPerUnit ? 2 : 0)}`
                }
              />
              <CostStat label="Unit" value={`${sym}${unitPrice.toFixed(2)}`} />
              <CostStat label="Markup" value={`${effectiveMarkup.toFixed(1)}%`} />
            </div>
          )}
          {bomRoutingMissing ? (
            <div className="q-insp-bom-missing" role="status">
              <AlertTriangle className="q-insp-bom-missing__icon" strokeWidth={2} aria-hidden />
              <span className="q-insp-bom-missing__text">BOM and Routing Missing</span>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};

function PricingTile({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: React.ReactNode;
  variant?: "default" | "qty";
}) {
  return (
    <div
      className={`q-insp-pricing-tile${
        variant === "qty" ? " q-insp-pricing-tile--qty" : ""
      }`}
    >
      <span className="q-insp-pricing-tile__label">{label}</span>
      <div className="q-insp-pricing-tile__value">{value}</div>
    </div>
  );
}