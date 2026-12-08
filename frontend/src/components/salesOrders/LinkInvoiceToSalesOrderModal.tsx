import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Cloud, Link2, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { invoiceService } from "../../api/invoiceService";
import type { Invoice } from "../../types/invoice.types";

type XeroLinkRow = {
  xero_invoice_id: string;
  invoice_number: string | null;
  customer_name: string | null;
  reference: string | null;
  status: "already_synced" | "new";
  mrp_invoice_id?: number;
  sales_order_id?: number | null;
};

type Selection =
  | { kind: "local"; invoiceId: number }
  | { kind: "xero"; row: XeroLinkRow };

type Props = {
  salesOrderId: number;
  salesOrderNumber?: string;
  onClose: () => void;
  onLinked: () => void;
};

function selectionKey(sel: Selection | null): string | null {
  if (!sel) return null;
  if (sel.kind === "local") return `local:${sel.invoiceId}`;
  return `xero:${sel.row.xero_invoice_id}`;
}

export const LinkInvoiceToSalesOrderModal: React.FC<Props> = ({
  salesOrderId,
  salesOrderNumber,
  onClose,
  onLinked,
}) => {
  const [search, setSearch] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [xeroRows, setXeroRows] = useState<XeroLinkRow[]>([]);
  const [xeroError, setXeroError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [saving, setSaving] = useState(false);

  const trimmedSearch = search.trim();
  const searchXero = trimmedSearch.length >= 2;

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      setXeroError(null);
      try {
        const [localRows, xeroResult] = await Promise.all([
          invoiceService.list({
            linked: "unlinked",
            search: trimmedSearch || undefined,
          }),
          searchXero
            ? invoiceService.searchXeroForLink(trimmedSearch)
            : Promise.resolve({ ok: true as const, invoices: [] as XeroLinkRow[] }),
        ]);
        if (cancelled) return;
        setInvoices(localRows);
        if (searchXero) {
          if (!xeroResult.ok) {
            setXeroRows([]);
            setXeroError((xeroResult as any).error || "Could not search Xero");
          } else {
            setXeroRows(xeroResult.invoices);
          }
        } else {
          setXeroRows([]);
        }
      } catch (err: any) {
        if (!cancelled) toast.error(err?.message || "Failed to load invoices");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, trimmedSearch ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [trimmedSearch, searchXero]);

  const localIds = useMemo(() => new Set(invoices.map((i) => i.id)), [invoices]);

  const xeroExtras = useMemo(() => {
    return xeroRows.filter((row) => {
      if (row.mrp_invoice_id && localIds.has(row.mrp_invoice_id)) return false;
      if (row.sales_order_id === salesOrderId) return false;
      return true;
    });
  }, [xeroRows, localIds, salesOrderId]);

  const hasResults = invoices.length > 0 || xeroExtras.length > 0;
  const activeKey = selectionKey(selected);

  const handleConfirm = async () => {
    if (!selected) {
      toast.error("Select an invoice");
      return;
    }
    setSaving(true);
    try {
      if (selected.kind === "local") {
        const result = await invoiceService.connectToSalesOrder(selected.invoiceId, salesOrderId);
        if (!result?.ok) {
          toast.error(result?.error || "Failed to link invoice");
          return;
        }
      } else {
        const row = selected.row;
        if (row.sales_order_id && row.sales_order_id !== salesOrderId) {
          toast.error("This invoice is linked to another sales order. Unlink it there first.");
          return;
        }
        if (row.status === "new" || !row.mrp_invoice_id) {
          const imported = await invoiceService.importOneFromXero({
            xero_invoice_id: row.xero_invoice_id,
            sales_order_id: salesOrderId,
          });
          if (!imported?.ok) {
            toast.error(imported?.error || "Failed to import invoice from Xero");
            return;
          }
        } else {
          const result = await invoiceService.connectToSalesOrder(row.mrp_invoice_id, salesOrderId);
          if (!result?.ok) {
            toast.error(result?.error || "Failed to link invoice");
            return;
          }
        }
      }
      toast.success("Invoice linked to this sales order");
      onLinked();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to link invoice");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Link Invoice</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {salesOrderNumber
                ? `Search AmpraCore or Xero for an invoice to link to ${salesOrderNumber}`
                : "Search unlinked invoices in AmpraCore or pull a match from Xero"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-gray-100 text-gray-400 hover:text-gray-700 flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-gray-50">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected(null);
              }}
              placeholder="Invoice number, customer, or Xero reference…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
            />
          </div>
          {searchXero ? (
            <p className="text-[11px] text-gray-400 mt-2 flex items-center gap-1">
              <Cloud className="w-3 h-3" />
              Also searching Xero for matching sales invoices
            </p>
          ) : (
            <p className="text-[11px] text-gray-400 mt-2">Type at least 2 characters to search Xero</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3 min-h-[200px]">
          {loading ? (
            <p className="text-sm text-gray-500 text-center py-8">Loading invoices…</p>
          ) : !hasResults ? (
            <p className="text-sm text-gray-500 text-center py-8">
              {xeroError
                ? xeroError
                : searchXero
                  ? "No matching unlinked invoices in AmpraCore or Xero. If it is linked to another sales order, unlink it there first."
                  : "No unlinked invoices in AmpraCore yet. Search by invoice number (e.g. INV-0044) to find it in Xero."}
            </p>
          ) : (
            <ul className="space-y-2">
              {invoices.map((inv) => {
                const key = `local:${inv.id}`;
                const isSelected = activeKey === key;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: "local", invoiceId: inv.id })}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        isSelected
                          ? "border-[#A00000]/40 bg-[#fdf6f6]"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <span className="text-sm font-bold text-gray-900 block">
                        {inv.invoice_number || inv.xero_invoice_number || `#${inv.id}`}
                      </span>
                      <span className="text-xs text-gray-500 block truncate">
                        {inv.customer_name || "Customer"}
                        {inv.xero_invoice_id ? " · In AmpraCore" : ""}
                        {inv.status ? ` · ${inv.status}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
              {xeroExtras.map((row) => {
                const key = `xero:${row.xero_invoice_id}`;
                const isSelected = activeKey === key;
                const blocked = Boolean(row.sales_order_id && row.sales_order_id !== salesOrderId);
                const label = row.invoice_number || row.xero_invoice_id;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={() => !blocked && setSelected({ kind: "xero", row })}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        blocked
                          ? "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
                          : isSelected
                            ? "border-[#A00000]/40 bg-[#fdf6f6]"
                            : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <span className="text-sm font-bold text-gray-900 block flex items-center gap-2">
                        {label}
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded">
                          Xero
                        </span>
                        {row.status === "new" ? (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                            Import
                          </span>
                        ) : null}
                      </span>
                      <span className="text-xs text-gray-500 block truncate">
                        {row.customer_name || "Customer"}
                        {row.reference ? ` · Ref: ${row.reference}` : ""}
                        {blocked ? " · Linked to another sales order" : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected || saving}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-[#A00000] text-white disabled:opacity-50"
          >
            <Link2 className="w-4 h-4" />
            {saving ? "Linking…" : "Confirm link"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
