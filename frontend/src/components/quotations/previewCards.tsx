import React from "react";
import { Calendar, Copy, CreditCard, Paperclip, StickyNote, User } from "lucide-react";
import type { Quotation } from "../../types/quotation.types";
import { formatMoney } from "../../lib/quotationMath";
import { AccentCard } from "./AccentCard";
import type { QuotationFile } from "../../pages/quotations/QuotationDocuments";

function EmptyStateBox({ title, subtitle }: { title: string; subtitle: React.ReactNode }) {
  return (
    <div className="border border-dashed border-gray-300 bg-[#F8F8F8] rounded-3xl py-10 px-6 flex flex-col items-center justify-center text-center">
      <p className="text-gray-400 text-lg font-medium">{title}</p>
      <p className="text-gray-300 text-sm mt-1">{subtitle}</p>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm gap-4">
      <span className="font-semibold text-gray-900">{label}</span>
      <span className="text-gray-500 text-right break-words">{value}</span>
    </div>
  );
}

export function FilesAttachedCard({
  files,
}: {
  files: QuotationFile[];
}) {
  return (
    <AccentCard
      accentColor="#005FDB"
      title="Files Attached"
      icon={<Paperclip className="w-5 h-5 text-[#005FDB]" />}
    >
      {files.length === 0 ? (
        <EmptyStateBox
          title="No files attached yet"
          subtitle={
            <>
              No files attached.
            </>
          }
        />
      ) : (
        <div className="space-y-2">
          {files.map((f, i) => (
            <a
              key={`${f.path}-${i}`}
              href={`/${String(f.path || "").replace(/^\//, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block bg-white border border-gray-100 rounded-xl px-4 py-3 hover:border-[#A00000]/30 hover:bg-gray-50 transition-colors"
            >
              <div className="text-sm font-semibold text-gray-800 truncate">{f.name}</div>
              <div className="text-xs text-gray-400 truncate">{f.path}</div>
            </a>
          ))}
        </div>
      )}
    </AccentCard>
  );
}

export type PreviewItemRow = {
  id: string;
  description: string;
  subtitle?: string | null;
  notes?: string | null;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  leadTime?: string | null;
};

export function SummaryCard({
  items,
  subtotal,
}: {
  items: PreviewItemRow[];
  subtotal: number;
}) {
  return (
    <AccentCard
      accentColor="#6F00B9"
      title="Summary"
      icon={<Copy className="w-5 h-5 text-[#6F00B9]" />}
    >
      <div className="rounded-2xl border border-gray-100 overflow-hidden">
        <div className="bg-[#A00000]/10 px-4 py-3 grid grid-cols-[30px_1fr_90px_60px_95px_95px] text-sm font-semibold text-gray-600">
          <span>#</span>
          <span>Item Description</span>
          <span>Lead Time</span>
          <span>Qty</span>
          <span>Unit Price</span>
          <span>Total Price</span>
        </div>

        {items.length === 0 ? (
          <div className="px-4 py-8 text-center text-gray-400 text-sm">No items added.</div>
        ) : (
          items.map((item, i) => (
            <div
              key={item.id}
              className="px-4 py-3 grid grid-cols-[30px_1fr_90px_60px_95px_95px] items-center text-sm border-t border-gray-50"
            >
              <span className="text-gray-900">{i + 1}</span>
              <div className="pr-2">
                <div className="text-gray-900 font-semibold text-[13px]">{item.description}</div>
                {item.subtitle && (
                  <div className="text-gray-500 text-[11px] mt-0.5 leading-tight">{item.subtitle}</div>
                )}
                {item.notes && (
                  <div className="text-amber-900 bg-amber-50/80 border-l-2 border-amber-500 px-1.5 py-0.5 rounded text-[10.5px] mt-1 inline-block">
                    <span className="font-bold text-amber-700 uppercase text-[9.5px] mr-1">Note:</span>
                    {item.notes}
                  </div>
                )}
              </div>
              <span className="text-gray-500 font-medium text-xs truncate">{item.leadTime || "—"}</span>
              <span className="text-gray-600">{item.qty}</span>
              <span className="text-gray-600">{item.unitPrice.toFixed(2)}</span>
              <span className="text-gray-900 font-semibold">{item.totalPrice.toFixed(2)}</span>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between mt-4 gap-4 flex-wrap">
        <div className="text-right ml-auto">
          <span className="text-[#A00000] font-bold text-lg mr-3">Subtotal</span>
          <span className="text-gray-900 font-semibold text-lg">{subtotal.toFixed(2)}</span>
        </div>
      </div>
    </AccentCard>
  );
}

export function DeliverablesTimelineCard({ quote }: { quote: Quotation }) {
  const fmt = (d?: string | null) => {
    if (!d) return "—";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const hasAny = Boolean(quote.expiration_date || quote.quoted_date || quote.low_priority_date || quote.moderate_priority_date || quote.high_priority_date || quote.shipping_method);

  return (
    <AccentCard
      accentColor="#318C00"
      title="Deliverables Timeline"
      icon={<Calendar className="w-5 h-5 text-[#318C00]" />}
    >
      {!hasAny ? (
        <EmptyStateBox title="No timeline data yet" subtitle="Dates will appear here once set on the quotation." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
            <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
              <Calendar className="w-4 h-4" /> Expiration Date
            </div>
            <div className="text-gray-700 font-normal">{fmt(quote.expiration_date)}</div>
          </div>
          <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
            <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
              <Calendar className="w-4 h-4" /> Quoted Date
            </div>
            <div className="text-gray-700 font-normal">{fmt(quote.quoted_date)}</div>
          </div>
          {quote.low_priority_date && (
            <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
              <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
                <Calendar className="w-4 h-4" /> Low Priority Date
              </div>
              <div className="text-gray-700 font-normal">{fmt(quote.low_priority_date)}</div>
            </div>
          )}
          {quote.moderate_priority_date && (
            <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
              <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
                <Calendar className="w-4 h-4" /> Moderate Priority Date
              </div>
              <div className="text-gray-700 font-normal">{fmt(quote.moderate_priority_date)}</div>
            </div>
          )}
          {quote.high_priority_date && (
            <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
              <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
                <Calendar className="w-4 h-4" /> High Priority Date
              </div>
              <div className="text-gray-700 font-normal">{fmt(quote.high_priority_date)}</div>
            </div>
          )}
          {quote.shipping_method && (
            <div className="border border-gray-100 rounded-3xl bg-white px-5 py-4">
              <div className="flex items-center gap-2 text-gray-400 text-sm font-semibold mb-2">
                <Calendar className="w-4 h-4" /> Shipping Method
              </div>
              <div className="text-gray-700 font-normal">{quote.shipping_method}</div>
            </div>
          )}
        </div>
      )}
    </AccentCard>
  );
}

export function ClientDetailsCard({ quote }: { quote: Quotation }) {
  const custName = quote.customer?.customerName || quote.customer_name || "—";
  const status = quote.status ? quote.status.charAt(0).toUpperCase() + quote.status.slice(1) : "Draft";
  const priority = quote.priority ? quote.priority.charAt(0).toUpperCase() + quote.priority.slice(1) : "—";
  return (
    <AccentCard
      accentColor="#FF0000"
      title="Client Details"
      icon={<User className="w-5 h-5 text-[#FF0000]" />}
    >
      <DetailRow label="Customer" value={custName} />
      <DetailRow label="Status" value={status} />
      <DetailRow label="Quotation Type" value={quote.quotation_type || "—"} />
      <DetailRow label="Priority" value={priority} />
      <DetailRow label="Currency Code" value={quote.currency_code || "—"} />
      <DetailRow label="Customer Tier" value={quote.customer_tier || "—"} />
      <DetailRow label="Salesperson" value={quote.sales_person || "—"} />
      <DetailRow label="Customer Contact" value={quote.customer_phone || quote.customer?.phoneNo || "—"} />
      <DetailRow label="Customer Email" value={quote.customer_email || quote.customer?.emailAddress || "—"} />
    </AccentCard>
  );
}

export function BillingInformationCard({ quote }: { quote: Quotation }) {
  const limit = quote.customer?.creditLimit;
  return (
    <AccentCard
      accentColor="#FF6A00"
      title="Billing Information"
      icon={<CreditCard className="w-5 h-5 text-[#FF6A00]" />}
    >
      <DetailRow label="Payment" value={quote.payment_terms || "—"} />
      <DetailRow label="Billing Address" value={quote.customer_address || quote.customer?.billingAddress || quote.customer?.address || "—"} />
      <DetailRow label="Outstanding Balance" value={formatMoney(0)} />
      <DetailRow label="Credit Limit" value={limit != null ? formatMoney(Number(limit)) : "Unlimited"} />
    </AccentCard>
  );
}

export function FinancialSummaryCard({
  subtotal,
  tax,
  total,
}: {
  subtotal: number;
  tax: number;
  total: number;
}) {
  return (
    <div
      className="rounded-2xl p-6 text-white"
      style={{
        background: "rgba(192, 0, 0, 0.82)",
        boxShadow: "0px 2px 9px 1px rgba(0,0,0,0.08), inset 0px 13px 43px rgba(0,0,0,0.52)",
      }}
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
          <Copy className="w-5 h-5 text-white" />
        </div>
        <h3 className="text-[22px] font-extrabold">Financial Summary</h3>
      </div>

      <div className="flex justify-between text-sm mb-2">
        <span>Subtotal</span>
        <span className="font-semibold text-lg">{formatMoney(subtotal)}</span>
      </div>
      <div className="flex justify-between text-sm mb-4">
        <span>Tax (20%)</span>
        <span className="font-semibold text-lg">{formatMoney(tax)}</span>
      </div>
      <div className="border-t border-white/25 pt-3 flex justify-between items-end">
        <span className="text-[28px] font-extrabold">Total</span>
        <span className="text-[26px] font-extrabold">{formatMoney(total)}</span>
      </div>
    </div>
  );
}

export function NotesCard({ notes }: { notes?: string | null }) {
  return (
    <AccentCard
      accentColor="#636363"
      title="Internal Note"
      icon={<StickyNote className="w-5 h-5 text-[#636363]" />}
    >
      {notes?.trim() ? (
        <div className="border border-gray-100 rounded-2xl bg-white p-4 text-sm text-gray-600 whitespace-pre-wrap">
          {notes}
        </div>
      ) : (
        <EmptyStateBox
          title="No internal note yet"
          subtitle="Internal notes added on the document will appear here."
        />
      )}
    </AccentCard>
  );
}

