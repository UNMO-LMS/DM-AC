import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText } from "lucide-react";
import { quotationService } from "../../api/quotationService";
import type { Quotation } from "../../types/quotation.types";

interface Props {
  quotationId: number | null;
  partNo: string;
  customerId?: number | null;
  customerName?: string;
  disabled?: boolean;
  onQuotationChange: (id: number | null, quotationNumber: string | null) => void;
  onPartNoChange: (part: string) => void;
}

const inputClass =
  "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]";

const SUGGESTION_LIMIT = 8;

function resolveCustomerName(q: Quotation): string {
  return (q.customer_name || q.customer?.customerName || "").trim();
}

function belongsToCustomer(
  q: Quotation,
  customerId: number | null | undefined,
  customerName: string | undefined
): boolean {
  const hasId = customerId != null && customerId > 0;
  const name = (customerName || "").trim().toLowerCase();
  if (!hasId && !name) return true;
  if (hasId && q.customer_id === customerId) return true;
  if (hasId && q.customer?.id === customerId) return true;
  if (name) {
    const qName = resolveCustomerName(q).toLowerCase();
    if (qName && qName === name) return true;
  }
  return false;
}

function formatQuotationLabel(q: Quotation): string {
  const parts = [q.quotation_number || `QT-${q.id}`];
  const cust = resolveCustomerName(q);
  if (cust) parts.push(`— ${cust}`);
  if (q.status) parts.push(`(${q.status})`);
  return parts.join(" ");
}

