import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Package, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  salesOrderShipmentService,
  type ShippableLine,
} from "../../api/salesOrderShipmentService";
import { invoiceService } from "../../api/invoiceService";
import type { Invoice } from "../../types/invoice.types";
import {
  logShipQuantitiesModal,
  SHIPMENT_INVOICE_FLOW_VERSION,
} from "../../utils/shipmentFlowDebug";
import {
  USER_INVOICE_NUMBER_MIN_LENGTH,
  validateUserInvoiceNumberBase,
} from "../../lib/invoiceNumberBaseValidation";
import { formatInvoiceSavedLocallyXeroWarning } from "../../lib/xeroUserMessages";
import type { ShipmentSignaturePayload } from "../../api/signatureTemplateService";
import { ShipmentSignatureSection } from "./ShipmentSignatureSection";

type Props = {
  isOpen: boolean;
  salesOrderId: number;
  /** When set, only this job's line is shown (job detail → dispatch). */
  restrictToJobId?: number | null;
  /** When set (e.g. selected SO line on edit form), only this sales order item is shown. */
  restrictToSalesOrderItemId?: number | null;
  /** Pre-fill qty (e.g. full remaining for this job). */
  initialQtyByItem?: Record<number, number>;
  /** Override; if omitted, loaded from shipment context. */
  needsInvoiceNumberBase?: boolean;
  suggestedInvoiceBase?: string | null;
  createInvoice?: boolean;
  /** Render inside associated-records card (no overlay). */
  embedded?: boolean;
  onClose: () => void;
  onSuccess: (payload: {
    despatchNoteId: number;
    shippedStatus: string;
    orderStatus?: string;
    invoice?: Invoice;
    xeroWarning?: string;
  }) => void;
};

