# change3 - Item ke Quotations tab ko Transaction Ledger jaisa card (i button ke saath). Sirf frontend.
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change3.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$rel = 'frontend\src\components\items\detail\ItemDetailQuotationsTab.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path $path)) { throw "$rel nahi mili. Script Code2 folder se chalayein." }

$code = @'
import React, { useEffect, useMemo, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import { Link } from "react-router-dom";
import { Download, Filter, Search, ChevronDown, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "../../ui/pagination";
import toast from "react-hot-toast";
import { itemService } from "../../../api/itemService";
import { formatItemCurrency, formatItemDate } from "../../../lib/itemDetailUtils";
import { exportToCsv } from "../../../lib/exportCsv";
import type { CatalogItem } from "../../../types/item.types";

interface Props {
  item: CatalogItem;
}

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
  return id != null ? `#Q-${id}` : "\u2014";
}

function customerName(q: any): string {
  return q?.customerName || q?.quotation?.customer?.name || q?.quotation?.customer_name || "\u2014";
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

const time = (v?: string | null) => new Date(v || 0).getTime() || 0;

const COLUMNS: { label: string; right?: boolean; value: (q: any) => string | number }[] = [
  { label: "Customer", value: customerName },
  { label: "Quotation #", value: quotationNumber },
  { label: "Quote Date", value: (q) => time(quoteDate(q)) },
  { label: "Valid Until", value: (q) => time(validUntil(q)) },
  { label: "Quantity", value: quantity, right: true },
  { label: "Unit Price", value: unitPrice, right: true },
  { label: "Status", value: statusLabel },
  { label: "Total Price", value: lineTotal, right: true },
];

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
        .filter((v) => v != null && v !== "\u2014")
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }, [quotations, search, statusFilter]);

  const [sort, setSort] = useState<{ label: string; asc: boolean } | null>(null);
  const [pageSize, setPageSize] = useState(10);

  // sort na chuna ho to server wali tarteeb rehti hai
  const sortColumn = COLUMNS.find((c) => c.label === sort?.label);
  const sorted =
    sort && sortColumn
      ? [...filtered].sort((a, b) => {
          const x = sortColumn.value(a);
          const y = sortColumn.value(b);
          const result =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return sort.asc ? result : -result;
        })
      : filtered;

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);
  const from = sorted.length === 0 ? 0 : start + 1;
  const to = start + pageRows.length;
  const firstPage = Math.max(1, Math.min(safePage - 2, totalPages - 4));
  const pageItems = Array.from({ length: Math.min(5, totalPages) }, (_, i) => ({ label: firstPage + i, targetPage: firstPage + i }));
  const cell = (label: string, extra = "") =>
    `border-r border-slate-200 last:border-r-0 px-4 py-3 ${sort?.label === label ? "bg-[#A00000]/[0.05]" : ""} ${extra}`;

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
      <ItemTabSkeleton tab="quotations" />
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col min-h-[300px]">
      <div className="px-3.5 py-2.5 min-h-[57px] flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
        <div className="flex items-center gap-2">
          <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Quotations</h3>
          <span className="group relative inline-flex">
            <button
              type="button"
              aria-label="About Quotations"
              aria-describedby="quotations-info"
              className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
            >
              i
            </button>
            <span
              id="quotations-info"
              role="tooltip"
              className="pointer-events-none invisible absolute left-1/2 top-full z-20 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
            >
              Quotations linked to this item.
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-50 transition-colors"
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
            className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="px-3.5 py-2.5 border-b border-[#CBD5E1]">
        <div className="relative w-full max-w-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Quick Search"
            className="block w-full pl-3 pr-10 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/15 focus:border-[#A00000] bg-white"
          />
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

        <div className="ledger-scroll overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-slate-50 border-b border-[#CBD5E1]">
              <tr>
                {COLUMNS.map(({ label, right }) => {
                  const active = sort?.label === label;
                  const Icon = !active ? ArrowUpDown : sort?.asc ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={label}
                      aria-sort={active ? (sort?.asc ? "ascending" : "descending") : "none"}
                      className={`border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSort({ label, asc: active ? !sort?.asc : true });
                          setPage(1);
                        }}
                        className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase hover:text-[#A00000] ${
                          right ? "justify-end" : "justify-start"
                        } ${active ? "text-[#A00000]" : "text-slate-500"}`}
                      >
                        {label}
                        <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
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
                      className="hover:bg-slate-50"
                    >
                      <td className={cell("Customer", "whitespace-nowrap font-semibold text-[#1F192F]")}>{customerName(q)}</td>
                      <td className={cell("Quotation #", "whitespace-nowrap text-[#BF0B1B] font-semibold")}>
                        {id != null ? (
                          <Link to={`/quotations/edit/${id}`} className="hover:underline">
                            {quotationNumber(q)}
                          </Link>
                        ) : (
                          quotationNumber(q)
                        )}
                      </td>
                      <td className={cell("Quote Date", "text-gray-600")}>{formatItemDate(quoteDate(q))}</td>
                      <td className={cell("Valid Until", "text-gray-600")}>{formatItemDate(validUntil(q))}</td>
                      <td className={cell("Quantity", "text-right tabular-nums")}>{qty}</td>
                      <td className={cell("Unit Price", "text-right tabular-nums")}>{formatItemCurrency(price)}</td>
                      <td className={cell("Status", "")}>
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
                      <td className={cell("Total Price", "text-right font-semibold tabular-nums")}>{formatItemCurrency(total)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white rounded-b-xl px-6 py-3 md:flex-row">
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span>
              Showing {from}-{to} of {filtered.length} Quotations
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-sm"
            >
              {[10, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
          <BoxedPager page={safePage} total={totalPages} items={pageItems} onPage={setPage} />
        </div>
    </div>
  );
};
'@

[IO.File]::WriteAllText($path, $code.Replace("`r`n", "`n") + "`n", (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Updated: $rel" -ForegroundColor Green

if (-not $NoBuild) {
  Push-Location (Join-Path $root 'frontend')
  try {
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw 'Build fail hui. Upar wala error bhejein.' }
  } finally { Pop-Location }
}
Write-Host 'change3 apply ho gaya.' -ForegroundColor Green