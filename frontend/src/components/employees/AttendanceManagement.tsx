import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Edit, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import type { ClockSessionRecord, Employee } from "../../types/employee.types";
import { formatClockTime, formatDuration } from "../../types/employee.types";
import { todayInClockTz } from "../../lib/clockTime";
import { EmployeeAvatar } from "./EmployeeAvatar";
import { AttendanceSessionModal, type SessionModalMode } from "./AttendanceSessionModal";

const AUTO_REFRESH_KEY = "attendanceMgmtAutoRefresh";
const AUTO_REFRESH_MS = 30_000;

interface DayAttendanceRow {
  key: string;
  userId: number;
  fullName: string;
  role: string;
  date: string;
  firstClockInAt: string;
  lastClockOutAt: string | null;
  totalMinutes: number;
  sessionCount: number;
  sessions: ClockSessionRecord[];
  stillOpen: boolean;
}

interface AttendanceManagementProps {
  employees: Employee[];
  records: ClockSessionRecord[];
  loading: boolean;
  onLoad: (params: { from: string; to: string; userId?: number; quiet?: boolean }) => void;
  onCreate: (payload: { userId: number; date: string; clockInAt: string; clockOutAt: string }) => Promise<void>;
  onUpdate: (id: number, payload: { date: string; clockInAt: string; clockOutAt: string }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function sessionMinutes(r: ClockSessionRecord): number {
  if (r.entryType === "machine_check") return 0;
  if (r.durationMinutes != null && r.durationMinutes >= 0) return r.durationMinutes;
  if (r.totalMinutes != null && r.totalMinutes >= 0) return r.totalMinutes;
  if (!r.clockInAt || !r.clockOutAt) return 0;
  const a = new Date(r.clockInAt).getTime();
  const b = new Date(r.clockOutAt).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / 60000);
}

function aggregateByDay(records: ClockSessionRecord[], viewMode: "attendance" | "machine_checks"): DayAttendanceRow[] {
  const map = new Map<string, ClockSessionRecord[]>();
  const filtered = records.filter(r => 
    viewMode === "machine_checks" 
      ? (r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check")
      : (r.entryType !== "machine_check" && r.clockOutDisplay !== "Machine Check")
  );

  for (const r of filtered) {
    const key = `${r.userId}|${r.date}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(r);
  }

  const rows: DayAttendanceRow[] = [];
  for (const [key, sessions] of map.entries()) {
    const sorted = [...sessions].sort(
      (a, b) => new Date(a.clockInAt).getTime() - new Date(b.clockInAt).getTime()
    );
    const first = sorted[0];
    const stillOpen = sorted.some(
      (s) => !s.clockOutAt
    );
    let lastOut: string | null = null;
    for (const s of sorted) {
      if (s.clockOutAt) {
        if (!lastOut || new Date(s.clockOutAt).getTime() > new Date(lastOut).getTime()) {
          lastOut = s.clockOutAt;
        }
      }
    }
    rows.push({
      key,
      userId: first.userId,
      fullName: first.fullName,
      role: first.role,
      date: first.date,
      firstClockInAt: first.clockInAt,
      lastClockOutAt: stillOpen ? null : lastOut,
      totalMinutes: sorted.reduce((sum, s) => sum + sessionMinutes(s), 0),
      sessionCount: sorted.length,
      sessions: sorted,
      stillOpen,
    });
  }

  rows.sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    return a.fullName.localeCompare(b.fullName);
  });
  return rows;
}

export const AttendanceManagement: React.FC<AttendanceManagementProps> = ({
  employees,
  records,
  loading,
  onLoad,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const today = todayInClockTz();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [modalMode, setModalMode] = useState<SessionModalMode>(null);
  const [editingSession, setEditingSession] = useState<ClockSessionRecord | null>(null);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [autoRefresh, setAutoRefresh] = useState(() => {
    try {
      return localStorage.getItem(AUTO_REFRESH_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const perPage = 8;
  const filtersRef = useRef({ fromDate, toDate, employeeFilter });
  filtersRef.current = { fromDate, toDate, employeeFilter };
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  const [viewMode, setViewMode] = useState<"attendance" | "machine_checks">("attendance");

  const dayRows = useMemo(() => {
    const s = search.toLowerCase();
    return aggregateByDay(records, viewMode).filter((r) => {
      if (!s) return true;
      return r.fullName?.toLowerCase().includes(s) || r.date?.includes(s);
    });
  }, [records, search, viewMode]);

  const totalPages = Math.max(1, Math.ceil(dayRows.length / perPage));
  const pageRows = dayRows.slice((page - 1) * perPage, page * perPage);

  const toggleExpand = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const reloadWithCurrentFilters = (opts?: { quiet?: boolean }) => {
    const f = filtersRef.current;
    onLoadRef.current({
      from: f.fromDate,
      to: f.toDate,
      userId: f.employeeFilter ? Number(f.employeeFilter) : undefined,
      quiet: opts?.quiet,
    });
    setLastRefreshedAt(new Date());
  };

  const handleLoad = () => {
    reloadWithCurrentFilters();
    setPage(1);
    setExpanded(new Set());
  };

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_REFRESH_KEY, autoRefresh ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [autoRefresh]);

  // Only depend on autoRefresh — never on onLoad identity (that caused reload loops)
  useEffect(() => {
    if (!autoRefresh) return;
    reloadWithCurrentFilters({ quiet: true });
    const id = window.setInterval(() => reloadWithCurrentFilters({ quiet: true }), AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: stable interval via refs
  }, [autoRefresh]);

  // Automatically reload sessions when filters change
  useEffect(() => {
    onLoad({
      from: fromDate,
      to: toDate,
      userId: employeeFilter ? Number(employeeFilter) : undefined,
    });
    setPage(1);
    setExpanded(new Set());
  }, [fromDate, toDate, employeeFilter, onLoad]);

  const renderTimeCell = (time: string | null, openLabel?: string) => {
    if (time === "Machine Check") {
      return <span className="text-slate-700 font-semibold text-xs">Machine Check</span>;
    }
    if (!time) {
      return <span className="text-amber-600 font-medium">{openLabel || "—"}</span>;
    }
    return <span className="font-mono text-gray-700">{formatClockTime(time)}</span>;
  };

  return (
    <>
      <div className="bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-gray-100 rounded-lg border border-gray-200/80">
              <button
                type="button"
                onClick={() => setViewMode("attendance")}
                className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${viewMode === "attendance" ? "bg-white text-[#9E0000] shadow-xs" : "text-gray-600 hover:text-gray-900"}`}
              >
                Attendance
              </button>
              <button
                type="button"
                onClick={() => setViewMode("machine_checks")}
                className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${viewMode === "machine_checks" ? "bg-white text-[#9E0000] shadow-xs" : "text-gray-600 hover:text-gray-900"}`}
              >
                Machine Checks
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-gray-200 bg-white text-[12.5px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="rounded border-gray-300 text-[#9E0000] focus:ring-[#9E0000]"
                />
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${autoRefresh ? "text-[#9E0000]" : "text-gray-400"}`}
                />
                <span>Auto-refresh (30s)</span>
              </label>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search Employee..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-200 bg-white text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                />
              </div>
            </div>
          </div>

          {autoRefresh && lastRefreshedAt && (
            <p className="text-[11px] text-emerald-700 mt-2 font-medium">
              Live · last updated{" "}
              {lastRefreshedAt.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="From Date"
                value={fromDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setFromDate(next);
                  if (toDate && next && next > toDate) setToDate(next);
                }}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
              />
              <span className="text-xs text-gray-400">to</span>
              <input
                type="date"
                aria-label="To Date"
                value={toDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setToDate(next);
                  if (fromDate && next && next < fromDate) setFromDate(next);
                }}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
              />
              <select
                aria-label="Employee Filter"
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 w-full sm:w-auto sm:min-w-[160px] focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
              >
                <option value="">All employees</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLoad}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingSession(null);
                setModalMode("add");
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#9E0000] text-white rounded-lg text-[13px] font-semibold hover:bg-[#820000] transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Session
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                <th className="px-4 py-3 w-10 border-r border-slate-200" />
                <th className="px-4 py-3 border-r border-slate-200">Employee</th>
                <th className="px-4 py-3 border-r border-slate-200">Date</th>
                {viewMode === "machine_checks" ? (
                  <>
                    <th className="px-4 py-3 border-r border-slate-200">First Check</th>
                    <th className="px-4 py-3 border-r border-slate-200">Last Check</th>
                    <th className="px-4 py-3">Total Checks</th>
                  </>
                ) : (
                  <>
                    <th className="px-4 py-3 border-r border-slate-200">First Clock In</th>
                    <th className="px-4 py-3 border-r border-slate-200">Last Clock Out</th>
                    <th className="px-4 py-3 border-r border-slate-200">Total</th>
                    <th className="px-4 py-3">Sessions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={viewMode === "machine_checks" ? 6 : 7} className="px-6 py-12 text-center text-gray-500">
                    Loading sessions…
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={viewMode === "machine_checks" ? 6 : 7} className="px-6 py-12 text-center text-gray-500">
                    No sessions found. Adjust filters or add a session.
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const emp = employees.find((e) => e.id === row.userId);
                  const hasMultiple = row.sessionCount > 1;
                  const isOpen = hasMultiple && expanded.has(row.key);
                  const singleSession = !hasMultiple ? row.sessions[0] : null;
                  return (
                    <React.Fragment key={row.key}>
                      <tr className="hover:bg-gray-50/80 align-middle">
                        <td className="px-4 py-4">
                          {hasMultiple ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(row.key)}
                              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                              title={isOpen ? "Hide sessions" : "Show all sessions"}
                              aria-expanded={isOpen}
                            >
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          ) : (
                            <span className="inline-block w-7" aria-hidden />
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {emp ? (
                              <EmployeeAvatar employee={emp} size="sm" />
                            ) : (
                              <EmployeeAvatar
                                employee={{
                                  id: row.userId,
                                  fullName: row.fullName || "Employee",
                                  email: "",
                                  role: (row.role as any) || "machinist",
                                }}
                                size="sm"
                              />
                            )}
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{row.fullName || "—"}</p>
                              <p className="text-xs text-gray-400">{emp?.email || ""}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">{row.date}</td>
                        {viewMode === "machine_checks" ? (
                          <>
                            <td className="px-6 py-4 text-sm">
                              {renderTimeCell(row.firstClockInAt)}
                            </td>
                            <td className="px-6 py-4 text-sm">
                              {renderTimeCell(row.lastClockOutAt || row.firstClockInAt)}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                {hasMultiple ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(row.key)}
                                    className="text-xs font-semibold text-[#9E0000] hover:underline"
                                  >
                                    {row.sessionCount} checks
                                  </button>
                                ) : (
                                  <>
                                    <span className="text-xs text-gray-500">1 check</span>
                                    {singleSession && (
                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          title="Delete session"
                                          onClick={() => onDelete(singleSession.id)}
                                          className="p-1.5 rounded-lg hover:bg-red-50 text-[#9E0000]"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-6 py-4 text-sm">
                              {renderTimeCell(row.firstClockInAt)}
                            </td>
                            <td className="px-6 py-4 text-sm">
                              {renderTimeCell(
                                row.lastClockOutAt,
                                row.stillOpen ? "Still clocked in" : "—"
                              )}
                            </td>
                            <td className="px-6 py-4 text-sm font-bold text-gray-900">
                              {formatDuration(row.totalMinutes)}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                {hasMultiple ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(row.key)}
                                    className="text-xs font-semibold text-[#9E0000] hover:underline"
                                  >
                                    {row.sessionCount} sessions
                                  </button>
                                ) : (
                                  <>
                                    <span className="text-xs text-gray-500">1 session</span>
                                    {singleSession && (
                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          title="Edit session"
                                          onClick={() => {
                                            setEditingSession(singleSession);
                                            setModalMode("edit");
                                          }}
                                          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                                        >
                                          <Edit className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          title="Delete session"
                                          onClick={() => onDelete(singleSession.id)}
                                          className="p-1.5 rounded-lg hover:bg-red-50 text-[#9E0000]"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                      {isOpen &&
                        row.sessions.map((session, idx) => (
                          <tr key={session.id} className="bg-slate-50/80 align-top">
                            <td className="px-4 py-3" />
                            <td className="px-6 py-3 text-xs text-gray-500 pl-14" colSpan={2}>
                              {viewMode === "machine_checks" ? `Check ${idx + 1}` : `Session ${idx + 1}`}
                              {session.clockInPhotoUrl || session.clockOutPhotoUrl ? (
                                <span className="ml-2 text-gray-400">· photos attached</span>
                              ) : null}
                            </td>
                            <td className="px-6 py-3 text-sm">
                              <div className="flex flex-col gap-1">
                                {renderTimeCell(session.clockInAt)}
                                {session.clockInLocation && (
                                  <span className="text-[11px] text-gray-400 truncate max-w-[160px]" title={session.clockInLocation}>
                                    {session.clockInLocation}
                                  </span>
                                )}
                              </div>
                            </td>
                            {viewMode === "machine_checks" ? (
                              <td className="px-6 py-3" colSpan={2}>
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    title="Delete check"
                                    onClick={() => onDelete(session.id)}
                                    className="p-1.5 rounded-lg hover:bg-red-50 text-[#9E0000]"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            ) : (
                              <>
                                <td className="px-6 py-3 text-sm">
                                  <div className="flex flex-col gap-1">
                                    {renderTimeCell(session.clockOutAt, "Still clocked in")}
                                    {session.clockOutLocation && (
                                      <span className="text-[11px] text-gray-400 truncate max-w-[160px]" title={session.clockOutLocation}>
                                        {session.clockOutLocation}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-3 text-sm font-semibold text-gray-700">
                                  {formatDuration(session.durationMinutes ?? session.totalMinutes)}
                                </td>
                                <td className="px-6 py-3">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      title="Edit session"
                                      onClick={() => {
                                        setEditingSession(session);
                                        setModalMode("edit");
                                      }}
                                      className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete session"
                                      onClick={() => onDelete(session.id)}
                                      className="p-1.5 rounded-lg hover:bg-red-50 text-[#9E0000]"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {dayRows.length > perPage && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-4 border-t border-gray-100 gap-3 relative z-10 sm:pr-20">
            <span className="text-gray-500 text-xs">
              Showing {(page - 1) * perPage + 1}-{Math.min(page * perPage, dayRows.length)} of {dayRows.length} Entries
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>

              {(() => {
                const pages: Array<{ label: string | number; isEllipsis?: boolean; targetPage: number }> = [];
                if (totalPages <= 10) {
                  for (let i = 1; i <= totalPages; i++) pages.push({ label: i, targetPage: i });
                } else {
                  const start = Math.max(2, page - 2);
                  const end = Math.min(totalPages - 1, page + 2);
                  pages.push({ label: 1, targetPage: 1 });
                  if (start > 2) {
                    pages.push({ label: "...", isEllipsis: true, targetPage: Math.max(1, page - 3) });
                  } else if (start === 2) {
                    pages.push({ label: 2, targetPage: 2 });
                  }
                  for (let i = start; i <= end; i++) {
                    if (!pages.some((p) => p.label === i)) pages.push({ label: i, targetPage: i });
                  }
                  if (end < totalPages - 1) {
                    pages.push({ label: "...", isEllipsis: true, targetPage: Math.min(totalPages, page + 3) });
                  } else if (end === totalPages - 1 && !pages.some((p) => p.label === totalPages - 1)) {
                    pages.push({ label: totalPages - 1, targetPage: totalPages - 1 });
                  }
                  if (!pages.some((p) => p.label === totalPages)) pages.push({ label: totalPages, targetPage: totalPages });
                }

                return pages.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPage(item.targetPage)}
                    title={item.isEllipsis ? `Jump to page ${item.targetPage}` : `Page ${item.label}`}
                    className={`h-7 min-w-[28px] px-1.5 rounded-md text-xs font-semibold transition-colors ${
                      item.label === page
                        ? "bg-[#9E0000] text-white font-bold"
                        : item.isEllipsis
                        ? "text-gray-500 hover:bg-gray-100 hover:text-[#9E0000] font-bold"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ));
              })()}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <AttendanceSessionModal
        mode={modalMode}
        employees={employees}
        session={editingSession}
        onClose={() => {
          setModalMode(null);
          setEditingSession(null);
        }}
        onSave={async (payload) => {
          if (modalMode === "add" && payload.userId) {
            await onCreate({
              userId: payload.userId,
              date: payload.date,
              clockInAt: payload.clockInAt,
              clockOutAt: payload.clockOutAt,
            });
          } else if (modalMode === "edit" && editingSession) {
            await onUpdate(editingSession.id, {
              date: payload.date,
              clockInAt: payload.clockInAt,
              clockOutAt: payload.clockOutAt,
            });
          }
          reloadWithCurrentFilters();
          setModalMode(null);
          setEditingSession(null);
        }}
      />
    </>
  );
};
