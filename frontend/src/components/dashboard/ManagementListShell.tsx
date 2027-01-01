import React, { useEffect, useMemo, useRef, useState } from "react";
import { BoxedPager } from "../ui/pagination";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
  X,
} from "lucide-react";
import {
  ManagementKpiCards,
  type ManagementKpiCardItem,
} from "./ManagementKpiCards";
import { NotificationBellButton } from "../notifications/NotificationBellButton";
import { DashboardReportDownloadButton } from "../reports/DashboardReportDownloadButton";
import { SalesOrderReportDownloadModal } from "../salesOrders/SalesOrderReportDownloadModal";
import { filterRowsByDateRange } from "../../lib/csvDateRangeFilter";

export interface ManagementTableColumn<T> {
  header: string;
  className?: string;
  headerClassName?: string;
  cell: (item: T) => React.ReactNode;
  /** ledgerStyle mein is column par sorting ke liye value. */
  sortValue?: (item: T) => string | number;
}

export interface ManagementStatusOption {
  label: string;
  value: string;
}

interface ManagementListShellProps<T> {
  /** Page heading (e.g. "Quotation Management"). */
  title: string;
  /** Optional subtitle displayed below the title. */
  subtitle?: string;
  /** Primary red CTA label (e.g. "New Quote"). */
  primaryActionLabel?: string;
  /** Primary red CTA click handler. */
  onPrimaryAction?: () => void;
  /** Export button handler receiving the currently filtered rows. */
  onExport?: (filteredRows: T[]) => void | Promise<void>;
  /** Optional date field extractor used when filtering rows by the CSV date-range prompt. */
  getExportDate?: (item: T) => string | Date | null | undefined;
  /** Skip the CSV date-range modal and invoke `onExport(filteredRows)` immediately. */
  disableCsvDatePrompt?: boolean;
  /** Optional extra controls rendered in the top-right action bar before Export. */
  headerExtra?: React.ReactNode;
  /** Title ke neeche alag controls row; is ke sath top-right actions wrap nahi hote. */
  toolbar?: React.ReactNode;

  /** 5 interactive KPI sparkline filter cards (used when customTopSection is omitted). */
  kpiCards?: ManagementKpiCardItem[];
  /** Currently active KPI card id (synced with status filter). */
  activeKpiId?: string;
  /** Called when a KPI card is clicked. */
  onKpiSelect?: (id: string) => void;
  /** Optional custom top analytics section (e.g. Sales Orders / Purchase Orders). */
  customTopSection?: React.ReactNode;

  /** Search input placeholder (e.g. "Search Quotation..."). */
  searchPlaceholder: string;
  searchPredicate: (item: T, term: string) => boolean;

  /** Status dropdown options & controlled value. */
  statusOptions: ManagementStatusOption[];
  activeStatus: string;
  onStatusChange: (value: string) => void;
  statusPredicate: (item: T, statusValue: string) => boolean;

  /** Table rows & column definitions. */
  data: T[];
  columns: ManagementTableColumn<T>[];
  getRowKey: (item: T) => string | number;
  getRowLink?: (item: T) => string;
  onRowClick?: (item: T) => void;
  pageSize?: number;
  /** Inventory ke Transaction Ledger jaisa table: sorting, rows per page, boxed pager. */
  ledgerStyle?: boolean;
  /** Sirf table rows par shimmer; header aur cards apni jagah rehte hain. */
  tableLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [];
  if (current <= 3) {
    pages.push(1, 2, 3, "ellipsis", total);
  } else if (current >= total - 2) {
    pages.push(1, "ellipsis", total - 2, total - 1, total);
  } else {
    pages.push(1, "ellipsis", current - 1, current, current + 1, "ellipsis", total);
  }
  return pages;
}

