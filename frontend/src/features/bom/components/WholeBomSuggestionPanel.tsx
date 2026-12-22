import { ChevronLeft, ChevronRight, ChevronsUpDown, Columns3, Download, Search } from "lucide-react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Skeleton } from "../../../components/ui/v-skeleton-8-utils/skeleton";
import { bomService, type WholeBomLineCoverageRow } from "../../../api/bomService";
import { formatItemCurrency } from "../../../lib/itemDetailUtils";

type SuggestionResponse = Awaited<ReturnType<typeof bomService.postWholeBomSuggestion>>;

type Props = {
  itemId: number;
  assemblyQty: number;
  onAssemblyQtyChange: (qty: number) => void;
};

const headingClass = "m-0 mb-2 text-[14px] font-semibold text-[#0F172A]";

// Server text may contain long dashes; show plain punctuation instead.
const plain = (text: string) => text.replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-");

// Right arrow = closed, down arrow = open.
function Arrow({ open }: { open: boolean }) {
  return (
    <ChevronRight
      aria-hidden
      className={`h-4 w-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
    />
  );
}

function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0, overflow: "hidden" }}
          animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
          exit={{ height: 0, opacity: 0, overflow: "hidden" }}
          transition={{ duration: reduce ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PanelShimmer() {
  return (
    <div className="grid gap-4" role="status" aria-label="Loading suggestion">
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[76px]" />
        ))}
      </div>
      <Skeleton className="h-14" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-11" />
      ))}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 py-2">
      <div className="text-[11px] font-medium leading-[13px] text-[#64748B]">{label}</div>
      <div key={String(value)} className="wbs-text-in mt-1 text-[18px] font-semibold leading-6 tabular-nums text-[#0F172A]">{value}</div>
      {note ? <div className="mt-0.5 text-[11px] leading-[15px] text-[#94A3B8]">{note}</div> : null}
    </div>
  );
}

const statusTone = (status: string) =>
  status === "analysed"
    ? "bg-emerald-50 text-emerald-700"
    : status === "catalog_price_only"
      ? "bg-amber-50 text-amber-700"
      : "bg-[#F1F5F9] text-[#475569]";

type CostRow = NonNullable<SuggestionResponse["breakpoints"]>[number];

const COST_COLUMNS: { label: string; value: (r: CostRow) => number; show: (r: CostRow) => React.ReactNode }[] = [
  { label: "Assemblies", value: (r) => r.assemblyQty, show: (r) => r.assemblyQty },
  { label: "Total", value: (r) => r.totalCost, show: (r) => formatItemCurrency(r.totalCost) },
  { label: "Unit", value: (r) => r.unitCost, show: (r) => formatItemCurrency(r.unitCost) },
  { label: "Bars / sheets / billets", value: (r) => r.barsAndSheetsToBuy, show: (r) => r.barsAndSheetsToBuy },
  { label: "Costed scrap", value: (r) => r.totalCostedScrap ?? 0, show: (r) => formatItemCurrency(r.totalCostedScrap ?? 0) },
  { label: "Physical leftover", value: (r) => r.totalPhysicalLeftover ?? 0, show: (r) => `${r.totalPhysicalLeftover ?? 0} mm` },
  { label: "Cash outlay", value: (r) => r.totalCashOutlay ?? 0, show: (r) => formatItemCurrency(r.totalCashOutlay ?? 0) },
];

function CostTable({ rows, selected }: { rows: CostRow[]; selected: number }) {
  const [sort, setSort] = useState({ index: 0, asc: true });
  const sorted = [...rows].sort((a, b) => {
    const diff = COST_COLUMNS[sort.index].value(a) - COST_COLUMNS[sort.index].value(b);
    return sort.asc ? diff : -diff;
  });

  return (
    <div className="overflow-hidden rounded-[10px] border border-[#CBD5E1] bg-white shadow-sm">
      <div className="flex min-h-[57px] items-center border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5">
        <h4 className="m-0 text-[16px] font-semibold leading-6 text-[#0F172A]">Cost by quantity</h4>
      </div>
      <div className="ledger-scroll overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-[#CBD5E1] bg-slate-50">
            <tr>
              {COST_COLUMNS.map((column, i) => {
                const active = sort.index === i;
                const Icon = !active ? ArrowUpDown : sort.asc ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={column.label}
                    aria-sort={active ? (sort.asc ? "ascending" : "descending") : "none"}
                    className={`border-r border-slate-200 p-0 last:border-r-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => setSort({ index: i, asc: active ? !sort.asc : true })}
                      className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase hover:text-[#A00000] ${
                        i === 0 ? "justify-start" : "justify-end"
                      } ${active ? "text-[#A00000]" : "text-slate-500"}`}
                    >
                      {column.label}
                      <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((row) => (
              <tr key={row.assemblyQty} className={row.assemblyQty === selected ? "bg-[#FDF2F2] font-semibold" : "hover:bg-slate-50"}>
                {COST_COLUMNS.map((column, i) => (
                  <td
                    key={column.label}
                    className={`whitespace-nowrap border-r border-slate-200 px-4 py-3 tabular-nums last:border-r-0 ${
                      i === 0 ? "text-left" : "text-right"
                    } ${sort.index === i ? "bg-[#A00000]/[0.05]" : ""}`}
                  >
                    {column.show(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const COVERAGE_COLUMNS = [
  { key: "label", title: "Line" },
  { key: "status", title: "Status" },
  { key: "hint", title: "Notes" },
] as const;
type CoverageKey = (typeof COVERAGE_COLUMNS)[number]["key"];
const COVERAGE_PAGE = 10;
const pagerClass =
  "inline-flex h-8 items-center gap-1 rounded-[9px] px-2 text-[12.5px] font-medium hover:bg-[#FDF2F2] disabled:pointer-events-none disabled:opacity-40";

function CoverageTable({ rows, label }: { rows: WholeBomLineCoverageRow[]; label: (status: string) => string }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: CoverageKey; asc: boolean } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [hidden, setHidden] = useState<CoverageKey[]>([]);
  const [page, setPage] = useState(1);

  const textOf = (row: WholeBomLineCoverageRow, key: CoverageKey) =>
    plain(String(key === "status" ? label(row.status) : (row[key] ?? "")));
  const columns = COVERAGE_COLUMNS.filter((c) => !hidden.includes(c.key));
  const found = rows.filter((row) =>
    COVERAGE_COLUMNS.some((c) => textOf(row, c.key).toLowerCase().includes(query.trim().toLowerCase()))
  );
  if (sort) {
    found.sort((a, b) => textOf(a, sort.key).localeCompare(textOf(b, sort.key), undefined, { numeric: true }) * (sort.asc ? 1 : -1));
  }
  const pageCount = Math.max(1, Math.ceil(found.length / COVERAGE_PAGE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * COVERAGE_PAGE;
  const shown = found.slice(start, start + COVERAGE_PAGE);
  const picked = rows.filter((row) => selected.includes(row.lineKey));
  const pageKeys = shown.map((row) => row.lineKey);
  const allOnPage = pageKeys.length > 0 && pageKeys.every((k) => selected.includes(k));

  const exportCsv = () => {
    const quote = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const lines = [columns.map((c) => c.title), ...picked.map((row) => columns.map((c) => textOf(row, c.key)))];
    const blob = new Blob(["\uFEFF" + lines.map((l) => l.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "line-coverage.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return (
    <div className="grid min-w-0 gap-3">
      <h4 className={`${headingClass} !mb-0`}>Line coverage</h4>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-9 w-full max-w-[260px] items-center gap-2 rounded-[10px] border border-[#CBD5E1] bg-white px-3 focus-within:border-[#A00000]">
          <Search className="h-4 w-4 text-[#64748B]" aria-hidden />
          <input
            type="search"
            aria-label="Search lines"
            placeholder="Search lines"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          />
        </label>
        {picked.length > 0 && (
          <>
            <span className="text-[12.5px] tabular-nums text-[#64748B]" aria-live="polite">{picked.length} selected</span>
            <button type="button" onClick={exportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] px-3 text-[13px] font-medium hover:bg-[#FDF2F2]">
              <Download className="h-4 w-4" /> Export {picked.length}
            </button>
          </>
        )}
        <details className="group relative ml-auto">
          <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] px-3 text-[13px] font-medium hover:bg-[#FDF2F2]">
            <Columns3 className="h-4 w-4" /> Columns
            <ChevronRight aria-hidden className="h-4 w-4 transition-transform duration-300 group-open:rotate-90" />
          </summary>
          <div className="absolute right-0 z-20 mt-1.5 min-w-[180px] rounded-[12px] border border-[#E2E8F0] bg-white p-1 shadow-lg">
            {COVERAGE_COLUMNS.map((c) => (
              <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[13px] hover:bg-[#F1F5F9]">
                <input
                  type="checkbox"
                  className="accent-[#A00000]"
                  checked={!hidden.includes(c.key)}
                  disabled={!hidden.includes(c.key) && columns.length === 1}
                  onChange={() => setHidden((h) => (h.includes(c.key) ? h.filter((k) => k !== c.key) : [...h, c.key]))}
                />
                {c.title}
              </label>
            ))}
          </div>
        </details>
      </div>

      <div className="min-w-0 overflow-x-auto rounded-[14px] border border-[#E2E8F0] bg-white">
        <table aria-label="Line coverage" className="w-full min-w-[640px] border-collapse text-left text-[13px] text-[#0F172A]">
          <thead>
            <tr className="border-b border-[#E2E8F0]">
              <th className="h-10 w-11 px-3">
                <input
                  type="checkbox"
                  aria-label="Select all rows on this page"
                  className="h-4 w-4 accent-[#A00000]"
                  checked={allOnPage}
                  onChange={() =>
                    setSelected((s) => (allOnPage ? s.filter((k) => !pageKeys.includes(k)) : [...new Set([...s, ...pageKeys])]))
                  }
                />
              </th>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const Icon = !active ? ChevronsUpDown : sort.asc ? ArrowUp : ArrowDown;
                return (
                  <th key={c.key} aria-sort={active ? (sort.asc ? "ascending" : "descending") : "none"} className="h-10 px-3 text-[11.5px] font-medium text-[#64748B]">
                    <button
                      type="button"
                      onClick={() => setSort({ key: c.key, asc: active ? !sort.asc : true })}
                      className="-mx-1.5 inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                    >
                      {c.title}
                      <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-50"}`} aria-hidden />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-8 text-center text-[#64748B]">No matching lines</td>
              </tr>
            )}
            {shown.map((row) => {
              const isSelected = selected.includes(row.lineKey);
              return (
                <tr key={row.lineKey} className={`border-b border-[#F1F5F9] last:border-b-0 ${isSelected ? "bg-[#FDF2F2]" : "hover:bg-[#F8FAFC]"}`}>
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${plain(row.label)}`}
                      className="h-4 w-4 accent-[#A00000]"
                      checked={isSelected}
                      onChange={() => setSelected((s) => (isSelected ? s.filter((k) => k !== row.lineKey) : [...s, row.lineKey]))}
                    />
                  </td>
                  {columns.map((c) => (
                    <td key={c.key} className={`px-3 py-2.5 ${c.key === "label" ? "font-medium" : ""} ${c.key === "hint" ? "text-[#64748B]" : ""}`}>
                      {c.key === "status" ? (
                        <span className={`inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[11.5px] font-medium ${statusTone(row.status)}`}>
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
                          {textOf(row, c.key)}
                        </span>
                      ) : (
                        textOf(row, c.key)
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <nav aria-label="Line coverage pages" className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-[12.5px] tabular-nums text-[#64748B]">
            {start + 1}-{start + shown.length} of {found.length}
          </p>
          <div className="flex items-center gap-1">
            <button type="button" className={pagerClass} disabled={current === 1} onClick={() => setPage(current - 1)}>
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            <span className="px-2 text-[12.5px] text-[#64748B]">Page {current} of {pageCount}</span>
            <button type="button" className={pagerClass} disabled={current === pageCount} onClick={() => setPage(current + 1)}>
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export const WholeBomSuggestionPanel: React.FC<Props> = ({
  itemId,
  assemblyQty,
  onAssemblyQtyChange,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [draftQty, setDraftQty] = useState(String(assemblyQty));
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SuggestionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linesOpen, setLinesOpen] = useState(false);

  useEffect(() => {
    setDraftQty(String(assemblyQty));
  }, [assemblyQty]);

  useEffect(() => {
    if (!panelOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const qty = Math.max(1, Math.min(500, Math.round(Number(draftQty) || assemblyQty) || 1));
      setLoading(true);
      setError(null);
      try {
        const res = await bomService.postWholeBomSuggestion(itemId, qty);
        if (!cancelled) setData(res);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.response?.data?.message || "Could not load suggestion");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [panelOpen, itemId, draftQty, assemblyQty]);

  const requested = data?.requested;
  const tableRows = data?.breakpoints ?? [];
  const scrapRows = useMemo(() => data?.scrapRanking ?? [], [data]);
  const coverage = data?.lineCoverage ?? [];

  const applyQty = () => {
    const qty = Math.max(1, Math.min(500, Math.round(Number(draftQty) || 1)));
    onAssemblyQtyChange(qty);
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "analysed":
        return "Analysed";
      case "catalog_price_only":
        return "Catalog price only";
      case "moq_rounded":
        return "MOQ-rounded";
      case "info_only":
        return "Info only";
      case "assembly":
        return "Assembly";
      default:
        return status;
    }
  };

  return (
    <section
      className="mb-4 overflow-hidden rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)]"
      style={{ fontFamily: "Inter, sans-serif" }}
    >
      <div className="flex min-h-[57px] flex-col gap-2 bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          className="flex items-center gap-2 text-left text-[16px] font-semibold leading-6 text-[#0F172A]"
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
        >
          <Arrow open={panelOpen} />
          Suggestion: whole BOM
        </button>
        {panelOpen && (
          <div className="wbs-text-in flex items-center gap-2">
            {loading && <Loader2 className="h-4 w-4 animate-spin text-[#A00000]" />}
            <label className="whitespace-nowrap text-[13px] font-medium text-[#475569]">
              Assemblies
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={draftQty}
              onChange={(e) => setDraftQty(e.target.value)}
              onBlur={applyQty}
              className="h-9 w-24 rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-[14px] outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
            />
          </div>
        )}
      </div>

      <Collapse open={panelOpen}>
        <div className="space-y-4 border-t border-[rgba(160,0,0,0.12)] p-3.5 sm:p-4">
          <p className="m-0 text-[12px] leading-5 text-[#64748B]">
            Advisory only: it does not change the BOM, quotes or orders.
            {data?.stockIgnoredNote && <span className="wbs-text-in block">{plain(data.stockIgnoredNote)}</span>}
          </p>

          {error && <p className="m-0 text-[14px] text-[#A00000]">{error}</p>}

          {!error && !data && <PanelShimmer />}

          {requested && !error && (
            <div className={`space-y-4 wbs-text-in ${loading ? "wbs-busy" : ""}`} aria-busy={loading}>
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <Stat
                  label="Total BOM cost"
                  value={formatItemCurrency(requested.totalCost)}
                  note={`Analysed ${formatItemCurrency(requested.analysedTotal ?? data.costSplit?.analysedTotal ?? 0)}, catalog ${formatItemCurrency(requested.catalogPricedTotal ?? data.costSplit?.catalogPricedTotal ?? 0)}`}
                />
                <Stat label="Per assembly" value={formatItemCurrency(requested.unitCost)} />
                <Stat label="Bars / sheets / billets" value={requested.barsAndSheetsToBuy} />
                <Stat label="Scrap models" value={(data.formsWithScrapModel ?? []).join(", ") || "None"} />
              </div>

              {data.recommendations && (
                <div className="rounded-[6px] border border-[#CBD5E1] border-l-4 border-l-[#A00000] bg-[#FFFAFA] px-3.5 py-3">
                  <p className="m-0 text-[14px] font-semibold text-[#0F172A]">{plain(data.recommendations.headline)}</p>
                  {data.recommendations.supportingLines.map((line) => (
                    <p key={line} className="m-0 mt-1 text-[12px] text-[#475569]">{plain(line)}</p>
                  ))}
                </div>
              )}

              {coverage.length > 0 && <CoverageTable rows={coverage} label={statusLabel} />}

              <CostTable rows={tableRows} selected={requested.assemblyQty} />

              <button
                type="button"
                className="flex items-center gap-1 text-[13px] font-semibold text-[#A00000]"
                onClick={() => setLinesOpen((o) => !o)}
                aria-expanded={linesOpen}
              >
                <Arrow open={linesOpen} />
                Per-line detail at requested quantity
              </button>
              <Collapse open={linesOpen}>
                <div className="space-y-2">
                  {requested.lineEvals.map((line) => (
                    <div key={line.lineKey} className="rounded-[6px] border border-[#CBD5E1] px-3.5 py-2.5 text-[12px]">
                      <div className="text-[13px] font-semibold text-[#0F172A]">
                        {plain(line.label)}
                        {line.role === "tooling" && <span className="ml-2 font-normal text-[#64748B]">(info only)</span>}
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-2 text-[#475569] sm:grid-cols-4">
                        <span>Pieces: {line.pieces}</span>
                        <span>
                          {line.stockUnitLabel}: {line.stockUnits}
                        </span>
                        <span>
                          Physical leftover: {line.physicalLeftover} {line.physicalLeftoverUnit}
                        </span>
                        <span>Costed scrap: {formatItemCurrency(line.costedScrap)}</span>
                        <span>Cash outlay: {formatItemCurrency(line.cashOutlay)}</span>
                        {line.consumableSurplus > 0 && <span>Surplus to stock: {line.consumableSurplus} pcs</span>}
                        <span>Line cost: {formatItemCurrency(line.lineCost)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Collapse>

              {scrapRows.length > 0 && (
                <div>
                  <h4 className={headingClass}>Scrap ranking (raw material only)</h4>
                  <ul className="m-0 space-y-1 pl-5 text-[13px] text-[#475569]">
                    {scrapRows.map((r) => (
                      <li key={r.lineKey}>
                        {plain(r.label)}: {formatItemCurrency(r.costedScrap)} at {r.assemblyQty} assemblies (
                        {r.pieces} pieces)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </Collapse>
    </section>
  );
};