function QuotationStatusBadge({ status }: { status?: string | null }) {
  const raw = (status || "Draft").trim();
  const key = raw.toLowerCase();
  let classes = "bg-gray-100 text-gray-700 border-gray-200";
  if (key === "won" || key === "approved") classes = "bg-emerald-50 text-emerald-800 border-emerald-200";
  else if (key === "rejected" || key === "cancelled") classes = "bg-red-50 text-red-800 border-red-200";
  else if (key === "sent" || key === "partially won") classes = "bg-blue-50 text-blue-800 border-blue-200";
  else if (key === "draft") classes = "bg-slate-100 text-slate-600 border-slate-200";

  return (
    <span
      className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${classes}`}
    >
      {raw}
    </span>
  );
}

function useFloatingRect(anchorRef: React.RefObject<HTMLElement | null>, open: boolean) {
  const [rect, setRect] = useState({ top: 0, left: 0, width: 0 });

  const update = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setRect({ top: r.bottom + 6, left: r.left, width: r.width });
  }, [anchorRef]);

  useEffect(() => {
    if (!open) return;
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, update]);

  return rect;
}

function SuggestionPanel({
  anchorRef,
  panelRef,
  open,
  header,
  emptyMessage,
  children,
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  panelRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
  header?: React.ReactNode;
  emptyMessage: string;
  children: React.ReactNode;
}) {
  const { top, left, width } = useFloatingRect(anchorRef, open);
  const isEmpty = React.Children.count(children) === 0;

  if (!open) return null;

  const panel = (
    <div
      ref={panelRef}
      role="listbox"
      style={{
        position: "fixed",
        top,
        left,
        width: Math.max(width, 320),
        zIndex: 10050,
      }}
      className="bg-white border border-[#e6e4e2] rounded-xl shadow-2xl overflow-hidden ring-1 ring-black/5"
    >
      {header}
      <div className="max-h-72 overflow-y-auto scrollbar-hidden py-1">
        {isEmpty ? (
          <p className="px-4 py-4 text-sm text-gray-400 text-center">{emptyMessage}</p>
        ) : (
          children
        )}
      </div>
    </div>
  );

  return createPortal(panel, document.body);
}

export const ContractQuotationLinkFields: React.FC<Props> = ({
  quotationId,
  partNo,
  customerId,
  customerName = "",
  disabled,
  onQuotationChange,
  onPartNoChange,
}) => {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotationDetail, setQuotationDetail] = useState<Quotation | null>(null);
  const [quotationSearch, setQuotationSearch] = useState("");
  const [showQuotationSuggestions, setShowQuotationSuggestions] = useState(false);
  const [showPartSuggestions, setShowPartSuggestions] = useState(false);
  const quotationWrapRef = useRef<HTMLDivElement | null>(null);
  const quotationPanelRef = useRef<HTMLDivElement | null>(null);
  const partWrapRef = useRef<HTMLDivElement | null>(null);
  const partPanelRef = useRef<HTMLDivElement | null>(null);

  const customerFilterActive = Boolean((customerId != null && customerId > 0) || customerName.trim());

  useEffect(() => {
    quotationService
      .getAll()
      .then(setQuotations)
      .catch(() => setQuotations([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!quotationId) {
      setQuotationDetail(null);
      return;
    }
    quotationService
      .getById(quotationId)
      .then(setQuotationDetail)
      .catch(() => setQuotationDetail(null));
  }, [quotationId]);

  useEffect(() => {
    if (!quotationId || !quotations.length) return;
    const q = quotations.find((x) => x.id === quotationId);
    if (q) setQuotationSearch(formatQuotationLabel(q));
  }, [quotationId, quotations]);

  useEffect(() => {
    if (!quotationId || !quotations.length) return;
    const q = quotations.find((x) => x.id === quotationId);
    if (!q || belongsToCustomer(q, customerId, customerName)) return;
    onQuotationChange(null, null);
    onPartNoChange("");
    setQuotationSearch("");
  }, [customerId, customerName, quotationId, quotations, onQuotationChange, onPartNoChange]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      const inQuotation =
        quotationWrapRef.current?.contains(t) || quotationPanelRef.current?.contains(t);
      const inPart = partWrapRef.current?.contains(t) || partPanelRef.current?.contains(t);
      if (!inQuotation) setShowQuotationSuggestions(false);
      if (!inPart) setShowPartSuggestions(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const quotationSuggestions = useMemo(() => {
    let pool = quotations.filter((quot) => belongsToCustomer(quot, customerId, customerName));
    const q = quotationSearch.trim().toLowerCase();
    if (q) {
      pool = pool.filter((quot) => {
        const num = (quot.quotation_number || "").toLowerCase();
        const cust = resolveCustomerName(quot).toLowerCase();
        const id = String(quot.id);
        const status = (quot.status || "").toLowerCase();
        return num.includes(q) || cust.includes(q) || id.includes(q) || status.includes(q);
      });
    }
    return pool
      .slice()
      .sort((a, b) => (b.quotation_number || "").localeCompare(a.quotation_number || ""))
      .slice(0, SUGGESTION_LIMIT);
  }, [quotationSearch, quotations, customerId, customerName]);

  const showQuotationPanel =
    showQuotationSuggestions &&
    !loading &&
    (quotationSearch.trim().length > 0 || customerFilterActive);

  const partOptions = useMemo(() => {
    const items = quotationDetail?.items || [];
    const labels = new Set<string>();
    for (const row of items) {
      const label =
        row.item_subtitle ||
        row.item_title ||
        row.item?.itemName ||
        row.item?.itemId;
      if (label) labels.add(String(label));
    }
    return Array.from(labels).sort();
  }, [quotationDetail]);

  const partSuggestions = useMemo(() => {
    const q = partNo.trim().toLowerCase();
    if (!q || !quotationId) return [];
    return partOptions.filter((label) => label.toLowerCase().includes(q)).slice(0, SUGGESTION_LIMIT);
  }, [partNo, partOptions, quotationId]);

  const pickQuotation = (q: Quotation) => {
    onQuotationChange(q.id, q.quotation_number ?? null);
    setQuotationSearch(formatQuotationLabel(q));
    setShowQuotationSuggestions(false);
    onPartNoChange("");
  };

  const pickPart = (label: string) => {
    onPartNoChange(label);
    setShowPartSuggestions(false);
  };

  const quotationPlaceholder = loading
    ? "Loading quotations…"
    : customerFilterActive
      ? `Search ${customerName.trim() || "this customer"}'s quotations…`
      : "Type quotation no., customer, or digits…";

  return (
    <>
      <div ref={quotationWrapRef} className="relative">
        <label className="block text-sm font-semibold text-gray-700">Order No (Quotation)</label>
        <input
          type="text"
          value={quotationSearch}
          disabled={disabled || loading}
          onChange={(e) => {
            const v = e.target.value;
            setQuotationSearch(v);
            setShowQuotationSuggestions(true);
            if (quotationId) {
              onQuotationChange(null, null);
              onPartNoChange("");
            }
          }}
          onFocus={() => setShowQuotationSuggestions(true)}
          placeholder={quotationPlaceholder}
          className={inputClass}
          autoComplete="off"
        />
        <SuggestionPanel
            open={showQuotationPanel}
            anchorRef={quotationWrapRef}
            panelRef={quotationPanelRef}
            header={
              customerFilterActive ? (
                <div className="px-3 py-2.5 bg-[#fafafa] border-b border-[#e6e4e2] text-[11px] text-[#6b6b70]">
                  Quotations for{" "}
                  <span className="font-semibold text-[#1c1c1e]">
                    {customerName.trim() || "selected customer"}
                  </span>
                  {quotationSearch.trim() ? (
                    <span className="text-gray-400"> · filtered by your search</span>
                  ) : null}
                </div>
              ) : (
                <div className="px-3 py-2.5 bg-[#fafafa] border-b border-[#e6e4e2] text-[11px] text-[#6b6b70]">
                  All quotations · type to narrow results
                </div>
              )
            }
            emptyMessage={
              customerFilterActive
                ? "No quotations for this customer match your search"
                : "No matching quotations"
            }
          >
            {quotationSuggestions.map((q) => {
              const cust = resolveCustomerName(q);
              return (
                <button
                  key={q.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pickQuotation(q);
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#fdf6f6] flex items-center gap-3 border-b border-gray-50 last:border-0 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#f2f1ef] border border-[#e6e4e2] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-[#A00000]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-gray-900 truncate m-0">
                      {q.quotation_number || `QT-${q.id}`}
                    </p>
                    {!customerFilterActive && cust ? (
                      <p className="text-[11px] text-gray-500 truncate m-0 mt-0.5">{cust}</p>
                    ) : null}
                  </div>
                  <QuotationStatusBadge status={q.status} />
                </button>
              );
            })}
        </SuggestionPanel>
        <p className="text-[11px] text-gray-500 mt-1">
          {customerFilterActive
            ? "Only quotations for the selected customer are shown."
            : "Contract review is linked to the quotation, not the sales order."}
        </p>
      </div>

      <div ref={partWrapRef} className="relative">
        <label className="block text-sm font-semibold text-gray-700">Part number</label>
        <input
          type="text"
          value={partNo}
          disabled={disabled || !quotationId}
          onChange={(e) => {
            onPartNoChange(e.target.value);
            setShowPartSuggestions(true);
          }}
          onFocus={() => {
            if (quotationId) setShowPartSuggestions(true);
          }}
          placeholder={
            !quotationId
              ? "Select a quotation first"
              : partOptions.length
                ? "Type to search parts on this quotation…"
                : "No parts on this quotation"
          }
          className={inputClass}
          autoComplete="off"
        />
        <SuggestionPanel
          open={Boolean(showPartSuggestions && quotationId && partNo.trim())}
          anchorRef={partWrapRef}
          panelRef={partPanelRef}
          emptyMessage="No matching parts on this quotation"
        >
            {partSuggestions.map((p) => (
              <button
                key={p}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickPart(p);
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-[#fdf6f6] border-b border-gray-50 last:border-0 text-[13px] font-medium text-gray-900 transition-colors truncate"
              >
                {p}
              </button>
            ))}
        </SuggestionPanel>
      </div>
    </>
  );
};