export function ManagementListShell<T>({
  title,
  subtitle,
  primaryActionLabel,
  onPrimaryAction,
  onExport,
  getExportDate,
  disableCsvDatePrompt = false,
  headerExtra,
  toolbar,
  kpiCards,
  activeKpiId,
  onKpiSelect,
  customTopSection,
  searchPlaceholder,
  searchPredicate,
  statusOptions,
  activeStatus,
  onStatusChange,
  statusPredicate,
  data,
  columns,
  getRowKey,
  getRowLink,
  onRowClick,
  pageSize = 12,
  ledgerStyle = false,
  tableLoading = false,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search or status filter.",
}: ManagementListShellProps<T>) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target as Node)) {
        setStatusMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const filteredData = useMemo(() => {
    const trimmed = searchTerm.trim();
    return data.filter((item) => {
      if (!statusPredicate(item, activeStatus)) return false;
      if (trimmed && !searchPredicate(item, trimmed)) return false;
      return true;
    });
  }, [data, activeStatus, searchTerm, statusPredicate, searchPredicate]);

  // Reset to page 1 when filters or search change
  useEffect(() => {
    setPage(1);
  }, [activeStatus, searchTerm, data.length]);

  const [sort, setSort] = useState<{ header: string; asc: boolean } | null>(null);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const size = ledgerStyle ? rowsPerPage : pageSize;

  // sort na chuna ho to data usi tarteeb mein rehta hai jis mein aaya
  const sortValue = columns.find((c) => c.header === sort?.header)?.sortValue;
  const sortedData =
    sort && sortValue
      ? [...filteredData].sort((a, b) => {
          const x = sortValue(a);
          const y = sortValue(b);
          const result =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return sort.asc ? result : -result;
        })
      : filteredData;

  const totalPages = Math.max(1, Math.ceil(filteredData.length / size));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * size;
  const paginatedRows = sortedData.slice(startIdx, startIdx + size);

  const rangeStart = filteredData.length === 0 ? 0 : startIdx + 1;
  const rangeEnd = Math.min(startIdx + size, filteredData.length);
  const pageTokens = useMemo(() => buildPageNumbers(safePage, totalPages), [safePage, totalPages]);

  const activeStatusLabel =
    statusOptions.find((o) => o.value === activeStatus)?.label || "All Status";

  return (
    <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
      {/* Top Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={toolbar ? "min-w-0 flex-1 basis-[280px]" : undefined}>
          <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[12.5px] text-gray-500 mt-0.5 leading-snug">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {headerExtra}
          <NotificationBellButton className={toolbar ? "[&>button]:border-0 [&>button]:bg-transparent [&>button]:shadow-none" : ""} />
          {onExport && (
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-gray-500" />
                <span>Export</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-gray-400 transition-transform ${
                    exportMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <DashboardReportDownloadButton
                renderTrigger={({ onClick: onReportClick, busy }) =>
                  exportMenuOpen ? (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-gray-200 shadow-lg py-1 z-30">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setExportMenuOpen(false);
                          onReportClick();
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-[13px] text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer flex items-center gap-2.5 border-b border-gray-100"
                      >
                        {busy ? (
                          <Loader2 className="w-4 h-4 text-[#9E0000] animate-spin shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#9E0000] shrink-0" />
                        )}
                        <span className="font-medium">Download PDF Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          if (disableCsvDatePrompt) {
                            void onExport(filteredData);
                          } else {
                            setCsvModalOpen(true);
                          }
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-[13px] text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer flex items-center gap-2.5"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-gray-500 shrink-0" />
                        <span className="font-medium">Export CSV ({filteredData.length})</span>
                      </button>
                    </div>
                  ) : null
                }
              />
            </div>
          )}
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
            >
              {primaryActionLabel}
            </button>
          )}
        </div>
      </div>

      {toolbar}

      {/* Top Analytics / KPI Section */}
      {customTopSection ? (
        customTopSection
      ) : kpiCards && kpiCards.length > 0 && onKpiSelect ? (
        <ManagementKpiCards
          cards={kpiCards}
          activeId={activeKpiId || "all"}
          onSelect={onKpiSelect}
        />
      ) : null}

      {/* Search + Status Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-10 pl-10 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all shadow-[0_1px_2px_rgba(16,24,40,0.02)]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status Dropdown */}
        <div ref={statusMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setStatusMenuOpen((v) => !v)}
            className="inline-flex items-center justify-between gap-2.5 h-10 min-w-[126px] px-3.5 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.02)] cursor-pointer w-full sm:w-auto"
          >
            <span className="truncate">{activeStatusLabel}</span>
            <ChevronDown
              className={`w-4 h-4 text-gray-400 transition-transform ${
                statusMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {statusMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-gray-200 shadow-lg py-1 z-30">
              {statusOptions.map((opt) => {
                const selected = opt.value === activeStatus;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onStatusChange(opt.value);
                      setStatusMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-[13px] transition-colors cursor-pointer flex items-center justify-between ${
                      selected
                        ? "bg-[#FEF2F2] text-[#9E0000] font-semibold"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Data Table Card */}
      <div className="bg-white border border-gray-200/90 rounded-[12px] shadow-[0_1px_3px_rgba(16,24,40,0.04)] overflow-hidden flex flex-col">
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className={ledgerStyle ? "border-b border-[#CBD5E1] bg-slate-50" : "border-b border-gray-200/90 bg-white"}>
                {ledgerStyle && columns.map((col) => {
                  const active = sort?.header === col.header;
                  const Icon = !active ? ArrowUpDown : sort?.asc ? ArrowUp : ArrowDown;
                  const label = `flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase ${active ? "text-[#A00000]" : "text-slate-500"}`;
                  return (
                    <th
                      key={col.header}
                      aria-sort={active ? (sort?.asc ? "ascending" : "descending") : "none"}
                      className={`border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""} ${col.className || ""} !px-0`}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSort({ header: col.header, asc: active ? !sort?.asc : true });
                            setPage(1);
                          }}
                          className={`${label} cursor-pointer hover:text-[#A00000]`}
                        >
                          {col.header}
                          <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                        </button>
                      ) : (
                        <span className={`${label} justify-center`}>{col.header}</span>
                      )}
                    </th>
                  );
                })}
                {!ledgerStyle && columns.map((col, idx) => (
                  <th
                    key={idx}
                    className={`px-4 py-3.5 text-[12.5px] font-semibold text-[#111827] whitespace-nowrap border-r border-gray-100 last:border-r-0 ${
                      col.headerClassName || ""
                    } ${col.className || ""}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tableLoading ? (
                Array.from({ length: 8 }, (_, row) => (
                  <tr key={`shimmer-${row}`} aria-hidden>
                    {columns.map((_col, idx) => (
                      <td key={idx} className="px-4 py-3 border-r border-slate-200 last:border-r-0">
                        <div className="ui-shimmer h-5 rounded-md" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-14 text-center">
                    <div className="text-sm font-semibold text-gray-800">{emptyTitle}</div>
                    <div className="text-xs text-gray-400 mt-1">{emptyDescription}</div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const link = getRowLink?.(row);
                  const clickable = Boolean(link || onRowClick);
                  return (
                    <tr
                      key={getRowKey(row)}
                      onClick={() => {
                        if (onRowClick) onRowClick(row);
                        else if (link) navigate(link);
                      }}
                      className={`group bg-white transition-colors ${
                        clickable ? "hover:bg-[#FAFAFA] cursor-pointer" : ""
                      }`}
                    >
                      {columns.map((col, idx) => (
                        <td
                          key={idx}
                          className={`px-4 py-3 text-[13px] text-gray-700 align-middle border-r last:border-r-0 ${
                            ledgerStyle ? "border-slate-200" : "border-gray-100"
                          } ${ledgerStyle && sort?.header === col.header ? "bg-[#A00000]/[0.05]" : ""} ${
                            col.className || ""
                          }`}
                        >
                          {col.cell(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-gray-100 bg-white flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-gray-500">
          <div className="flex items-center gap-3">
            <span>
            Showing{" "}
            <span className="font-medium text-gray-700">
              {rangeStart}–{rangeEnd}
            </span>{" "}
            of <span className="font-medium text-gray-700">{filteredData.length}</span> records
            </span>
            {ledgerStyle && (
              <select
                aria-label="Rows per page"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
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
            )}
          </div>

          {ledgerStyle && (
            <BoxedPager
              page={safePage}
              total={totalPages}
              items={pageTokens.map((tok, i) =>
                tok === "ellipsis"
                  ? {
                      label: -i,
                      isEllipsis: true,
                      targetPage: i < pageTokens.indexOf(safePage) ? Math.max(1, safePage - 2) : Math.min(totalPages, safePage + 2),
                    }
                  : { label: tok, targetPage: tok }
              )}
              onPage={setPage}
            />
          )}

          <div className={ledgerStyle ? "hidden" : "flex items-center gap-1"}>
            <button
              type="button"
              onClick={() => setPage(1)}
              disabled={safePage <= 1}
              aria-label="First page"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pageTokens.map((tok, i) =>
              tok === "ellipsis" ? (
                <span key={`e-${i}`} className="w-7 h-7 inline-flex items-center justify-center text-gray-400">
                  …
                </span>
              ) : (
                <button
                  key={tok}
                  type="button"
                  onClick={() => setPage(tok)}
                  aria-current={tok === safePage ? "page" : undefined}
                  className={`min-w-[28px] h-7 px-1.5 inline-flex items-center justify-center rounded-md text-[12.5px] transition-colors cursor-pointer ${
                    tok === safePage
                      ? "bg-[#FDE8E8] text-[#9E0000] font-semibold"
                      : "text-gray-600 hover:bg-gray-100 font-medium"
                  }`}
                >
                  {tok}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage(totalPages)}
              disabled={safePage >= totalPages}
              aria-label="Last page"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {onExport && !disableCsvDatePrompt && (
        <SalesOrderReportDownloadModal
          open={csvModalOpen}
          onClose={() => !csvBusy && setCsvModalOpen(false)}
          busy={csvBusy}
          title={`Export ${title} CSV`}
          description="Choose a date range for the CSV export (Europe/London)."
          confirmLabel="Download CSV"
          busyLabel="Exporting…"
          allowAllDates
          getMatchCount={(s, e) =>
            filterRowsByDateRange(filteredData, s, e, getExportDate).length
          }
          onDownload={async (startDate, endDate) => {
            const rowsInRange = filterRowsByDateRange(
              filteredData,
              startDate,
              endDate,
              getExportDate
            );
            if (!rowsInRange.length) {
              toast.error("No records found in the selected date range");
              return;
            }
            setCsvBusy(true);
            try {
              await Promise.resolve(onExport(rowsInRange));
              setCsvModalOpen(false);
            } finally {
              setCsvBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}
