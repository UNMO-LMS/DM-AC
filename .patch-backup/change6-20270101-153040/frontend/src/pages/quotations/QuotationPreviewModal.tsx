import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import type { AdditionalCost, Quotation, QuotationLineItem } from "../../types/quotation.types";
import { computeQuotationFinancials, resolveLineRawTotal } from "../../lib/quotationMath";
import { resolveCatalogImageStoragePath } from "../../lib/itemDetailUtils";
import { formatCustomerFacingLineNotes } from "../../lib/temporaryCatalogItemNotes";
import { QuotationPreviewHeader } from "../../components/quotations/QuotationPreviewHeader";
import {
  BillingInformationCard,
  ClientDetailsCard,
  DeliverablesTimelineCard,
  FilesAttachedCard,
  FinancialSummaryCard,
  NotesCard,
  SummaryCard,
  type PreviewItemRow,
} from "../../components/quotations/previewCards";
import { QuotationLinkageAuditPanel } from "../../components/quotations/QuotationLinkageAuditPanel";
import type { QuotationFile } from "./QuotationDocuments";

interface Props {
  quotationId: number;
  onClose: () => void;
}

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";
const uid = () => Math.random().toString(36).slice(2, 10);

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

function resolveLineMarkup(item: any): number {
  const explicit = Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? 0);
  return Number.isFinite(explicit) && explicit > 0 ? explicit : 0;
}

function computeMarkupInclusiveTotal(item: QuotationLineItem): number {
  const rawSubtotal = resolveLineRawTotal(item);
  const pct = resolveLineMarkup(item);
  return Math.round(rawSubtotal * (1 + pct / 100) * 100) / 100;
}

