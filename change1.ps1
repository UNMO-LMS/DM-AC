# change7 - Item ke Sales tab ka table Inventory ke Transaction Ledger jaisa (sirf frontend)
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change7.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$rel = 'frontend\src\components\items\detail\ItemDetailTabs.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path $path)) { throw "$rel nahi mili. Script Code2 folder se chalayein." }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [IO.File]::ReadAllText($path, $utf8)
if ($raw.Contains('ORDER_COLUMNS')) { Write-Host 'change7 pehle se apply hai.' -ForegroundColor Yellow; return }
$crlf = $raw.Contains("`r`n")
$script:text = $raw.Replace("`r`n", "`n")

function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $script:text.Contains($old)) { throw "Code match nahi hua: $($old.Trim().Split("`n")[0]). Kuch change nahi hua." }
  $script:text = $script:text.Replace($old, $new)
}

Swap @'
import { FileText, Download, Filter, Search, ChevronDown } from "lucide-react";
'@ @'
import { FileText, Download, Filter, Search, ChevronDown, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "../../ui/pagination";
'@
Swap @'
const PAGE_SIZE = 10;

'@ @'
const ORDER_COLUMNS: { key: keyof OrderRow; label: string; right?: boolean }[] = [
  { key: "number", label: "Order #" },
  { key: "party", label: "Party" },
  { key: "status", label: "Status" },
  { key: "sortDate", label: "Order Date" },
  { key: "sortDelivery", label: "Delivery" },
  { key: "qty", label: "Qty", right: true },
  { key: "reservedQty", label: "Reserved Qty", right: true },
  { key: "sortLine", label: "Line Total", right: true },
  { key: "sortTotal", label: "Order Total", right: true },
];

'@
Swap @'
  link: string;
};
'@ @'
  link: string;
  sortDate: number;
  sortDelivery: number;
  sortLine: number;
  sortTotal: number;
};
'@
Swap @'
    link: `/sales-orders/edit/${o.id}`,

'@ @'
    link: `/sales-orders/edit/${o.id}`,
    sortDate: new Date(o.orderDate || 0).getTime() || 0,
    sortDelivery: new Date(o.deliveryDate || 0).getTime() || 0,
    sortLine: Number(o.itemTotal ?? 0),
    sortTotal: Number(o.orderTotal ?? 0),

'@
Swap @'
        link: `/purchase-orders/edit/${o.id}`,

'@ @'
        link: `/purchase-orders/edit/${o.id}`,
        sortDate: new Date(o.orderDate || o.createdDate || 0).getTime() || 0,
        sortDelivery: new Date(o.expectedReceiveDate || o.deliveryDate || 0).getTime() || 0,
        sortLine: Number(o.itemTotal ?? o.lineTotal ?? 0),
        sortTotal: Number(o.orderTotal ?? o.totalAmount ?? 0),

'@
Swap @'
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = showToolbar
    ? filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : filtered;
  const from = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const to = Math.min(safePage * PAGE_SIZE, filtered.length);


'@ @'
  const [sort, setSort] = useState<{ key: keyof OrderRow; asc: boolean } | null>(null);
  const [pageSize, setPageSize] = useState(10);

  // sort na chuna ho to server wali tarteeb rehti hai
  const sorted = sort
    ? [...filtered].sort((a, b) => {
        const x = a[sort.key] ?? "";
        const y = b[sort.key] ?? "";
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
  // zyada pages hon to sirf current ke aas paas 5 number
  const firstPage = Math.max(1, Math.min(safePage - 2, totalPages - 4));
  const pageItems = Array.from({ length: Math.min(5, totalPages) }, (_, i) => ({ label: firstPage + i, targetPage: firstPage + i }));
  const cell = (key: keyof OrderRow, extra = "") =>
    `border-r border-slate-200 last:border-r-0 px-4 py-3 ${sort?.key === key ? "bg-[#A00000]/[0.05]" : ""} ${extra}`;


'@
Swap @'
        <div className="overflow-x-auto min-w-0 max-w-full">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order #</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Party</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order Date</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Delivery</th>
                <th className="text-[#1F192F] text-right px-4 py-3 text-xs font-semibold uppercase">Qty</th>
                <th className="text-amber-800 text-right px-4 py-3 text-xs font-bold uppercase">Reserved Qty</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Line Total</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order Total</th>
              </tr>
            </thead>

'@ @'
        <div className="ledger-scroll overflow-x-auto min-w-0 max-w-full">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-slate-50 border-b border-[#CBD5E1]">
              <tr>
                {ORDER_COLUMNS.map(({ key, label, right }) => {
                  const active = sort?.key === key;
                  const Icon = !active ? ArrowUpDown : sort?.asc ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={key}
                      aria-sort={active ? (sort?.asc ? "ascending" : "descending") : "none"}
                      className={`border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSort({ key, asc: active ? !sort?.asc : true });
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

'@
Swap @'
            <tbody>

'@ @'
            <tbody className="divide-y divide-slate-100">

'@
Swap @'
className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer"
'@ @'
className="hover:bg-slate-50 cursor-pointer"
'@
Swap @'
<td className="px-4 py-3">
                      <Link
'@ @'
<td className={cell("number")}>
                      <Link
'@
Swap @'
<td className="px-4 py-3">{r.party || "—"}
'@ @'
<td className={cell("party")}>{r.party || "—"}
'@
Swap @'
<td className="px-4 py-3">
                      <span
'@ @'
<td className={cell("status")}>
                      <span
'@
Swap @'
<td className="px-4 py-3 text-gray-600">{r.date}
'@ @'
<td className={cell("sortDate", "text-gray-600")}>{r.date}
'@
Swap @'
<td className="px-4 py-3 text-gray-600">{r.delivery}
'@ @'
<td className={cell("sortDelivery", "text-gray-600")}>{r.delivery}
'@
Swap @'
<td className="px-4 py-3 text-right">{r.qty
'@ @'
<td className={cell("qty", "text-right tabular-nums")}>{r.qty
'@
Swap @'
<td className="px-4 py-3 text-right font-bold text-amber-700">
'@ @'
<td className={cell("reservedQty", "text-right font-bold text-amber-700 tabular-nums")}>
'@
Swap @'
<td className="px-4 py-3 text-right font-semibold">{r.lineTotal}
'@ @'
<td className={cell("sortLine", "text-right font-semibold tabular-nums")}>{r.lineTotal}
'@
Swap @'
<td className="px-4 py-3 text-right font-semibold">{r.orderTotal}
'@ @'
<td className={cell("sortTotal", "text-right font-semibold tabular-nums")}>{r.orderTotal}
'@
Swap @'
        {showToolbar && (
          <div className="px-6 py-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <span className="text-sm font-medium text-gray-500">
              Showing {from}-{to} of {filtered.length} Orders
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
              <button
                type="button"
                className="w-8 h-8 flex items-center justify-center rounded bg-[#BF0B1B] text-white font-medium text-sm"
              >
                {safePage}
              </button>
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
        )}
      </div>
    </div>
  );
};


'@ @'
        <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 py-3 md:flex-row">
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span>
              Showing {from}-{to} of {filtered.length} Orders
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
    </div>
  );
};


'@

if ($crlf) { $script:text = $script:text.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($path, $script:text, $utf8)
Write-Host "Updated: $rel" -ForegroundColor Green

if (-not $NoBuild) {
  Push-Location (Join-Path $root 'frontend')
  try {
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw 'Build fail hui. Upar wala error bhejein.' }
  } finally { Pop-Location }
}
Write-Host 'change7 apply ho gaya.' -ForegroundColor Green