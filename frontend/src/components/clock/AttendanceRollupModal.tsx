import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getExpandedRowModel,
  flexRender,
  createColumnHelper,
  type SortingState,
  type ExpandedState,
} from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { ClockSessionRecord, Employee } from "../../types/employee.types";

const UK_TZ = "Europe/London";

export interface RollupGroupRow {
  key: string;
  fullName: string;
  date: string;
  sessions: ClockSessionRecord[];
  firstIn: string;
  lastOut: string | null;
  stillOpen: boolean;
  totalMinutes: number;
  sessionCount: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  userRole?: string;
  employees: Employee[];
  records: ClockSessionRecord[];
  loading: boolean;
  fromDate: string;
  toDate: string;
  employeeFilter: string;
  view: "attendance" | "machine_checks";
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onEmployeeFilterChange: (val: string) => void;
  onViewChange: (view: "attendance" | "machine_checks") => void;
  onQuery: (from: string, to: string, empFilter: string) => void;
  onDownloadCsv: () => void;
}

function formatTime(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: UK_TZ,
  });
}

function formatDuration(mins?: number | null) {
  if (mins == null) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return (h > 0 ? `${h}h ` : "") + `${m}m`;
}

function initials(name?: string) {
  if (!name) return "E";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function getPresetRange(days: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

const columnHelper = createColumnHelper<RollupGroupRow>();

export const AttendanceRollupModal: React.FC<Props> = ({
  open,
  onClose,
  userRole,
  employees,
  records,
  loading,
  fromDate,
  toDate,
  employeeFilter,
  view,
  onFromDateChange,
  onToDateChange,
  onEmployeeFilterChange,
  onViewChange,
  onQuery,
  onDownloadCsv,
}) => {
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: true }]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [expanded, setExpanded] = useState<ExpandedState>({});

  const groupedData = useMemo<RollupGroupRow[]>(() => {
    const byKey: Record<string, RollupGroupRow> = {};

    const filtered = records.filter((r) =>
      view === "machine_checks"
        ? r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check"
        : r.entryType !== "machine_check" && r.clockOutDisplay !== "Machine Check"
    );

    filtered.forEach((r) => {
      const key = `${r.fullName}|${r.date}`;
      if (!byKey[key]) {
        byKey[key] = {
          key,
          fullName: r.fullName,
          date: r.date,
          sessions: [],
          firstIn: r.clockInAt,
          lastOut: r.clockOutAt ?? null,
          stillOpen: false,
          totalMinutes: 0,
          sessionCount: 0,
        };
      }
      byKey[key].sessions.push(r);
    });

    return Object.values(byKey)
      .map((group) => {
        group.sessions.sort(
          (a, b) => new Date(a.clockInAt).getTime() - new Date(b.clockInAt).getTime()
        );
        group.firstIn = group.sessions[0]?.clockInAt || group.firstIn;
        group.stillOpen = group.sessions.some((s) => !s.clockOutAt);
        let lastOut: string | null = null;
        for (const s of group.sessions) {
          if (s.clockOutAt) {
            if (!lastOut || new Date(s.clockOutAt).getTime() > new Date(lastOut).getTime()) {
              lastOut = s.clockOutAt;
            }
          }
        }
        group.lastOut = group.stillOpen ? null : lastOut;
        group.totalMinutes = group.sessions.reduce(
          (sum, s) => sum + (s.durationMinutes ?? s.totalMinutes ?? 0),
          0
        );
        group.sessionCount = group.sessions.length;
        return group;
      })
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [records, view]);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "expand",
        header: () => null,
        cell: ({ row }) => {
          const hasMultiple = row.original.sessionCount > 1;
          if (!hasMultiple) return <span className="inline-block w-6" aria-hidden />;
          return (
            <button
              type="button"
              onClick={row.getToggleExpandedHandler()}
              className="p-1 rounded-md hover:bg-gray-100 text-gray-500 transition-colors cursor-pointer"
              title={row.getIsExpanded() ? "Hide sessions" : "Show all sessions"}
              aria-expanded={row.getIsExpanded()}
            >
              {row.getIsExpanded() ? (
                <ChevronDown className="w-4 h-4 text-[#9E0000]" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          );
        },
        size: 36,
      }),
      columnHelper.accessor("fullName", {
        header: "Employee",
        cell: (info) => (
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-semibold text-gray-700 flex items-center justify-center shrink-0">
              {initials(info.getValue())}
            </div>
            <span className="font-semibold text-[#111827]">{info.getValue()}</span>
          </div>
        ),
      }),
      columnHelper.accessor("date", {
        header: "Date",
        cell: (info) => (
          <span className="text-gray-600 font-medium tabular-nums">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor("firstIn", {
        header: view === "machine_checks" ? "First Check" : "First Clock In",
        cell: (info) => (
          <span className="font-mono text-gray-700 tabular-nums">{formatTime(info.getValue())}</span>
        ),
      }),
      columnHelper.accessor("lastOut", {
        header: view === "machine_checks" ? "Last Check" : "Last Clock Out",
        cell: ({ row }) => {
          const g = row.original;
          if (view === "machine_checks") {
            return (
              <span className="font-mono text-gray-700 tabular-nums">
                {g.lastOut ? formatTime(g.lastOut) : formatTime(g.firstIn)}
              </span>
            );
          }
          if (g.stillOpen) {
            return (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Still in
              </span>
            );
          }
          return (
            <span className="font-mono text-gray-700 tabular-nums">
              {g.lastOut ? formatTime(g.lastOut) : "—"}
            </span>
          );
        },
      }),
      ...(view === "attendance"
        ? [
            columnHelper.accessor("totalMinutes", {
              header: "Total",
              cell: (info) => (
                <span className="font-mono font-semibold text-[#9E0000] tabular-nums">
                  {formatDuration(info.getValue())}
                </span>
              ),
            }),
          ]
        : []),
      columnHelper.accessor("sessionCount", {
        header: view === "machine_checks" ? "Total Checks" : "Sessions",
        cell: ({ row }) => {
          const count = row.original.sessionCount;
          const unit =
            view === "machine_checks"
              ? count === 1
                ? "check"
                : "checks"
              : count === 1
                ? "session"
                : "sessions";
          if (count > 1) {
            return (
              <button
                type="button"
                onClick={row.getToggleExpandedHandler()}
                className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#9E0000]/[0.07] text-[#9E0000] text-xs font-semibold hover:bg-[#9E0000]/[0.12] transition-colors cursor-pointer"
              >
                {count} {unit}
              </button>
            );
          }
          return <span className="text-xs text-gray-500">1 {unit}</span>;
        },
      }),
    ],
    [view]
  );

  const table = useReactTable({
    data: groupedData,
    columns,
    state: {
      sorting,
      globalFilter,
      expanded,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onExpandedChange: setExpanded,
    getRowId: (row) => row.key,
    getRowCanExpand: (row) => row.original.sessionCount > 1,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  });

  const applyPreset = (days: number) => {
    const range = getPresetRange(days);
    onFromDateChange(range.from);
    onToDateChange(range.to);
    onQuery(range.from, range.to, employeeFilter);
  };

  const activePreset = useMemo(() => {
    const p0 = getPresetRange(0);
    if (fromDate === p0.from && toDate === p0.to) return 0;
    const p7 = getPresetRange(7);
    if (fromDate === p7.from && toDate === p7.to) return 7;
    const p30 = getPresetRange(30);
    if (fromDate === p30.from && toDate === p30.to) return 30;
    return null;
  }, [fromDate, toDate]);

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl p-5 sm:p-6 w-full max-w-6xl max-h-[86vh] flex flex-col overflow-hidden border border-gray-200 shadow-2xl"
          >
            {/* Header — matches ManagementListShell toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100">
              <div>
                <h2 className="text-[18px] sm:text-[20px] font-bold text-[#111827] tracking-tight">
                  Attendance Rollup
                </h2>
                <p className="text-[12.5px] text-gray-500 mt-0.5">
                  {userRole === "admin"
                    ? "Review your shift history"
                    : "Search, sort, and export employee shift history"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onQuery(fromDate, toDate, employeeFilter)}
                  disabled={loading}
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] disabled:opacity-60 cursor-pointer"
                  title="Refresh records"
                  aria-label="Refresh records"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>

                <button
                  type="button"
                  onClick={onDownloadCsv}
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-gray-500" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors cursor-pointer"
                  aria-label="Close rollup modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Compact Filter Toolbar */}
            <div className="shrink-0 flex flex-col gap-3 mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex p-1 bg-gray-100 rounded-lg relative">
                  {(["attendance", "machine_checks"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setExpanded({});
                        onViewChange(tab);
                      }}
                      className={`relative px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors z-10 cursor-pointer ${
                        view === tab ? "text-[#111827]" : "text-gray-600 hover:text-[#111827]"
                      }`}
                    >
                      {view === tab && (
                        <motion.span
                          layoutId="rollup-view-pill"
                          transition={{ type: "spring", stiffness: 450, damping: 32 }}
                          className="absolute inset-0 bg-white rounded-md shadow-sm -z-10"
                        />
                      )}
                      {tab === "attendance" ? "Attendance" : "Machine Checks"}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {[
                    { label: "Today", days: 0 },
                    { label: "7 Days", days: 7 },
                    { label: "30 Days", days: 30 },
                  ].map((p) => {
                    const isActive = activePreset === p.days;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPreset(p.days)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#9E0000]/[0.07] border-[#9E0000]/30 text-[#9E0000]"
                            : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-[#111827]"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 items-center">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={globalFilter ?? ""}
                    onChange={(e) => setGlobalFilter(e.target.value)}
                    placeholder="Search employee or date…"
                    className="w-full h-9 rounded-lg bg-white border border-gray-200 pl-8 pr-8 text-[13px] text-gray-800 outline-none focus:ring-2 focus:ring-[#9E0000]/10 focus:border-[#9E0000]/50 transition-all"
                  />
                  {globalFilter && (
                    <button
                      type="button"
                      onClick={() => setGlobalFilter("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    aria-label="From date"
                    value={fromDate}
                    onChange={(e) => {
                      onFromDateChange(e.target.value);
                      onQuery(e.target.value, toDate, employeeFilter);
                    }}
                    className="h-9 rounded-lg bg-white border border-gray-200 px-3 text-[13px] text-gray-700 outline-none focus:ring-2 focus:ring-[#9E0000]/10 focus:border-[#9E0000]/50 transition-all"
                  />
                  <span className="text-xs text-gray-400">to</span>
                  <input
                    type="date"
                    aria-label="To date"
                    value={toDate}
                    onChange={(e) => {
                      onToDateChange(e.target.value);
                      onQuery(fromDate, e.target.value, employeeFilter);
                    }}
                    className="h-9 rounded-lg bg-white border border-gray-200 px-3 text-[13px] text-gray-700 outline-none focus:ring-2 focus:ring-[#9E0000]/10 focus:border-[#9E0000]/50 transition-all"
                  />
                </div>

                {userRole === "director" && (
                  <select
                    aria-label="Employee filter"
                    value={employeeFilter}
                    onChange={(e) => {
                      onEmployeeFilterChange(e.target.value);
                      onQuery(fromDate, toDate, e.target.value);
                    }}
                    className="h-9 min-w-[175px] rounded-lg bg-white border border-gray-200 px-3 text-[13px] text-gray-700 outline-none focus:ring-2 focus:ring-[#9E0000]/10 focus:border-[#9E0000]/50 transition-all cursor-pointer"
                  >
                    <option value="">All employees</option>
                    {employees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}{" "}
                        {u.role === "admin"
                          ? "(Admin)"
                          : u.role === "director"
                            ? "(Director)"
                            : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Data Table */}
            <div className="flex-1 min-h-0 overflow-auto border border-gray-200 rounded-xl bg-white">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full py-16 text-gray-400 gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#9E0000]" />
                  <span className="text-[13px] font-medium">Loading rollup records…</span>
                </div>
              ) : table.getRowModel().rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-16 text-gray-400 gap-1">
                  <Calendar className="w-7 h-7 text-gray-300 mb-1" />
                  <span className="text-sm font-semibold text-gray-600">No matching records</span>
                  <span className="text-xs">Try adjusting your date range or search filter.</span>
                </div>
              ) : (
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-gray-50 border-b border-gray-200">
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr key={headerGroup.id}>
                        {headerGroup.headers.map((header) => {
                          const canSort = header.column.getCanSort();
                          const sorted = header.column.getIsSorted();
                          return (
                            <th
                              key={header.id}
                              onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                              className={`py-2.5 px-4 text-gray-500 font-semibold text-[11.5px] uppercase tracking-wider whitespace-nowrap ${
                                canSort ? "cursor-pointer select-none hover:text-[#111827]" : ""
                              } ${header.id === "expand" ? "w-9 px-2" : ""}`}
                            >
                              {header.isPlaceholder ? null : (
                                <span className="inline-flex items-center gap-1">
                                  {flexRender(header.column.columnDef.header, header.getContext())}
                                  {canSort &&
                                    (sorted === "asc" ? (
                                      <ArrowUp className="w-3.5 h-3.5 text-[#9E0000]" />
                                    ) : sorted === "desc" ? (
                                      <ArrowDown className="w-3.5 h-3.5 text-[#9E0000]" />
                                    ) : (
                                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                                    ))}
                                </span>
                              )}
                            </th>
                          );
                        })}
                      </tr>
                    ))}
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {table.getRowModel().rows.map((row) => (
                      <React.Fragment key={row.id}>
                        <tr className="hover:bg-gray-50/80 transition-colors align-middle">
                          {row.getVisibleCells().map((cell) => (
                            <td
                              key={cell.id}
                              className={`py-2.5 px-4 ${cell.column.id === "expand" ? "px-2" : ""}`}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </td>
                          ))}
                        </tr>
                        {row.getIsExpanded() &&
                          row.original.sessions.map((s, sIdx) => (
                            <tr key={s.id} className="bg-gray-50/70 border-l-2 border-l-[#9E0000]/50">
                              <td className="py-2 px-2" />
                              <td className="py-2 px-4 text-xs font-medium text-gray-500" colSpan={2}>
                                {view === "machine_checks"
                                  ? `Check #${sIdx + 1}`
                                  : `Session #${sIdx + 1}`}
                              </td>
                              <td className="py-2 px-4 font-mono text-xs text-gray-700 tabular-nums">
                                {formatTime(s.clockInAt)}
                              </td>
                              {view === "machine_checks" ? (
                                <td className="py-2 px-4 text-xs text-gray-400" colSpan={2}>
                                  Machine check logged
                                </td>
                              ) : (
                                <>
                                  <td className="py-2 px-4 font-mono text-xs text-gray-700 tabular-nums">
                                    {s.clockOutAt ? formatTime(s.clockOutAt) : "Open"}
                                  </td>
                                  <td className="py-2 px-4 font-mono text-xs font-semibold text-gray-700 tabular-nums">
                                    {formatDuration(s.durationMinutes ?? s.totalMinutes)}
                                  </td>
                                  <td className="py-2 px-4" />
                                </>
                              )}
                            </tr>
                          ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination Footer */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-3.5 mt-3 border-t border-gray-100 text-xs text-gray-600">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={table.getState().pagination.pageSize}
                  onChange={(e) => table.setPageSize(Number(e.target.value))}
                  className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-700 outline-none focus:border-[#9E0000]/50 cursor-pointer"
                >
                  {[10, 25, 50].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <span className="text-gray-400 ml-1">
                  Showing {table.getRowModel().rows.length} of{" "}
                  {table.getFilteredRowModel().rows.length} rows
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                  className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-medium cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="px-2.5 font-medium text-gray-700 tabular-nums">
                  Page {table.getState().pagination.pageIndex + 1} of{" "}
                  {Math.max(table.getPageCount(), 1)}
                </span>
                <button
                  type="button"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                  className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-medium cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return modalContent;
  return createPortal(modalContent, document.body);
};
