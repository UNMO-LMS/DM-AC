import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "./pagination";

type Key = "date" | "type" | "reference" | "delta" | "resulting" | "user";

const COLUMNS: { key: Key; label: string; right?: boolean }[] = [
  { key: "date", label: "Date" },
  { key: "type", label: "Type" },
  { key: "reference", label: "Reference" },
  { key: "delta", label: "Delta", right: true },
  { key: "resulting", label: "Resulting Qty", right: true },
  { key: "user", label: "User" },
];

const userOf = (tx: any) => String(tx.user?.name || tx.userId || "System");

function valueOf(tx: any, key: Key): string | number {
  if (key === "date") return new Date(tx.transactionDate || tx.createdAt).getTime() || 0;
  if (key === "type") return String(tx.transactionType || "");
  if (key === "reference") return String(tx.notes || "");
  if (key === "delta") return Number(tx.quantityChange ?? 0);
  if (key === "resulting") return Number(tx.resultingQuantity ?? 0);
  return userOf(tx);
}

export function LedgerTable({ rows = [], formatDate }: { rows?: any[]; formatDate: (v?: string | null) => string }) {
  const [sort, setSort] = useState<{ key: Key; asc: boolean }>({ key: "date", asc: false });

  const sorted = [...rows].sort((a, b) => {
    const x = valueOf(a, sort.key);
    const y = valueOf(b, sort.key);
    const result =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return sort.asc ? result : -result;
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);
  // 50 rows tak hi aati hain, is liye zyada se zyada 5 page numbers
  const pages = Array.from({ length: totalPages }, (_, i) => ({ label: i + 1, targetPage: i + 1 }));

  const cell = (key: Key, extra = "") =>
    `border-r border-slate-200 last:border-r-0 px-4 py-3 ${sort.key === key ? "bg-[#A00000]/[0.05]" : ""} ${extra}`;

  return (
    <div className="flex flex-1 flex-col">
      <div className="ledger-scroll flex-1 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-[#CBD5E1]">
          <tr>
            {COLUMNS.map(({ key, label, right }) => {
              const active = sort.key === key;
              const Icon = !active ? ArrowUpDown : sort.asc ? ArrowUp : ArrowDown;
              return (
                <th
                  key={key}
                  aria-sort={active ? (sort.asc ? "ascending" : "descending") : "none"}
                  className={`border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSort({ key, asc: active ? !sort.asc : true });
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
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={COLUMNS.length} className="px-4 py-8 text-center text-gray-500">
                No transactions found for this item.
              </td>
            </tr>
          ) : (
            pageRows.map((tx) => {
              const delta = Number(tx.quantityChange ?? 0);
              const tone =
                delta > 0 ? "bg-green-50 text-green-700" : delta < 0 ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600";
              return (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className={cell("date", "whitespace-nowrap text-gray-600")}>
                    {formatDate(tx.transactionDate || tx.createdAt)}
                  </td>
                  <td className={cell("type", "font-medium text-gray-900")}>{tx.transactionType}</td>
                  <td className={cell("reference", "text-gray-500")}>{tx.notes || "-"}</td>
                  <td className={cell("delta", "text-right")}>
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${tone}`}>
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </span>
                  </td>
                  <td className={cell("resulting", "text-right font-medium tabular-nums")}>
                    {tx.resultingQuantity ?? "-"}
                  </td>
                  <td className={cell("user", "text-gray-500")}>{userOf(tx)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      </div>
      <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 py-3 md:flex-row">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <span>
            Showing {sorted.length === 0 ? 0 : start + 1}-{start + pageRows.length} of {sorted.length} records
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
        <BoxedPager page={current} total={totalPages} items={pages} onPage={setPage} />
      </div>
    </div>
  );
}