import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Download, Filter, Search, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";
import { itemService } from "../../../api/itemService";
import { formatItemCurrency, formatItemDate } from "../../../lib/itemDetailUtils";
import { exportToCsv } from "../../../lib/exportCsv";
import type { CatalogItem } from "../../../types/item.types";

interface Props {
  item: CatalogItem;
}

const PAGE_SIZE = 10;

/** Normalize GET /api/items/:id/quotations payload (flat) + legacy nested shapes. */
function quotationId(q: any): number | undefined {
  const id = q?.id ?? q?.quotationId ?? q?.quotation?.id;
  return id != null && !Number.isNaN(Number(id)) ? Number(id) : undefined;
}

function quotationNumber(q: any): string {
  const num =
    q?.quotationNumber ||
    q?.quoteNumber ||
    q?.quotation?.quotation_number ||
    q?.quotation?.quoteNumber;
  if (num) return String(num).startsWith("#") ? String(num) : `#${num}`;
  const id = quotationId(q);
  return id != null ? `#Q-${id}` : "—";
}

function customerName(q: any): string {
  return q?.customerName || q?.quotation?.customer?.name || q?.quotation?.customer_name || "—";
}

function quoteDate(q: any): string | null | undefined {
  return q?.quotedDate || q?.quotation?.quoted_date || q?.quotation?.createdAt || q?.createdAt;
}

function validUntil(q: any): string | null | undefined {
  return q?.expirationDate || q?.quotation?.expiration_date || q?.quotation?.validUntil || q?.deliveryDate;
}

function quantity(q: any): number {
  return Number(q?.itemQuantity ?? q?.quantity) || 0;
}

function unitPrice(q: any): number {
  return Number(q?.itemPrice ?? q?.unitPrice ?? q?.price) || 0;
}

function lineTotal(q: any): number {
  const total = q?.itemTotal;
  if (total != null && !Number.isNaN(Number(total))) return Number(total);
  return quantity(q) * unitPrice(q);
}

function statusLabel(q: any): string {
  return q.quotation?.status || q.status || "Pending";
}

function isCompletedStatus(status: string) {
  const s = status.toLowerCase();
  return s === "completed" || s === "accepted" || s === "active";
}

export const ItemDetailQuotationsTab: React.FC<Props> = ({ item }) => {
  const [quotations, setQuotations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending">("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await itemService.getQuotations(item.id);
        if (!cancelled) setQuotations(data || []);
      } catch (err) {
        console.error(err);
        if (!cancelled) toast.error("Failed to load quotations");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, item.id]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quotations.filter((q) => {
      const status = statusLabel(q);
      if (statusFilter === "active" && !isCompletedStatus(status)) return false;
      if (statusFilter === "pending" && isCompletedStatus(status)) return false;
      if (!term) return true;
      const hay = [customerName(q), quotationNumber(q), quotationId(q), status]
        .filter((v) => v != null && v !== "—")
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }, [quotations, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const from = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const to = Math.min(safePage * PAGE_SIZE, filtered.length);

  const handleExport = () => {
    if (!filtered.length) {
      toast.error("No quotations to export");
      return;
    }
    exportToCsv(`item-${item.id}-quotations`, filtered, [
      { header: "Customer", value: (q) => customerName(q) },
      { header: "Quotation #", value: (q) => quotationNumber(q) },
      { header: "Quote Date", value: (q) => formatItemDate(quoteDate(q)) },
      { header: "Valid Until", value: (q) => formatItemDate(validUntil(q)) },
      { header: "Quantity", value: (q) => quantity(q) },
      { header: "Unit Price", value: (q) => unitPrice(q) },
      { header: "Status", value: (q) => statusLabel(q) },
      { header: "Total Price", value: (q) => lineTotal(q) },
    ]);
    toast.success(`Exported ${filtered.length} quotation(s)`);
  };

  if (loading) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="bg-transparent flex flex-col gap-6 min-h-[400px]">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-[#1F192F]">Quotations</h3>
          <p className="text-sm text-gray-500 mt-1">Quotations linked to this item.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              className="flex items-center gap-2 px-4 py-2 bg-[#F0F0F0] text-gray-700 text-sm font-semibold rounded-full hover:bg-[#E5E5E5] transition-colors"
            >
              <Filter className="w-4 h-4" />
              {statusFilter === "all" ? "Filter" : statusFilter === "active" ? "Active" : "Pending"}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${filterOpen ? "rotate-180" : ""}`} />
            </button>
            {filterOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white border border-gray-100 rounded-xl shadow-lg z-20 overflow-hidden">
                {[
                  { value: "all" as const, label: "All Statuses" },
                  { value: "active" as const, label: "Active" },
                  { value: "pending" as const, label: "Pending" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.value);
                      setFilterOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 ${
                      statusFilter === opt.value ? "text-[#A00000] font-bold bg-red-50/50" : "text-gray-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 bg-[#F0F0F0] text-gray-700 text-sm font-semibold rounded-full hover:bg-[#E5E5E5] transition-colors"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="relative w-full max-w-md">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Quick Search"
          className="block w-full pl-5 pr-10 py-2.5 border border-gray-200 shadow-sm rounded-full text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-300/60 bg-white"
        />
        <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
          <Search className="h-4 w-4 text-gray-400" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-white border-b border-gray-200">
              <tr>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Customer</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Quotation #</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Quote Date</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Valid Until</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Quantity</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Unit Price</th>
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="text-right px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Total Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                    No quotations found for this item.
                  </td>
                </tr>
              ) : (
                pageRows.map((q: any, index: number) => {
                  const qty = quantity(q);
                  const price = unitPrice(q);
                  const total = lineTotal(q);
                  const status = statusLabel(q);
                  const completed = isCompletedStatus(status);
                  const id = quotationId(q);
                  const rowKey = q.quotationItemId ?? id ?? index;

                  return (
                    <tr
                      key={rowKey}
                      className={index % 2 === 0 ? "bg-white hover:bg-gray-50" : "bg-gray-50/50 hover:bg-gray-50"}
                    >
                      <td className="px-6 py-4 font-semibold text-[#1F192F]">{customerName(q)}</td>
                      <td className="px-6 py-4 text-[#BF0B1B] font-semibold">
                        {id != null ? (
                          <Link to={`/quotations/edit/${id}`} className="hover:underline">
                            {quotationNumber(q)}
                          </Link>
                        ) : (
                          quotationNumber(q)
                        )}
                      </td>
                      <td className="px-6 py-4 text-gray-600 font-medium">{formatItemDate(quoteDate(q))}</td>
                      <td className="px-6 py-4 text-gray-600 font-medium">{formatItemDate(validUntil(q))}</td>
                      <td className="px-6 py-4 text-gray-900 font-semibold">{qty}</td>
                      <td className="px-6 py-4 text-gray-900 font-semibold">{formatItemCurrency(price)}</td>
                      <td className="px-6 py-4">
                        {completed ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-600" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-100 text-yellow-700 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-yellow-600" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right text-gray-900 font-bold">{formatItemCurrency(total)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <span className="text-sm font-medium text-gray-500">
            Showing {from}-{to} of {filtered.length} Quotations
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 flex items-center justify-center rounded border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              {"<"}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .map((p, idx, arr) => (
                <React.Fragment key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 ? (
                    <span className="text-gray-400 text-xs px-1">…</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setPage(p)}
                    className={`w-8 h-8 flex items-center justify-center rounded text-sm font-medium ${
                      p === safePage
                        ? "bg-[#BF0B1B] text-white"
                        : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {p}
                  </button>
                </React.Fragment>
              ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 flex items-center justify-center rounded border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              {">"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
