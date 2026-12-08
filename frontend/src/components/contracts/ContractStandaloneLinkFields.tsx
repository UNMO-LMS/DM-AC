import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { quotationService } from "../../api/quotationService";

const inputClass =
  "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]";

type Props = {
  orderNo: string;
  customerRfq: string;
  partNo: string;
  disabled?: boolean;
  onOrderNoChange: (value: string) => void;
  onCustomerRfqChange: (value: string) => void;
  onPartNoChange: (value: string) => void;
};

export const ContractStandaloneLinkFields: React.FC<Props> = ({
  orderNo,
  customerRfq,
  partNo,
  disabled,
  onOrderNoChange,
  onCustomerRfqChange,
  onPartNoChange,
}) => {
  const [partQuery, setPartQuery] = useState(partNo);
  const [suggestions, setSuggestions] = useState<
    { id: number; label: string; name: string; subtitle: string; itemId: string }[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPartQuery(partNo);
  }, [partNo]);

  useEffect(() => {
    const q = partQuery.trim();
    if (q.length < 1) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    quotationService.searchItems(q, false).then((rows) => {
      if (cancelled) return;
      setSuggestions(
        rows.slice(0, 10).map((r) => {
          const name = r.itemName || r.itemTitle || "";
          const subtitle = r.itemSubtitle || "";
          const itemId = r.itemId || "";
          // Prioritize part name and subtitle over internal system itemId
          const label = name || subtitle || itemId || String(r.id);
          return {
            id: r.id,
            label,
            name,
            subtitle,
            itemId,
          };
        })
      );
    }).catch(() => setSuggestions([]));
    return () => {
      cancelled = true;
    };
  }, [partQuery]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !panelRef.current?.contains(t)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <>
      <div>
        <label className="block text-sm font-semibold text-gray-700">Quotation ID</label>
        <input
          type="text"
          value={orderNo}
          disabled={disabled}
          onChange={(e) => onOrderNoChange(e.target.value)}
          placeholder="Type quotation reference manually…"
          className={inputClass}
        />
        <p className="text-[11px] text-gray-500 mt-1">
          Standalone entry — not linked to a quotation or sales order in the system.
        </p>
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700">Customer RFQ</label>
        <input
          type="text"
          value={customerRfq}
          disabled={disabled}
          onChange={(e) => onCustomerRfqChange(e.target.value)}
          placeholder="Customer RFQ reference…"
          className={inputClass}
        />
      </div>

      <div ref={wrapRef} className="relative">
        <label className="block text-sm font-semibold text-gray-700">Part number</label>
        <input
          type="text"
          value={partQuery}
          disabled={disabled}
          onChange={(e) => {
            setPartQuery(e.target.value);
            onPartNoChange(e.target.value);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          placeholder="Search catalog items…"
          className={inputClass}
          autoComplete="off"
        />
        {showSuggestions && partQuery.trim().length >= 1 && suggestions.length > 0
          ? createPortal(
              <div
                ref={panelRef}
                role="listbox"
                className="fixed z-[10050] bg-white border border-[#e6e4e2] rounded-xl shadow-2xl max-h-60 overflow-y-auto py-1 ring-1 ring-black/5"
                style={{
                  top: (wrapRef.current?.getBoundingClientRect().bottom ?? 0) + 6,
                  left: wrapRef.current?.getBoundingClientRect().left ?? 0,
                  width: Math.max(wrapRef.current?.getBoundingClientRect().width ?? 320, 320),
                }}
              >
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPartNoChange(s.label);
                      setPartQuery(s.label);
                      setShowSuggestions(false);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-[#fdf6f6] border-b border-gray-50 last:border-0 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[13px] font-semibold text-gray-900 truncate block">
                          {s.name || s.label}
                        </span>
                        {s.subtitle && s.subtitle !== s.name ? (
                          <span className="text-[11px] text-gray-500 truncate block mt-0.5">
                            {s.subtitle}
                          </span>
                        ) : null}
                      </div>
                      {s.itemId ? (
                        <span className="text-[10px] font-mono text-gray-400 shrink-0 bg-gray-100 px-1.5 py-0.5 rounded">
                          {s.itemId}
                        </span>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>,
              document.body
            )
          : null}
      </div>
    </>
  );
};
