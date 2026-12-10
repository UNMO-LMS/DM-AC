import { useEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { X, Search } from "lucide-react";
import { salesOrderService } from "../../../api/salesOrderService";
import type { SalesOrder } from "../../../types/salesOrder.types";
import { quotationService } from "../../../api/quotationService";
import toast from "react-hot-toast";

type QuoteLine = {
  id: number;
  item_title: string;
  item_subtitle?: string | null;
  quantity: number;
  price: number;
  total: number;
};

interface ManualLinkSoModalProps {
  quotationId: number | string;
  onClose: () => void;
  onLinked: (salesOrder: SalesOrder, meta?: { itemsTransferred: number }) => void;
}

const money = (n: number) =>
  Number(n || 0).toLocaleString("en-GB", { style: "currency", currency: "GBP" });

export function ManualLinkSoModal({ quotationId, onClose, onLinked }: ManualLinkSoModalProps) {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [linkingId, setLinkingId] = useState<number | string | null>(null);

  const [step, setStep] = useState<"pick-so" | "pick-items">("pick-so");
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [quoteLines, setQuoteLines] = useState<QuoteLine[]>([]);
  const [selectedLineIds, setSelectedLineIds] = useState<Set<number>>(new Set());
  const [loadingLines, setLoadingLines] = useState(false);

  useEffect(() => {
    let cancelled = false;
    salesOrderService
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setOrders(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return orders;
    const q = search.toLowerCase();
    return orders.filter(
      (o) =>
        o.sales_order_number?.toLowerCase().includes(q) ||
        o.customer_name?.toLowerCase().includes(q) ||
        o.customer_po?.toLowerCase().includes(q) ||
        o.id.toString().includes(q)
    );
  }, [orders, search]);

  const openItemPicker = async (order: SalesOrder) => {
    setSelectedOrder(order);
    setLoadingLines(true);
    setStep("pick-items");
    try {
      const quotation = await quotationService.getById(quotationId);
      const lines: QuoteLine[] = (quotation.items || []).map((it: any) => {
        const qty = Number(it.quantity) || 1;
        const price = Number(it.price) || 0;
        const total = it.total != null ? Number(it.total) : price * qty;
        return {
          id: Number(it.id),
          item_title: it.item_title || it.itemTitle || "Item",
          item_subtitle: it.item_subtitle || it.itemSubtitle || null,
          quantity: qty,
          price,
          total,
        };
      });
      setQuoteLines(lines);
      setSelectedLineIds(new Set(lines.map((l) => l.id)));
      if (lines.length === 0) {
        toast.error("This quotation has no line items to transfer.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load quotation items");
      setStep("pick-so");
      setSelectedOrder(null);
    } finally {
      setLoadingLines(false);
    }
  };

  const toggleLine = (id: number) => {
    setSelectedLineIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedLineIds.size === quoteLines.length) setSelectedLineIds(new Set());
    else setSelectedLineIds(new Set(quoteLines.map((l) => l.id)));
  };

  const handleConfirmLink = async () => {
    if (!selectedOrder) return;
    if (quoteLines.length > 0 && selectedLineIds.size === 0) {
      toast.error("Select at least one quotation item to add to the sales order.");
      return;
    }
    setLinkingId(selectedOrder.id);
    try {
      const res = await quotationService.linkSalesOrder(quotationId, selectedOrder.id, {
        transfer_items: true,
        quotation_item_ids: Array.from(selectedLineIds),
      });
      const transferred = Number(res?.itemsTransferred || 0);
      toast.success(
        transferred > 0
          ? `Linked — ${transferred} item(s) added with quotation pricing`
          : "Sales Order linked successfully"
      );
      const so =
        res?.salesOrder ||
        (await salesOrderService.getById(selectedOrder.id).catch(() => selectedOrder));
      onLinked(so, { itemsTransferred: transferred });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to link Sales Order");
      setLinkingId(null);
    }
  };

  const modal = (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto font-[Nunito]">
      <div className="w-full max-w-[560px] overflow-hidden rounded-[20px] bg-white shadow-2xl flex flex-col my-auto relative z-[100000]">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h3 className="text-[18px] font-bold text-gray-900">
            {step === "pick-so" ? "Select Sales Order to Link" : "Select quotation items to add"}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === "pick-so" ? (
          <div className="p-6 flex flex-col gap-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by SO#, Customer, or PO..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-[14px] bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
              />
            </div>

            <div className="border border-gray-100 rounded-xl overflow-hidden flex flex-col h-[280px]">
              {loading ? (
                <div className="flex items-center justify-center flex-1 text-sm text-gray-500">
                  Loading orders...
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex items-center justify-center flex-1 text-sm text-gray-500">
                  No matching orders found.
                </div>
              ) : (
                <div className="overflow-y-auto flex-1 p-2 flex flex-col gap-1">
                  {filtered.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-colors"
                    >
                      <div className="min-w-0 flex-1 pr-4">
                        <div className="font-bold text-[14px] text-gray-900 flex items-center gap-2">
                          {o.sales_order_number || `SO-${o.id}`}
                          {o.status && (
                            <span className="text-[10px] uppercase tracking-wider bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                              {o.status}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-gray-500 truncate mt-0.5">
                          {o.customer_name || "Unknown Customer"}{" "}
                          {o.customer_po ? `• PO: ${o.customer_po}` : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => void openItemPicker(o)}
                        className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-[#BF0B1B] hover:bg-[#A00000] text-white rounded-md text-[13px] font-bold transition"
                      >
                        Link
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6 flex flex-col gap-4">
            <p className="text-sm text-gray-600 m-0">
              Linking to{" "}
              <strong>{selectedOrder?.sales_order_number || `SO-${selectedOrder?.id}`}</strong>.
              Choose which quotation lines to copy onto the sales order. Prices match the quotation
              exactly.
            </p>

            {loadingLines ? (
              <div className="h-40 flex items-center justify-center text-sm text-gray-500">
                Loading items…
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="self-start text-xs font-bold text-[#A00000] hover:underline"
                >
                  {selectedLineIds.size === quoteLines.length ? "Deselect all" : "Select all"}
                </button>
                <div className="max-h-64 overflow-y-auto space-y-2 border border-gray-100 rounded-xl p-2">
                  {quoteLines.map((line) => (
                    <label
                      key={line.id}
                      className="flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedLineIds.has(line.id)}
                        onChange={() => toggleLine(line.id)}
                        className="mt-1 rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-gray-900 m-0 truncate">
                          {line.item_title}
                        </p>
                        {line.item_subtitle ? (
                          <p className="text-xs text-gray-500 m-0 truncate">{line.item_subtitle}</p>
                        ) : null}
                        <p className="text-xs text-gray-600 m-0 mt-1">
                          Qty {line.quantity} · Unit {money(line.price)} · Line {money(line.total)}
                        </p>
                      </div>
                    </label>
                  ))}
                  {quoteLines.length === 0 && (
                    <p className="text-sm text-gray-500 p-3 m-0">No items on this quotation.</p>
                  )}
                </div>
              </>
            )}

            <div className="flex justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setStep("pick-so");
                  setSelectedOrder(null);
                  setLinkingId(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-gray-600 rounded-full border border-gray-200"
                disabled={linkingId !== null}
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmLink()}
                disabled={linkingId !== null || loadingLines || (quoteLines.length > 0 && selectedLineIds.size === 0)}
                className="px-5 py-2 text-sm font-bold text-white bg-[#BF0B1B] hover:bg-[#A00000] rounded-full disabled:opacity-50"
              >
                {linkingId !== null
                  ? "Linking…"
                  : `Add ${selectedLineIds.size || 0} item(s) & link`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
