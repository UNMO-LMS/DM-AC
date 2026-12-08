import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderService } from "../../api/salesOrderService";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import { despatchNoteService } from "../../api/despatchNoteService";
import { invoiceService } from "../../api/invoiceService";
import type { SalesOrder } from "../../types/salesOrder.types";
import type { QuotationLineItem } from "../../types/quotation.types";
import { computeQuotationFinancials, resolveLineRawTotal } from "../../lib/quotationMath";
import {
  BillingInformationCard,
  ClientDetailsCard,
  FilesAttachedCard,
  FinancialSummaryCard,
  NotesCard,
  SummaryCard,
  type PreviewItemRow,
} from "../../components/quotations/previewCards";
import { SalesOrderPreviewHeader, computeCompletionPercentage } from "../../components/salesOrders/SalesOrderPreviewHeader";
import type { QuotationFile } from "../quotations/QuotationDocuments";

interface Props {
  salesOrderId: number;
  focusDespatchNoteId?: number | null;
  salesOrderNumber?: string | null;
  onConfigureInvoiceCharges?: (despatchNoteId: number) => void;
  onClose: () => void;
}

const parseAttachments = (raw?: string | null): QuotationFile[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((f: any) => (typeof f === "string" ? { name: f.split("/").pop() || f, path: f } : f));
    }
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => ({ name: p.split("/").pop() || p, path: p }));
  }
  return [];
};

