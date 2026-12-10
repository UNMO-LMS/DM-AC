import React, { useEffect, useMemo, useState } from "react";
import { Loader2, FileText, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  salesOrderShipmentService,
  type DespatchInvoiceChargesPreview,
} from "../../api/salesOrderShipmentService";
import { formatMoney, roundMoney } from "../../lib/quotationMath";
import type { Invoice } from "../../types/invoice.types";
import { formatInvoiceSavedLocallyXeroWarning } from "../../lib/xeroUserMessages";

const VAT_RATE = 0.2;

type Props = {
  isOpen: boolean;
  salesOrderId: number;
  despatchNoteId: number;
  onClose: () => void;
  onConfirmed: (payload: { invoice: Invoice; xeroWarning?: string; created: boolean }) => void;
};

function parseAmount(raw: string): number {
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? roundMoney(n) : 0;
}

export const DespatchInvoiceChargesModal: React.FC<Props> = ({
  isOpen,
  salesOrderId,
  despatchNoteId,
  onClose,
  onConfirmed,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<DespatchInvoiceChargesPreview | null>(null);
  const [includeShipping, setIncludeShipping] = useState(false);
  const [shippingInput, setShippingInput] = useState("");
  const [includeCertification, setIncludeCertification] = useState(false);
  const [certInput, setCertInput] = useState("");
  const [invoiceBaseInput, setInvoiceBaseInput] = useState("");

  useEffect(() => {
    if (!isOpen || !salesOrderId || !despatchNoteId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setPreview(null);
      try {
        const data = await salesOrderShipmentService.previewInvoiceCharges(
          salesOrderId,
          despatchNoteId
        );
        if (cancelled) return;
        setPreview(data);

        const shipSuggest = data.suggested_shipping_amount ?? data.charges.shipping_amount ?? 0;
        const certSuggest =
          data.suggested_certifications_amount ?? data.charges.certifications_amount ?? 0;
        const shipRate = data.so_context.shipping_cost_per_line ?? 0;
        const certRate = data.so_context.certifications_charge_per_line ?? 0;
        const shippingOnSo =
          data.so_context.shipping_enabled === true ||
          (data.so_context.shipping_cost_per_line ?? 0) > 0;
        const certOnSo =
          data.so_context.certification_enabled === true ||
          Boolean(String(data.so_context.certifications_title || "").trim()) ||
          (data.so_context.certifications_charge_per_line ?? 0) > 0;
        const stored = data.stored_charges;

        if (stored) {
          setIncludeShipping(shippingOnSo && Number(stored.shipping_amount) > 0);
          setIncludeCertification(certOnSo && Number(stored.certifications_amount) > 0);
          setShippingInput(String(stored.shipping_amount ?? ""));
          setCertInput(String(stored.certifications_amount ?? ""));
        } else {
          setIncludeShipping(false);
          setIncludeCertification(false);
          setShippingInput(
            shippingOnSo && shipSuggest > 0
              ? String(shipSuggest)
              : shippingOnSo && shipRate > 0
                ? String(shipRate)
                : ""
          );
          setCertInput(
            certOnSo && certSuggest > 0
              ? String(certSuggest)
              : certOnSo && certRate > 0
                ? String(certRate)
                : ""
          );
        }
        setInvoiceBaseInput("");

        if (data.invoice_already_exists) {
          toast("An invoice already exists for this dispatch note.", { icon: "ℹ️" });
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load invoice charge preview");
        onClose();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, salesOrderId, despatchNoteId, onClose]);

  const lineSubtotal = preview?.charges.subtotal ?? 0;
  const discountAmount = preview?.charges.discount_amount ?? 0;
  const includeTax = preview?.so_context.include_tax !== false;
  const shippingOffered =
    preview?.so_context.shipping_enabled === true ||
    (preview?.so_context.shipping_cost_per_line ?? 0) > 0;
  const certificationOffered =
    preview?.so_context.certification_enabled === true ||
    Boolean(String(preview?.so_context.certifications_title || "").trim()) ||
    (preview?.so_context.certifications_charge_per_line ?? 0) > 0;
  const certLabel =
    preview?.charges.certifications_title ||
    preview?.so_context.certifications_title ||
    "Certification";

  const shippingAmount = includeShipping ? parseAmount(shippingInput) : 0;
  const certAmount = includeCertification ? parseAmount(certInput) : 0;

  const invoiceTotal = useMemo(() => {
    const taxable = Math.max(0, lineSubtotal + shippingAmount + certAmount - discountAmount);
    const tax = includeTax ? roundMoney(taxable * VAT_RATE) : 0;
    return roundMoney(lineSubtotal - discountAmount + shippingAmount + certAmount + tax);
  }, [lineSubtotal, discountAmount, shippingAmount, certAmount, includeTax]);

  const handleConfirm = async () => {
    if (!preview) {
      onClose();
      return;
    }
    if (includeShipping && shippingAmount <= 0) {
      toast.error("Enter a shipping amount or turn off shipping.");
      return;
    }
    if (includeCertification && certAmount <= 0) {
      toast.error("Enter a certification amount or turn off certification.");
      return;
    }
    if (preview.needs_invoice_number_base && !invoiceBaseInput.trim()) {
      toast.error("Enter the invoice ID you used when creating this dispatch note.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await salesOrderShipmentService.confirmInvoiceCharges(
        salesOrderId,
        despatchNoteId,
        {
          include_shipping: includeShipping,
          shipping_amount: shippingAmount,
          include_certification: includeCertification,
          certifications_amount: certAmount,
          ...(preview.needs_invoice_number_base
            ? { invoice_number_base: invoiceBaseInput.trim() }
            : {}),
        }
      );
      if (!res.ok || !res.invoice) {
        toast.error(res.message || (res as { error?: string }).error || "Failed to create invoice");
        return;
      }
      if (res.xero_warning) {
        toast.error(formatInvoiceSavedLocallyXeroWarning(res.xero_warning), { duration: 10000 });
      }
      if (!res.created) {
        toast.success("Invoice already linked");
      }
      onConfirmed({
        invoice: res.invoice,
        xeroWarning: res.xero_warning,
        created: Boolean(res.created),
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to confirm invoice charges");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#A00000]" />
            <h2 className="text-lg font-bold text-[#1F192F]">Invoice charges</h2>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-gray-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading…
            </div>
          ) : preview ? (
            <div className="space-y-4">
              {preview.invoice_already_exists ? (
                <p className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  Invoice already exists — change amounts here and save to update the invoice and PDF.
                </p>
              ) : null}
              <p className="text-sm text-gray-500">{preview.despatch_number}</p>

              {preview.needs_invoice_number_base && (
                <label className="block">
                  <span className="text-sm font-medium text-gray-900">Invoice ID</span>
                  <input
                    type="text"
                    value={invoiceBaseInput}
                    onChange={(e) => setInvoiceBaseInput(e.target.value)}
                    placeholder="e.g. INV-79911"
                    className="mt-1.5 w-full rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]"
                  />
                  <span className="mt-1 block text-[11px] text-amber-900/80">
                    Enter the same invoice ID as step 1 (dispatch note).
                  </span>
                </label>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Line subtotal</span>
                <span className="font-medium text-gray-900">{formatMoney(lineSubtotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Discount</span>
                  <span className="font-medium text-[#A00000]">-{formatMoney(discountAmount)}</span>
                </div>
              )}

              {shippingOffered && (
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                  checked={includeShipping}
                  onChange={(e) => setIncludeShipping(e.target.checked)}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-gray-900">Shipping cost</span>
                  {includeShipping && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-sm text-gray-500">£</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={shippingInput}
                        onChange={(e) => setShippingInput(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]"
                        placeholder="0.00"
                      />
                    </div>
                  )}
                </span>
              </label>
              )}

              {certificationOffered && (
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                  checked={includeCertification}
                  onChange={(e) => setIncludeCertification(e.target.checked)}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-gray-900">{certLabel}</span>
                  {includeCertification && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-sm text-gray-500">£</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={certInput}
                        onChange={(e) => setCertInput(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]"
                        placeholder="0.00"
                      />
                    </div>
                  )}
                </span>
              </label>
              )}

              <div className="flex justify-between border-t border-gray-100 pt-3 text-sm">
                <span className="font-semibold text-gray-900">Invoice total</span>
                <span className="text-base font-bold text-[#1F192F]">{formatMoney(invoiceTotal)}</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            disabled={submitting}
          >
            {preview?.invoice_already_exists ? "Continue" : "Later"}
          </button>
          {!loading && preview && (
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={submitting}
              className="inline-flex items-center rounded-lg bg-[#A00000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#850000] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : preview.invoice_already_exists ? (
                "Update invoice"
              ) : (
                "Create invoice"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
