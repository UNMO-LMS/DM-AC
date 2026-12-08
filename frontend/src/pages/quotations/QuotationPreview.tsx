import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { quotationService } from "../../api/quotationService";
import type { AdditionalCost, Quotation, QuotationLineItem } from "../../types/quotation.types";
import { computeQuotationFinancials, resolveLineRawTotal } from "../../lib/quotationMath";
import { resolveCatalogImageStoragePath } from "../../lib/itemDetailUtils";
import { sanitizeQuotationLineSubtitle, formatCustomerFacingLineNotes } from "../../lib/temporaryCatalogItemNotes";
import type { QuotationDocumentData } from "./QuotationDocument";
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

const capitalize = (s?: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

function resolveLineMarkup(item: any, fallbackPct: number): number {
  const explicit = Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? 0);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  return Number(fallbackPct) || 0;
}

function computeMarkupInclusiveTotal(item: QuotationLineItem, fallbackPct: number): number {
  const rawSubtotal = resolveLineRawTotal(item);
  const pct = resolveLineMarkup(item, fallbackPct);
  return Math.round(rawSubtotal * (1 + pct / 100) * 100) / 100;
}

function buildDocDataFromQuotation(q: Quotation): QuotationDocumentData {
  const items: QuotationLineItem[] = [];
  const additionalCosts: AdditionalCost[] = [];

  (q.items || []).forEach((it) => {
    const itemId = it.itemId ?? it.item_id ?? it.item?.id ?? null;
    const subtitle = sanitizeQuotationLineSubtitle(
      it.item_subtitle || "",
      (it.item as { status?: string | null } | null | undefined)?.status
    );

    if (!itemId && subtitle === ADDITIONAL_COST_SENTINEL) {
      additionalCosts.push({
        name: it.item_title,
        amount: Number(it.total ?? it.price) || 0,
      });
      return;
    }

    const line: QuotationLineItem = {
      key: uid(),
      item_title: it.item_title || it.item?.itemTitle || it.item?.itemName || "—",
      item_subtitle: subtitle && subtitle !== ADDITIONAL_COST_SENTINEL ? subtitle : "",
      notes: formatCustomerFacingLineNotes(
        {
          itemId,
          item: it.item,
          item_subtitle: it.item_subtitle,
          pricing_mode: (it as any).pricing_mode ?? (it as any).pricingMode,
          isWon: it.isWon,
        },
        (it as any).notes ?? (it as any).item_notes
      ),
      itemId,
      quantity: Number(it.quantity) || 1,
      price: Number(it.price) || 0,
      total: Number(it.total) || 0,
      is_subcontracted: Boolean(it.is_subcontracted),
      vendor_id: (it as any).vendor_id ?? null,
      itemImage:
        resolveCatalogImageStoragePath(it.item) ?? it.item?.itemImage ?? null,
      hasBom: true,
      hasRouting: true,
      isWon: it.isWon !== false,
    };
    line.total = resolveLineRawTotal(line);
    items.push(line);
  });

  return {
    quotationNumber: q.quotation_number || `QT-${q.id}`,
    status: capitalize(q.status || "Draft"),
    customerName: q.customer?.customerName || q.customer_name || "—",
    customerEmail: q.customer_email || q.customer?.emailAddress || "",
    customerPhone: q.customer_phone || q.customer?.phoneNo || "",
    customerAddress: q.customer_address || q.customer?.billingAddress || q.customer?.address || "",
    salesPerson: q.sales_person || "",
    paymentTerms: q.payment_terms || q.customer?.paymentTerms || "",
    quotedDate: (q.quoted_date || "").split("T")[0],
    expirationDate: (q.expiration_date || "").split("T")[0],
    notes: q.customer_notes || "",
    items,
    additionalCosts,
    markupPct: Number(q.markup_percent) || 0,
    includeTax: Boolean(q.include_tax),
  };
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

export const QuotationPreview: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [quote, setQuote] = useState<Quotation | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        if (!id) throw new Error("Missing quotation id");
        const q = await quotationService.getById(id);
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
  }, [id]);

  const docData = useMemo(() => (quote ? buildDocDataFromQuotation(quote) : null), [quote]);
  const fin = useMemo(() => {
    if (!docData || !quote) return null;
    return computeQuotationFinancials(docData.items, docData.additionalCosts, docData.markupPct, docData.includeTax, {
      shippingCost: Number(quote.shipping_cost) || 0,
      certificationCharge: Number(quote.certifications_charge) || 0,
      discountAmount: Number(quote.discount) || 0,
    });
  }, [docData, quote]);

  const files = useMemo(() => parseAttachments(quote?.attachments || null), [quote?.attachments]);

  const summaryRows: PreviewItemRow[] = useMemo(() => {
    const rows: PreviewItemRow[] = [];
    if (!docData) return rows;

    docData.items.forEach((it) => {
      const markupInclusiveTotal = computeMarkupInclusiveTotal(it, docData.markupPct);

      rows.push({
        id: it.key,
        description: [it.item_title, it.item_subtitle].filter(Boolean).join(" — "),
        notes: it.notes || null,
        leadTime: it.lead_time || it.leadTime || null,
        qty: Number(it.quantity) || 0,
        unitPrice: Number(it.quantity) ? markupInclusiveTotal / Number(it.quantity) : Number(it.price) || 0,
        totalPrice: markupInclusiveTotal,
      });
    });
    docData.additionalCosts.forEach((c, idx) => {
      rows.push({
        id: `ac-${idx}`,
        description: `${c.name} (Additional Cost)`,
        qty: 1,
        unitPrice: Number(c.amount) || 0,
        totalPrice: Number(c.amount) || 0,
      });
    });
    return rows;
  }, [docData]);

  const completion = quote ? computeCompletionPercentage(quote) : 0;

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (!quote || !docData || !fin) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-4 sm:p-8 max-w-[1200px] mx-auto">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <div className="text-lg font-semibold text-gray-900 mb-2">Preview not available</div>
            <div className="text-sm text-gray-500 mb-6">We couldn’t load this quotation.</div>
            <button
              onClick={() => navigate("/quotations")}
              className="px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#800000]"
            >
              Back to Quotations
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1700px] mx-auto">
        <QuotationPreviewHeader
          quote={quote}
          completionPercentage={completion}
        />

        {quote.id ? (
          <div className="mb-6">
            <QuotationLinkageAuditPanel quotationId={quote.id} />
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_520px] gap-6">
          <div className="flex flex-col gap-6 min-w-0">
            <FilesAttachedCard files={files} />
            <SummaryCard items={summaryRows} subtotal={fin.subtotalWithMarkup} />
            <DeliverablesTimelineCard quote={quote} />
          </div>

          <div className="flex flex-col gap-6 min-w-0">
            <ClientDetailsCard quote={quote} />
            <BillingInformationCard quote={quote} />
            <FinancialSummaryCard
              subtotal={fin.subtotalWithMarkup}
              tax={fin.tax}
              total={fin.finalTotal}
            />
            <NotesCard notes={quote.customer_notes} />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