export const SalesOrderPreviewModal: React.FC<Props> = ({
  salesOrderId,
  focusDespatchNoteId = null,
  salesOrderNumber = null,
  onConfigureInvoiceCharges,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<SalesOrder | null>(null);
  const [despatchNotes, setDespatchNotes] = useState<
    Array<{ id?: number; despatchNumber?: string; isDraft?: boolean }>
  >([]);
  const [invoices, setInvoices] = useState<Array<{ id?: number; invoice_number?: string }>>([]);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const o = await salesOrderService.getById(salesOrderId);
        if (!cancelled) setOrder(o);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Failed to load sales order preview.");
        if (!cancelled) setOrder(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [salesOrderId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const ctx = await salesOrderShipmentService.getContext(salesOrderId);
        if (cancelled) return;
        setDespatchNotes(ctx.despatchNotes || []);
        setInvoices(ctx.invoices || []);
      } catch {
        if (!cancelled) {
          setDespatchNotes([]);
          setInvoices([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [salesOrderId]);

  const files = useMemo(() => parseAttachments(order?.attachments || null), [order?.attachments]);

  const resolveLineMarkup = (item: any, fallbackPct: number): number => {
    const explicit = Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? 0);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    return Number(fallbackPct) || 0;
  };

  const computeMarkupInclusiveTotal = (item: QuotationLineItem, fallbackPct: number): number => {
    const rawSubtotal = resolveLineRawTotal(item);
    const pct = resolveLineMarkup(item, fallbackPct);
    return Math.round(rawSubtotal * (1 + pct / 100) * 100) / 100;
  };

  const { fin, summaryRows, completion } = useMemo(() => {
    if (!order) return { fin: null as any, summaryRows: [] as PreviewItemRow[], completion: 0 };

    const q = (order as any).quotation || (order as any).linked_quotations?.[0] || {};
    const defaultMarkup = Number(q.markup_percent ?? (order as any).markup_percent ?? 0) || 0;

    const items: QuotationLineItem[] = (order.items || []).map((it, idx) => ({
      key: String(it.id ?? idx),
      item_title: it.itemTitle,
      item_subtitle: it.itemSubtitle || "",
      notes: (it as any).notes || (it as any).item_notes || "",
      itemId: it.itemId ?? null,
      quantity: Number(it.quantity) || 1,
      price: Number(it.price) || 0,
      total: Number(it.total) || 0,
      markup_pct: Number(it.markup_pct ?? it.markupPct ?? it.markup_percent ?? 0) || undefined,
      is_subcontracted: Boolean(it.is_subcontracted),
      vendor_id: it.vendor_id ?? null,
    }));
    const normalizedItems = items.map((line) => ({ ...line, total: resolveLineRawTotal(line) }));

    const includeTax = order.include_tax !== undefined && order.include_tax !== null ? Boolean(order.include_tax) : Boolean(q.include_tax);
    const fin = computeQuotationFinancials(normalizedItems, [], defaultMarkup, includeTax, {
      shippingCost: Number(order.shipping_cost || q.shipping_cost || 0),
      certificationCharge: Number(order.certifications_charge || q.certifications_charge || 0),
      discountAmount: Number(order.discount || q.discount || 0),
    });

    const summaryRows: PreviewItemRow[] = normalizedItems.map((it) => {
      const markupInclusiveTotal = computeMarkupInclusiveTotal(it, defaultMarkup);
      return {
        id: it.key,
        description: it.item_title,
        subtitle: it.item_subtitle && it.item_subtitle !== "__ADDITIONAL_COST__" ? it.item_subtitle : null,
        notes: it.notes && it.notes.trim() ? it.notes.trim() : null,
        qty: Number(it.quantity) || 0,
        unitPrice: Number(it.quantity) ? markupInclusiveTotal / Number(it.quantity) : Number(it.price) || 0,
        totalPrice: markupInclusiveTotal,
      };
    });

    return { fin, summaryRows, completion: computeCompletionPercentage(order) };
  }, [order]);

  const quoteLike = order
    ? {
        customer_name: order.customer_name,
        customer_email: order.customer_email,
        customer_phone: order.customer_phone,
        customer_address: order.customer_address,
        payment_terms: order.payment_terms,
        customer_po: order.customer_po,
        sales_person: order.sales_person,
        customer: order.customer,
        customer_notes: order.customer_notes,
        status: order.status,
        priority: order.priority,
        currency_code: order.currency_code,
        customer_tier: order.customer_tier,
        quotation_type: "Sales Order",
      }
    : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden border border-white/30 flex flex-col">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 inline-flex items-center justify-center w-10 h-10 rounded-full bg-white border border-gray-100 text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
          aria-label="Close preview"
        >
          <X size={18} />
        </button>

        <div className="overflow-y-auto p-4 sm:p-6 md:p-8 flex-1 min-h-0">
          {loading ? (
            <div className="flex items-center justify-center min-h-[50vh]">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
            </div>
          ) : !order || !fin || !quoteLike ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
              <div className="text-lg font-semibold text-gray-900 mb-2">Preview not available</div>
              <div className="text-sm text-gray-500">We couldn’t load this sales order.</div>
            </div>
          ) : (
            <>
              <SalesOrderPreviewHeader order={order} completionPercentage={completion} />

              <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
                <button
                  type="button"
                  disabled={downloadingKey === "so-pdf"}
                  onClick={async () => {
                    setDownloadingKey("so-pdf");
                    try {
                      await salesOrderService.downloadPdf(
                        salesOrderId,
                        `SalesOrder-${salesOrderNumber || order.sales_order_number || salesOrderId}.pdf`
                      );
                    } catch {
                      toast.error("Failed to download sales order PDF");
                    } finally {
                      setDownloadingKey(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-[11px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sales order PDF
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_520px] gap-6">
                <div className="flex flex-col gap-6 min-w-0">
                  <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h3 className="text-sm font-bold text-gray-900 m-0 mb-3 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#A00000]" />
                      Fulfillment documents
                    </h3>
                    {despatchNotes.length === 0 && invoices.length === 0 ? (
                      <p className="text-xs text-gray-500 m-0">No dispatch notes or invoices yet.</p>
                    ) : (
                      <ul className="space-y-2 m-0 p-0 list-none">
                        {despatchNotes.map((dn) => {
                          const dnId = Number(dn.id);
                          const highlighted = focusDespatchNoteId != null && dnId === focusDespatchNoteId;
                          const key = `dn-${dnId}`;
                          return (
                            <li
                              key={key}
                              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${
                                highlighted ? "border-[#A00000]/40 bg-red-50/40" : "border-gray-100 bg-gray-50/50"
                              }`}
                            >
                              <span className="font-semibold text-gray-900">
                                Dispatch · {dn.despatchNumber || `DN-${dnId}`}
                              </span>
                              <div className="flex items-center gap-1.5">
                              {onConfigureInvoiceCharges && dnId && highlighted ? (
                                <button
                                  type="button"
                                  onClick={() => onConfigureInvoiceCharges(dnId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#A00000]/30 bg-white text-[11px] font-bold text-[#A00000] hover:bg-red-50"
                                >
                                  Invoice charges
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={!dnId || downloadingKey === key}
                                onClick={async () => {
                                  if (!dnId) return;
                                  setDownloadingKey(key);
                                  try {
                                    const blob = await despatchNoteService.downloadPdfBlob(
                                      salesOrderId,
                                      undefined,
                                      dnId
                                    );
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `${dn.despatchNumber || `despatch-${dnId}`}.pdf`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                  } catch {
                                    toast.error("Failed to download dispatch PDF");
                                  } finally {
                                    setDownloadingKey(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-[11px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                PDF
                              </button>
                              </div>
                            </li>
                          );
                        })}
                        {invoices.map((inv) => {
                          const invId = Number(inv.id);
                          const key = `inv-${invId}`;
                          return (
                            <li
                              key={key}
                              className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/50 px-3 py-2 text-xs"
                            >
                              <span className="font-semibold text-gray-900">
                                Invoice · {inv.invoice_number || `INV-${invId}`}
                              </span>
                              <button
                                type="button"
                                disabled={!invId || downloadingKey === key}
                                onClick={async () => {
                                  if (!invId) return;
                                  setDownloadingKey(key);
                                  try {
                                    await invoiceService.downloadPdf(
                                      invId,
                                      `${inv.invoice_number || `invoice-${invId}`}.pdf`
                                    );
                                  } catch {
                                    toast.error("Failed to download invoice PDF");
                                  } finally {
                                    setDownloadingKey(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-[11px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                PDF
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <p className="text-[10px] text-gray-400 mt-3 mb-0">
                      Use <span className="font-semibold text-gray-500">Invoice charges</span> on a highlighted
                      dispatch row to adjust billing lines before downloading the invoice PDF.
                    </p>
                  </section>
                  <FilesAttachedCard files={files} />
                  <SummaryCard items={summaryRows} subtotal={fin.subtotalWithMarkup} />
                </div>

                <div className="flex flex-col gap-6 min-w-0">
                  <ClientDetailsCard quote={quoteLike as any} />
                  <BillingInformationCard quote={quoteLike as any} />
                  <FinancialSummaryCard subtotal={fin.subtotalWithMarkup} tax={fin.tax} total={fin.finalTotal} />
                  <NotesCard notes={order.customer_notes} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
