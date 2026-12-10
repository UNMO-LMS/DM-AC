import React from "react";
import { computeQuotationFinancials, formatMoney, resolveLineRawTotal } from "../../lib/quotationMath";
import type { AdditionalCost, QuotationLineItem } from "../../types/quotation.types";

export interface QuotationDocumentData {
  quotationNumber: string;
  status?: string;
  quotationType?: string;
  currencyCode?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  salesPerson?: string;
  paymentTerms?: string;
  quotedDate?: string;
  expirationDate?: string;
  notes?: string;
  items: QuotationLineItem[];
  additionalCosts: AdditionalCost[];
  markupPct: number;
  includeTax: boolean;
}

function resolveLineMarkupPct(item: { markup_pct?: number | null; markupPct?: number | null; markup_percent?: number | null }, fallbackPct: number): number {
  const explicit = Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? 0);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  return Number(fallbackPct) || 0;
}

function computeLineSubtotalWithMarkup(item: QuotationLineItem, fallbackPct: number): number {
  const rawSubtotal = resolveLineRawTotal(item);
  const pct = resolveLineMarkupPct(item, fallbackPct);
  return Math.round(rawSubtotal * (1 + pct / 100) * 100) / 100;
}

/** Branded, printable quotation document used for Preview / Email / PDF.
 *  Markup is distributed proportionally across line items so the printed unit
 *  prices roll up to the markup-inclusive subtotal (matches the legacy PDF). */
export const QuotationDocument = React.forwardRef<HTMLDivElement, { data: QuotationDocumentData }>(
  ({ data }, ref) => {
    const fin = computeQuotationFinancials(
      data.items,
      data.additionalCosts,
      data.markupPct,
      data.includeTax
    );
    const lineWithMarkup = (item: QuotationLineItem) =>
      computeLineSubtotalWithMarkup(item, data.markupPct);

    return (
      <div
        ref={ref}
        style={{ width: 794, fontFamily: "Arial, sans-serif", color: "#1F2937" }}
        className="bg-white"
      >
        {/* Header band */}
        <div className="flex items-center justify-between px-10 py-7 bg-[#A00000] text-white">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">QUOTATION</h1>
            <p className="text-sm opacity-90 mt-1">{data.quotationNumber}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">Steel Industries</p>
            <p className="opacity-90">B2B Manufacturing</p>
          </div>
        </div>

        <div className="px-10 py-8">
          {/* Parties */}
          <div className="grid grid-cols-2 gap-8 mb-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-2">
                Quotation For
              </p>
              <p className="font-semibold text-gray-900">{data.customerName || "—"}</p>
              {data.customerAddress && <p className="text-sm text-gray-600">{data.customerAddress}</p>}
              {data.customerEmail && <p className="text-sm text-gray-600">{data.customerEmail}</p>}
              {data.customerPhone && <p className="text-sm text-gray-600">{data.customerPhone}</p>}
            </div>
            <div className="text-sm">
              <Row label="Issue Date" value={data.quotedDate || "—"} />
              <Row label="Expiry Date" value={data.expirationDate || "—"} />
              <Row label="Sales Owner" value={data.salesPerson || "—"} />
              <Row label="Payment Terms" value={data.paymentTerms || "—"} />
              {data.status && <Row label="Status" value={data.status} />}
              {data.quotationType && <Row label="Type" value={data.quotationType} />}
              {data.currencyCode && <Row label="Currency" value={data.currencyCode} />}
            </div>
          </div>

          {/* Items table */}
          <table className="w-full text-sm border-collapse mb-6">
            <thead>
              <tr className="bg-gray-100 text-gray-600 text-[11px] uppercase tracking-wide">
                <th className="text-left py-2.5 px-3">#</th>
                <th className="text-left py-2.5 px-3">Item</th>
                <th className="text-center py-2.5 px-3">Qty</th>
                <th className="text-right py-2.5 px-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((it: any, i) => (
                <tr key={it.key} className="border-b border-gray-100">
                  <td className="py-2.5 px-3 text-gray-500">
                    {String(i + 1).padStart(2, "0")}
                    {data.status === "partially won" && (
                      <span className={`ml-1.5 inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide ${it.isWon === false
                          ? "bg-gray-100 text-gray-400"
                          : "bg-emerald-100 text-emerald-700"
                        }`}>
                        {it.isWon === false ? "Not Won" : "Won"}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-medium text-gray-900">{it.item_title}</p>
                    {it.item_subtitle && <p className="text-xs text-gray-500">{it.item_subtitle}</p>}
                    {(it as any).notes && String((it as any).notes).trim() && (
                      <p className="text-[11px] text-amber-900 bg-amber-50 border-l-2 border-amber-500 px-2 py-1 mt-1.5 rounded-r">
                        <span className="font-bold uppercase text-[10px] text-amber-700 mr-1">Note:</span>
                        {String((it as any).notes).trim()}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center text-gray-700">{it.quantity}</td>
                  <td className="py-2.5 px-3 text-right text-gray-900">
                    {it.isWon === false ? <span className="text-gray-400 line-through">{formatMoney(lineWithMarkup(it.total))}</span> : formatMoney(lineWithMarkup(it.total))}
                  </td>
                </tr>
              ))}
              {data.additionalCosts.map((c, i) => (
                <tr key={`ac-${i}`} className="border-b border-gray-100">
                  <td className="py-2.5 px-3 text-gray-500">—</td>
                  <td className="py-2.5 px-3 font-medium text-gray-900" colSpan={2}>
                    {c.name} <span className="text-xs text-gray-400">(Additional Cost)</span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-gray-900">{formatMoney(c.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-72 text-sm space-y-2">
              <Row label="Subtotal (inc. markup)" value={formatMoney(fin.subtotalWithMarkup)} />
              {data.status === "partially won" && (() => {
                const wonItems = data.items.filter((it: any) => it.isWon !== false);
                const wonFin = computeQuotationFinancials(wonItems, data.additionalCosts, data.markupPct, false);
                return (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>Won Items Subtotal</span>
                    <span>{formatMoney(wonFin.subtotalWithMarkup)}</span>
                  </div>
                );
              })()}
              {data.includeTax && <Row label="Tax (20%)" value={formatMoney(fin.tax)} />}
              <div className="flex items-center justify-between bg-[#111827] text-white rounded-lg px-4 py-3 mt-2">
                <span className="font-medium">Final Quotation</span>
                <span className="text-lg font-bold">{formatMoney(fin.grandTotal)}</span>
              </div>
            </div>
          </div>

          {data.notes && (
            <div className="mt-8">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1">Notes</p>
              <p className="text-sm text-gray-600 whitespace-pre-line">{data.notes}</p>
            </div>
          )}

          <p className="mt-10 text-[11px] text-gray-400 border-t border-gray-100 pt-4">
            This quotation is valid until the expiry date stated above. Prices are subject to change
            thereafter. All work carried out in accordance with our standard terms and conditions.
          </p>
        </div>
      </div>
    );
  }
);
QuotationDocument.displayName = "QuotationDocument";

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between py-0.5">
    <span className="text-gray-400">{label}</span>
    <span className="text-gray-800 font-medium">{value}</span>
  </div>
);