function computeCompletionPercentage(q: Quotation): number {
  const checks: boolean[] = [
    Boolean(q.quotation_number),
    Boolean(q.customer?.customerName || q.customer_name),
    Boolean(q.customer_email || q.customer?.emailAddress),
    Boolean(q.customer_phone || q.customer?.phoneNo),
    Boolean(q.customer_address || q.customer?.billingAddress || q.customer?.address),
    Boolean(q.payment_terms || q.customer?.paymentTerms),
    Boolean(q.quoted_date),
    Boolean(q.expiration_date),
    Boolean(q.items && q.items.length > 0),
    Boolean(q.total_amount != null || q.subtotal != null),
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

export const QuotationPreviewModal: React.FC<Props> = ({ quotationId, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [quote, setQuote] = useState<Quotation | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const q = await quotationService.getById(quotationId);
        if (!cancelled) setQuote(q);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Failed to load quotation preview.");
        if (!cancelled) setQuote(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [quotationId]);

  const files = useMemo(() => parseAttachments(quote?.attachments || null), [quote?.attachments]);

  const { fin, summaryRows, completion } = useMemo(() => {
    if (!quote) return { fin: null as any, summaryRows: [] as PreviewItemRow[], completion: 0 };

    const items: QuotationLineItem[] = [];
    const additionalCosts: AdditionalCost[] = [];

    (quote.items || []).forEach((it) => {
      const itemId = it.itemId ?? it.item_id ?? it.item?.id ?? null;
      const subtitle = it.item_subtitle || "";

      if (!itemId && subtitle === ADDITIONAL_COST_SENTINEL) {
        additionalCosts.push({ name: it.item_title, amount: Number(it.total ?? it.price) || 0 });
        return;
      }

      items.push({
        key: uid(),
        item_title: it.item_title || it.item?.itemTitle || it.item?.itemName || "—",
        item_subtitle: subtitle && subtitle !== ADDITIONAL_COST_SENTINEL ? subtitle : "",
        notes: (it as any).notes || (it as any).item_notes || null,
        itemId,
        quantity: Number(it.quantity) || 1,
        price: Number(it.price) || 0,
        total: Number(it.total) || 0,
        markup_pct: Number(it.markup_pct ?? it.markupPct ?? it.markup_percent ?? 0) || undefined,
        is_subcontracted: Boolean(it.is_subcontracted),
        vendor_id: (it as any).vendor_id ?? null,
        lead_time: (it as any).lead_time || (it as any).leadTime || null,
        leadTime: (it as any).lead_time || (it as any).leadTime || null,
        itemImage:
          resolveCatalogImageStoragePath(it.item) ?? it.item?.itemImage ?? null,
        hasBom: true,
        hasRouting: true,
        isWon: it.isWon !== false,
      });
    });

    const normalizedItems = items.map((line) => ({ ...line, total: resolveLineRawTotal(line) }));

    const markupPct = Number(quote.markup_percent) || 0;
    const includeTax = Boolean(quote.include_tax);
    const fin = computeQuotationFinancials(normalizedItems, additionalCosts, markupPct, includeTax, {
      shippingCost: Number(quote.shipping_cost) || 0,
      certificationCharge: Number(quote.certifications_charge) || 0,
      discountAmount: Number(quote.discount) || 0,
    });

    const summaryRows: PreviewItemRow[] = [
      ...normalizedItems.map((it) => {
        const markupInclusiveTotal = computeMarkupInclusiveTotal(it);
        const rawSource = (quote.items || []).find(
          (row) =>
            String(row.item_title || row.item?.itemName || "") === String(it.item_title) &&
            Number(row.quantity) === Number(it.quantity)
        );
        const lineNotes = formatCustomerFacingLineNotes(
          {
            itemId: it.itemId,
            item: rawSource?.item,
            item_subtitle: it.item_subtitle,
            pricing_mode: (rawSource as any)?.pricing_mode ?? (rawSource as any)?.pricingMode,
            isWon: it.isWon,
          },
          (it as any).notes ||
            (it as any).item_notes ||
            (rawSource as any)?.notes ||
            (rawSource as any)?.item_notes
        );
        return {
          id: it.key,
          description: it.item_title,
          subtitle: it.item_subtitle || null,
          notes: lineNotes,
          leadTime: it.lead_time || it.leadTime || null,
          qty: Number(it.quantity) || 0,
          unitPrice: Number(it.quantity) ? markupInclusiveTotal / Number(it.quantity) : Number(it.price) || 0,
          totalPrice: markupInclusiveTotal,
        };
      }),
      ...additionalCosts.map((c, idx) => ({
        id: `ac-${idx}`,
        description: `${c.name} (Additional Cost)`,
        qty: 1,
        unitPrice: Number(c.amount) || 0,
        totalPrice: Number(c.amount) || 0,
      })),
    ];

    return { fin, summaryRows, completion: computeCompletionPercentage(quote) };
  }, [quote]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden border border-white/30 flex flex-col">
        {/* Sticky close bar — sits above scrollable content, never overlaps */}
        <div className="flex justify-end px-4 pt-3 pb-1 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-black text-white hover:bg-gray-800 transition-colors shadow-sm"
            aria-label="Close preview"
            title="Close"
          >
            <X size={16} strokeWidth={2.5} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6 md:px-8 md:pb-8 flex-1 min-h-0">
          {loading ? (
            <div className="flex items-center justify-center min-h-[50vh]">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
            </div>
          ) : !quote || !fin ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
              <div className="text-lg font-semibold text-gray-900 mb-2">Preview not available</div>
              <div className="text-sm text-gray-500">We couldn't load this quotation.</div>
            </div>
          ) : (
            <>
              <QuotationPreviewHeader quote={quote} completionPercentage={completion} />

              <div className="mb-6">
                <QuotationLinkageAuditPanel quotationId={quote.id} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_520px] gap-6">
                <div className="flex flex-col gap-6 min-w-0">
                  <FilesAttachedCard files={files} />
                  <SummaryCard items={summaryRows} subtotal={fin.subtotalWithMarkup} />
                  <DeliverablesTimelineCard quote={quote} />
                </div>

                <div className="flex flex-col gap-6 min-w-0">
                  <ClientDetailsCard quote={quote} />
                  <BillingInformationCard quote={quote} />
                  <FinancialSummaryCard subtotal={fin.subtotalWithMarkup} tax={fin.tax} total={fin.finalTotal} />
                  <NotesCard notes={quote.customer_notes} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
