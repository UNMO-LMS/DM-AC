import type { AdditionalCost, Quotation, QuotationLineItem } from "../../types/quotation.types";
import { resolveLineRawTotal } from "../../lib/quotationMath";
import { resolveCatalogImageStoragePath } from "../../lib/itemDetailUtils";
import { sanitizeQuotationLineSubtitle, formatCustomerFacingLineNotes } from "../../lib/temporaryCatalogItemNotes";
import type { QuotationDocumentData } from "./QuotationDocument";
import type { QuotationFile } from "./QuotationDocuments";
import type { PreviewItemRow } from "../../components/quotations/previewCards";

export const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";
const uid = () => Math.random().toString(36).slice(2, 10);

export const parseQuotationAttachments = (raw?: string | null): QuotationFile[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((f: unknown) =>
        typeof f === "string"
          ? { name: f.split("/").pop() || f, path: f }
          : (f as QuotationFile)
      );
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

export function buildDocDataFromQuotation(q: Quotation): QuotationDocumentData {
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
          pricing_mode: (it as { pricing_mode?: string; pricingMode?: string }).pricing_mode ?? (it as { pricingMode?: string }).pricingMode,
          isWon: it.isWon,
        },
        (it as { notes?: string; item_notes?: string }).notes ?? (it as { item_notes?: string }).item_notes
      ),
      itemId,
      quantity: Number(it.quantity) || 1,
      price: Number(it.price) || 0,
      total: Number(it.total) || 0,
      is_subcontracted: Boolean(it.is_subcontracted),
      vendor_id: (it as { vendor_id?: number | null }).vendor_id ?? null,
      itemImage: resolveCatalogImageStoragePath(it.item) ?? it.item?.itemImage ?? null,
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

export function computeQuotationCompletionPercentage(q: Quotation): number {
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

function resolveLineMarkup(item: QuotationLineItem | Record<string, unknown>, fallbackPct: number): number {
  const explicit = Number(
    (item as Record<string, unknown>).markup_pct ??
      (item as Record<string, unknown>).markupPct ??
      (item as Record<string, unknown>).markup_percent ??
      0
  );
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  return Number(fallbackPct) || 0;
}

function computeMarkupInclusiveTotal(item: QuotationLineItem, fallbackPct: number): number {
  const rawSubtotal = resolveLineRawTotal(item);
  const pct = resolveLineMarkup(item, fallbackPct);
  return Math.round(rawSubtotal * (1 + pct / 100) * 100) / 100;
}

export function buildPreviewSummaryRows(
  docData: QuotationDocumentData
): PreviewItemRow[] {
  const rows: PreviewItemRow[] = [];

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
}