export const ShipQuantitiesModal: React.FC<Props> = ({
  isOpen,
  salesOrderId,
  restrictToJobId,
  restrictToSalesOrderItemId,
  initialQtyByItem,
  createInvoice = false,
  embedded = false,
  onClose,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [lines, setLines] = useState<ShippableLine[]>([]);
  const [qtyByItem, setQtyByItem] = useState<Record<number, string>>({});
  const [invoiceBase, setInvoiceBase] = useState("");
  const [requireInvoiceBase, setRequireInvoiceBase] = useState(false);
  const [invoiceBaseExists, setInvoiceBaseExists] = useState(false);
  const [checkingInvoiceBase, setCheckingInvoiceBase] = useState(false);
  const [hasUnlinkedInvoices, setHasUnlinkedInvoices] = useState(false);
  const [shipmentSignature, setShipmentSignature] = useState<ShipmentSignaturePayload | null>(null);
  const [signatureTemplateId, setSignatureTemplateId] = useState<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialQtyByItemRef = useRef(initialQtyByItem);
  initialQtyByItemRef.current = initialQtyByItem;

  useEffect(() => {
    const trimmed = invoiceBase.trim();
    if (!requireInvoiceBase || !trimmed) {
      setInvoiceBaseExists(false);
      return;
    }
    const timer = setTimeout(async () => {
      setCheckingInvoiceBase(true);
      try {
        const exists = await invoiceService.checkExists(trimmed, salesOrderId);
        setInvoiceBaseExists(exists);
      } catch {
        setInvoiceBaseExists(false);
      } finally {
        setCheckingInvoiceBase(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [invoiceBase, requireInvoiceBase]);

  useEffect(() => {
    if (!isOpen || !salesOrderId) return;
    setShipmentSignature(null);
    setSignatureTemplateId(null);
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const ctx = await salesOrderShipmentService.getContext(salesOrderId);
        if (cancelled) return;
        let shippable = (ctx.lines || []).filter(
          (l) => l.remainingQty > 0 && l.canShipLine !== false
        );
        if (restrictToJobId) {
          shippable = shippable.filter((l) => l.jobId === restrictToJobId);
        }
        if (restrictToSalesOrderItemId != null) {
          shippable = shippable.filter(
            (l) => Number(l.salesOrderItemId) === Number(restrictToSalesOrderItemId)
          );
        }
        setLines(shippable);
        const initial: Record<number, string> = {};
        for (const l of shippable) {
          const preset = initialQtyByItemRef.current?.[l.salesOrderItemId];
          initial[l.salesOrderItemId] = String(
            preset != null && preset > 0 ? Math.min(preset, l.remainingQty) : l.remainingQty
          );
        }
        setQtyByItem(initial);
        const despatchNoteCount = ctx.despatchNotes?.length ?? 0;
        const unlinkedCount =
          ctx.unlinkedInvoiceCount ??
          (ctx.invoices || []).filter((inv) => !inv.despatch_note_id).length;
        setHasUnlinkedInvoices(unlinkedCount > 0);
        const hasStoredInvoiceBase = Boolean(String(ctx.invoiceNumberBase || "").trim());
        const needBase =
          unlinkedCount === 0 && despatchNoteCount === 0 && !hasStoredInvoiceBase;
        setRequireInvoiceBase(needBase);
        setInvoiceBase("");
        const apiFlowVersion = ctx.shipmentFlowVersion;
        logShipQuantitiesModal("contextLoaded", {
          salesOrderId,
          apiFlowVersion: apiFlowVersion ?? null,
          clientFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
          staleBackend: apiFlowVersion == null || apiFlowVersion < SHIPMENT_INVOICE_FLOW_VERSION,
          despatchNoteCount,
          needsInvoiceNumberBaseFromApi: ctx.needsInvoiceNumberBase,
          requireInvoiceField: needBase,
          invoiceCount: ctx.invoices?.length ?? 0,
          storedInvoiceBase: ctx.invoiceNumberBase ?? null,
          shippableLineCount: shippable.length,
        });
        if (apiFlowVersion == null || apiFlowVersion < SHIPMENT_INVOICE_FLOW_VERSION) {
          console.warn(
            "[SO-Shipment:modal] Backend is missing shipmentFlowVersion — deploy latest backend build."
          );
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load shipment quantities");
        onCloseRef.current();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once per open. Parent re-renders pass a new onClose and must not restart this.
  }, [isOpen, salesOrderId, restrictToJobId, restrictToSalesOrderItemId]);

  const totalToShip = useMemo(() => {
    return lines.reduce((sum, l) => {
      const n = Number(qtyByItem[l.salesOrderItemId] || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
  }, [lines, qtyByItem]);

  const mustEnterInvoiceBase = requireInvoiceBase && !invoiceBase.trim();

  const resolveSignatureForSubmit = (): ShipmentSignaturePayload | null => {
    if (shipmentSignature?.payload?.trim()) return shipmentSignature;
    return null;
  };

  const executeShipment = async (
    signature: ShipmentSignaturePayload | null,
    templateId: number | null
  ) => {
    const payload = lines
      .map((l) => ({
        salesOrderItemId: l.salesOrderItemId,
        quantity: Number(qtyByItem[l.salesOrderItemId] || 0),
      }))
      .filter((r) => r.quantity > 0);
    const trimmedBase = invoiceBase.trim();

    setSubmitting(true);
    logShipQuantitiesModal("submit", {
      salesOrderId,
      requireInvoiceBase,
      invoiceBaseLength: trimmedBase.length,
      sendingInvoiceBase: requireInvoiceBase && trimmedBase.length > 0,
      createInvoice,
      lineCount: payload.length,
      totalQty: payload.reduce((s, r) => s + r.quantity, 0),
    });
    try {
      const res = await salesOrderShipmentService.createShipment(salesOrderId, payload, {
        invoiceNumberBase: requireInvoiceBase ? trimmedBase : undefined,
        createInvoice,
        signature: signature || undefined,
        signatureTemplateId: templateId || undefined,
      });
      logShipQuantitiesModal("submitSuccess", {
        salesOrderId,
        apiFlowVersion: (res as { shipmentFlowVersion?: number }).shipmentFlowVersion ?? null,
        despatchNoteId: res.despatchNote?.id,
        invoiceNumber: res.invoice?.invoice_number ?? null,
      });
      if (!res?.ok || !res.despatchNote?.id) {
        toast.error(res?.message || "Shipment failed");
        return;
      }
      toast.success(res.message || "Shipment recorded");
      if (res.xeroWarning) {
        toast.error(formatInvoiceSavedLocallyXeroWarning(res.xeroWarning), { duration: 10000 });
      }
      onSuccess({
        despatchNoteId: res.despatchNote.id,
        shippedStatus: res.shipped_status || "partial",
        orderStatus: res.status,
        invoice: res.invoice,
        xeroWarning: res.xeroWarning,
      });
      onClose();
    } catch (err: any) {
      logShipQuantitiesModal("submitFailed", {
        salesOrderId,
        code: err?.response?.data?.code,
        message: err?.response?.data?.message || err?.message,
        status: err?.response?.status,
      });
      toast.error(err?.response?.data?.message || "Failed to record shipment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    const payload = lines
      .map((l) => ({
        salesOrderItemId: l.salesOrderItemId,
        quantity: Number(qtyByItem[l.salesOrderItemId] || 0),
      }))
      .filter((r) => r.quantity > 0);

    if (!payload.length) {
      toast.error("Enter at least one quantity to ship.");
      return;
    }

    if (mustEnterInvoiceBase) {
      toast.error("Enter an invoice number before creating this dispatch note.");
      return;
    }

    const trimmedBase = invoiceBase.trim();
    if (requireInvoiceBase) {
      const baseError = validateUserInvoiceNumberBase(trimmedBase);
      if (baseError) {
        toast.error(baseError, { duration: 10000 });
        return;
      }
    }

    if (invoiceBaseExists) {
      toast.error(`Invoice number "${invoiceBase.trim()}" already exists. Please choose a different invoice number.`);
      return;
    }

    for (const row of payload) {
      const line = lines.find((l) => l.salesOrderItemId === row.salesOrderItemId);
      if (line && row.quantity > line.remainingQty) {
        toast.error(`Cannot ship more than ${line.remainingQty} for "${line.itemTitle}".`);
        return;
      }
    }

    const sig = resolveSignatureForSubmit();
    if (!sig && !signatureTemplateId) {
      toast.error("Add your authorisation signature before creating this dispatch note.");
      return;
    }
    await executeShipment(sig, signatureTemplateId);
  };

  if (!isOpen) return null;

  const embeddedLineClass = embedded ? "so-dispatch-line" : "rounded-xl border border-gray-200 p-3 bg-gray-50/80";
  const embeddedQtyClass = embedded ? "so-dispatch-line__qty-input" : "";

  const formBody = (
        <div
          className={
            embedded ? "so-inline-dispatch-form__body" : "flex-1 overflow-y-auto p-5 space-y-3"
          }
        >
          {loading ? (
            <div className="flex flex-col items-center py-12 text-gray-500">
              <Loader2 className="w-7 h-7 animate-spin text-red-600 mb-2" />
              <p className="text-sm">Loading lines…</p>
            </div>
          ) : (
            <>
              {requireInvoiceBase ? (
                <div
                  className={
                    embedded
                      ? `so-dispatch-field${invoiceBaseExists ? " so-dispatch-field--error" : ""}`
                      : "rounded-xl border border-amber-200 bg-amber-50 p-3 order-first"
                  }
                >
                  <label
                    className={
                      embedded ? "so-dispatch-field__label" : "text-[11px] font-bold text-amber-900 block mb-2"
                    }
                  >
                    Invoice ID (required)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={invoiceBase}
                      onChange={(e) => setInvoiceBase(e.target.value)}
                      placeholder="e.g. INV-79911"
                      className={
                        embedded
                          ? `so-dispatch-field__input w-full${
                              invoiceBaseExists ? " so-dispatch-field__input--error" : ""
                            }`
                          : `w-full text-sm px-3 py-2 border rounded-lg focus:ring-2 outline-none transition-colors ${
                              invoiceBaseExists
                                ? "border-red-500 bg-red-50/50 focus:border-red-500 focus:ring-red-500 text-red-900"
                                : "border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                            }`
                      }
                    />
                    {checkingInvoiceBase && (
                      <span
                        className={`absolute right-3 top-2.5 text-[11px] animate-pulse ${
                          embedded ? "text-[#6B7280]" : "text-amber-700"
                        }`}
                      >
                        Checking…
                      </span>
                    )}
                  </div>
                  {invoiceBaseExists && (
                    <p
                      className={
                        embedded
                          ? "so-dispatch-field__hint so-dispatch-field__hint--error m-0 mt-1.5"
                          : "text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1"
                      }
                    >
                      {embedded ? null : <span>⚠️</span>} Invoice &quot;{invoiceBase.trim()}&quot; is already in use.
                    </p>
                  )}
                  {!invoiceBaseExists && (
                    <p
                      className={
                        embedded
                          ? "so-dispatch-field__hint m-0 mt-1.5"
                          : "text-[11px] text-amber-800/90 mt-1.5 leading-snug"
                      }
                    >
                      Xero invoice ID, at least {USER_INVOICE_NUMBER_MIN_LENGTH} characters (e.g. INV-79911).
                    </p>
                  )}
                </div>
              ) : null}

              {hasUnlinkedInvoices && !requireInvoiceBase ? (
                <p className={embedded ? "so-dispatch-field__hint m-0" : "rounded-xl border border-sky-200 bg-sky-50 p-3 order-first text-[11px] text-sky-900 leading-snug"}>
                  {embedded
                    ? "Links the existing invoice and updates the shipping reference on the PDF."
                    : "This order already has invoice(s) without a dispatch note. Creating this dispatch note will link the existing invoice and fill the shipping reference on the invoice PDF."}
                </p>
              ) : null}

              <div className={embedded ? "so-dispatch-signature-wrap" : undefined}>
                <ShipmentSignatureSection
                  value={shipmentSignature}
                  onChange={setShipmentSignature}
                  selectedTemplateId={signatureTemplateId}
                  onSelectTemplateId={setSignatureTemplateId}
                  compact={embedded}
                />
              </div>

              {lines.length === 0 ? (
                <p className="text-sm text-gray-600 text-center py-8">
                  {restrictToJobId
                    ? "This job is not ready to ship yet. Complete the job and reserve finished goods in the warehouse."
                    : "No lines are ready to ship on this order yet."}
                </p>
              ) : (
                lines.map((line) => (
                  <div key={line.salesOrderItemId} className={embeddedLineClass}>
                    {embedded ? (
                      <div className="so-dispatch-line__head">
                        <div className="min-w-0 flex-1">
                          <p className="so-dispatch-line__title m-0 truncate">{line.itemTitle}</p>
                          <p className="so-dispatch-line__meta m-0">
                            Ordered {line.orderedQty} · Shipped {line.shippedQty}
                            {line.producedQty != null ? ` · Produced ${line.producedQty}` : ""}
                            {" · "}
                            {line.orderRemainingQty != null &&
                            line.orderRemainingQty !== line.remainingQty ? (
                              <>Left on order {line.orderRemainingQty} · Ready {line.remainingQty}</>
                            ) : (
                              <>Ready to ship {line.remainingQty}</>
                            )}
                            {line.shipBlockReason ? (
                              <span className="text-amber-700"> · {line.shipBlockReason}</span>
                            ) : null}
                          </p>
                        </div>
                        <div className="so-dispatch-line__qty">
                          <label className="so-dispatch-line__qty-label">Qty</label>
                          <input
                            type="number"
                            min={0}
                            max={line.remainingQty}
                            step={1}
                            value={qtyByItem[line.salesOrderItemId] ?? ""}
                            onChange={(e) =>
                              setQtyByItem((prev) => ({
                                ...prev,
                                [line.salesOrderItemId]: e.target.value,
                              }))
                            }
                            className={embeddedQtyClass}
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-gray-900 m-0 truncate">{line.itemTitle}</p>
                            <p className="text-[11px] text-gray-500 m-0">
                              Ordered {line.orderedQty} · Shipped {line.shippedQty}
                              {line.producedQty != null ? ` · Produced ${line.producedQty}` : ""}
                              {" · "}
                              {line.orderRemainingQty != null &&
                              line.orderRemainingQty !== line.remainingQty ? (
                                <>
                                  Order left {line.orderRemainingQty} ·{" "}
                                  <span className="font-semibold text-emerald-800">
                                    Ready to ship {line.remainingQty}
                                  </span>
                                </>
                              ) : (
                                <>
                                  Ready to ship{" "}
                                  <span className="font-semibold text-gray-800">{line.remainingQty}</span>
                                </>
                              )}
                              {line.shipBlockReason ? (
                                <span className="text-amber-700"> · {line.shipBlockReason}</span>
                              ) : null}
                            </p>
                          </div>
                        </div>
                        <label className="text-[11px] font-semibold text-gray-700 block mb-1">Qty to ship</label>
                        <input
                          type="number"
                          min={0}
                          max={line.remainingQty}
                          step={1}
                          value={qtyByItem[line.salesOrderItemId] ?? ""}
                          onChange={(e) =>
                            setQtyByItem((prev) => ({
                              ...prev,
                              [line.salesOrderItemId]: e.target.value,
                            }))
                          }
                          className="w-full text-sm px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </>
                    )}
                  </div>
                ))
              )}
            </>
          )}
        </div>
  );

  const formFooter = (
        <div
          className={
            embedded
              ? "so-inline-dispatch-form__footer"
              : "px-5 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-end gap-3"
          }
        >
          <button
            type="button"
            onClick={onClose}
            className={
              embedded
                ? "so-inline-form__cancel"
                : "px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-xl"
            }
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              submitting ||
              loading ||
              lines.length === 0 ||
              totalToShip <= 0 ||
              mustEnterInvoiceBase ||
              invoiceBaseExists ||
              checkingInvoiceBase ||
              (!shipmentSignature?.payload?.trim() && !signatureTemplateId)
            }
            onClick={handleSubmit}
            className={
              embedded
                ? "so-inline-form__submit"
                : "px-5 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-xl disabled:opacity-50 flex items-center gap-2"
            }
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {submitting ? "Saving…" : `Create dispatch note (${totalToShip} pcs)`}
          </button>
        </div>
  );

  if (embedded) {
    return (
      <div
        className="so-inline-dispatch-form q-quotation-card q-quotation-card--flush"
        data-shipment-flow-version={SHIPMENT_INVOICE_FLOW_VERSION}
        data-require-invoice-base={requireInvoiceBase ? "1" : "0"}
      >
        <div className="so-inline-form__head so-inline-dispatch-form__head">
          <h3 className="so-inline-form__title q-card-title-lg m-0">Create dispatch note</h3>
          <button
            type="button"
            onClick={onClose}
            className="so-inline-form__close"
            aria-label="Close dispatch form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {formBody}
        {formFooter}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      data-shipment-flow-version={SHIPMENT_INVOICE_FLOW_VERSION}
      data-require-invoice-base={requireInvoiceBase ? "1" : "0"}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-red-700 to-rose-900 text-white">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            <div>
              <h3 className="text-base font-bold m-0">Create dispatch note</h3>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
        {formBody}
        {formFooter}
      </div>
    </div>
  );
};
