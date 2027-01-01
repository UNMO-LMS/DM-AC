import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "../ui/pagination";
import { GrnSelectField } from "./GrnSelectField";
import { grnLinePendingQty, grnLineRejectedQty } from "../../lib/grnFormUtils";
import type { GrnItemDraft } from "../../types/goodsReceipt.types";

type Sort = { key: string; asc: boolean; order: number[] } | null;

function valueOf(it: GrnItemDraft, key: string): string | number {
  if (key === "item") return String(it.itemLabel || "");
  if (key === "prev") return Number(it.previousReceivedQty ?? 0);
  if (key === "ordered") return Number(it.poOrderedQty ?? it.orderedQty ?? 0);
  if (key === "received") return Number(it.receivedQty ?? 0);
  if (key === "pending") return grnLinePendingQty(it);
  if (key === "accepted") return Number(it.acceptedQty ?? 0);
  if (key === "rejected") return Number(grnLineRejectedQty(it.receivedQty, it.acceptedQty, it.rejectedQty));
  if (key === "quality") return String(it.qualityStatus || "");
  if (key === "expected") return String(it.expectedRemainingDate || "");
  return String(it.issueNotes || "");
}

export function useGrnLedger(items: GrnItemDraft[], enabled: boolean) {
  const [sort, setSort] = useState<Sort>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Order sirf header click par banta hai, taake typing ke dauran rows jump na karein
  const order = sort && sort.order.length === items.length ? sort.order : items.map((_, i) => i);
  const rows = order.map((idx) => ({ item: items[idx], idx }));
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * pageSize;

  const toggleSort = (key: string) => {
    const asc = sort?.key === key ? !sort.asc : true;
    const next = items.map((_, i) => i).sort((a, b) => {
      const x = valueOf(items[a], key);
      const y = valueOf(items[b], key);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return asc ? r : -r;
    });
    setSort({ key, asc, order: next });
    setPage(1);
  };

  return {
    sort,
    toggleSort,
    viewRows: enabled ? rows.slice(start, start + pageSize) : rows,
    total: rows.length,
    start,
    page: current,
    totalPages,
    pageSize,
    setPage,
    setPageSize,
  };
}

type Ledger = ReturnType<typeof useGrnLedger>;

export function GrnLedgerHead({ ledger, showPrev, showAccept }: { ledger: Ledger; showPrev: boolean; showAccept: boolean }) {
  const cols = [
    { key: "item", label: "Item", cls: "min-w-[180px]" },
    ...(showPrev ? [{ key: "prev", label: "Prev.", cls: "w-20", right: true }] : []),
    { key: "ordered", label: "Ordered", cls: "w-24", right: true },
    { key: "received", label: "Received", cls: "w-28", right: true },
    { key: "pending", label: "Pending", cls: "w-24", right: true },
    ...(showAccept
      ? [
          { key: "accepted", label: "Accepted", cls: "w-28", right: true },
          { key: "rejected", label: "Rejected", cls: "w-28", right: true },
        ]
      : []),
    { key: "quality", label: "Quality", cls: "min-w-[140px]" },
    { key: "expected", label: "Expected By", cls: "w-40" },
    { key: "notes", label: "Notes", cls: "min-w-[160px]" },
  ] as { key: string; label: string; cls: string; right?: boolean }[];

  return (
    <>
      <colgroup>
        {cols.map((c) => (
          <col key={c.key} style={ledger.sort?.key === c.key ? { background: "rgba(160,0,0,0.05)" } : undefined} />
        ))}
      </colgroup>
      <thead className="bg-slate-50 border-b border-[#CBD5E1]">
        <tr>
          {cols.map((c) => {
            const active = ledger.sort?.key === c.key;
            const Icon = !active ? ArrowUpDown : ledger.sort?.asc ? ArrowUp : ArrowDown;
            return (
              <th
                key={c.key}
                aria-sort={active ? (ledger.sort?.asc ? "ascending" : "descending") : "none"}
                className={`${c.cls} border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => ledger.toggleSort(c.key)}
                  className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase hover:text-[#A00000] ${c.right ? "justify-end" : "justify-start"} ${active ? "text-[#A00000]" : "text-slate-500"}`}
                >
                  {c.label}
                  <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
    </>
  );
}

export function GrnLedgerFooter({ ledger }: { ledger: Ledger }) {
  const { total, start, viewRows, page, totalPages, pageSize, setPage, setPageSize } = ledger;
  const pages = Array.from({ length: totalPages }, (_, i) => ({ label: i + 1, targetPage: i + 1 }));
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 py-3 md:flex-row">
      <div className="flex items-center gap-3 text-sm text-gray-500">
        <span>
          Showing {total === 0 ? 0 : start + 1}-{start + viewRows.length} of {total} records
        </span>
        <div className="w-32">
          <GrnSelectField
            compact
            ariaLabel="Rows per page"
            value={String(pageSize)}
            options={[10, 25, 50].map((n) => ({ value: String(n), label: `${n} / page` }))}
            onChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          />
        </div>
      </div>
      <BoxedPager page={page} total={totalPages} items={pages} onPage={setPage} />
    </div>
  );
}