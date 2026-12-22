import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Palmtree,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { EmployeeAvatar } from "../../components/employees/EmployeeAvatar";
import { api } from "../../lib/api";
import type { EmployeeRole } from "../../types/employee.types";
import { EmployeeStatusPill } from "../../components/employees/EmployeeStatusPill";
import { EmployeeRolePills } from "../../components/employees/EmployeeRolePills";

export interface AttendanceRow {
  id: number;
  fullName: string;
  email: string;
  role: string;
  designation?: string | null;
  department?: string | null;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  approvalStatus?: string | null;
  alsoMachinistApprovedAt?: string | null;
  presence: "clocked_in" | "online" | "offline";
  weeklyContractedHours: number;
  dailyContractedHours?: number;
  contractedHours: number;
  workedHours: number;
  pendingHours: number;
  progressPercent: number;
  holidayEntitlement: number;
  holidaysTaken: number;
  holidaysRemaining: number;
  holidayYear?: number;
  shiftLabel?: string | null;
  absencesTaken?: { startDate: string; endDate: string; type: string }[];
}

type Period = "day" | "week" | "month";

interface AttendanceSessionDetail {
  id: number;
  date: string;
  clockInAt: string;
  clockOutAt: string | null;
  durationMinutes: number;
  durationHours: number;
  open: boolean;
  clockInLocation?: string | null;
  clockOutLocation?: string | null;
}

interface AttendanceDetailPayload {
  from: string;
  to: string;
  period: Period;
  employee: {
    id: number;
    fullName: string;
    email: string;
    role: string;
    department?: string | null;
    profileImage?: string | null;
    avatarPresetId?: string | null;
    weeklyContractedHours: number;
    dailyContractedHours?: number;
    shiftLabel?: string | null;
  };
  summary: {
    contractedHours: number;
    workedHours: number;
    pendingHours: number;
    progressPercent: number;
    sessionCount: number;
    totalMinutes: number;
  };
  sessions: AttendanceSessionDetail[];
}

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftDate(iso: string, period: Period, dir: -1 | 1): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (period === "day") dt.setDate(dt.getDate() + dir);
  else if (period === "week") dt.setDate(dt.getDate() + dir * 7);
  else dt.setMonth(dt.getMonth() + dir);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function presenceDot(p: AttendanceRow["presence"]) {
  if (p === "clocked_in") return "bg-amber-400";
  if (p === "online") return "bg-emerald-500";
  return "bg-gray-300";
}

function presenceLabel(p: AttendanceRow["presence"]) {
  if (p === "clocked_in") return "Clocked in";
  if (p === "online") return "Online";
  return "Offline";
}

function formatClockTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function formatClockDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
    </div>
  );
}

export const EmployeeAttendancePage: React.FC = () => {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>("month");
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [range, setRange] = useState({ from: "", to: "", calendarYear: new Date().getFullYear() });
  const [filterOpts, setFilterOpts] = useState<{ departments: string[]; roles: string[] }>({
    departments: [],
    roles: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<AttendanceDetailPayload | null>(null);
  const [absencesOpen, setAbsencesOpen] = useState(false);
  const [selectedEmpForAbsences, setSelectedEmpForAbsences] = useState<AttendanceRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ period, date });
      if (search.trim()) params.set("search", search.trim());
      if (department) params.set("department", department);
      if (role) params.set("role", role);
      const res = await api.get(`/api/employees/attendance/overview?${params}`);
      setRows(res.data?.employees || []);
      setRange({
        from: res.data?.from || "",
        to: res.data?.to || "",
        calendarYear: res.data?.calendarYear || new Date().getFullYear(),
      });
      setFilterOpts(res.data?.filters || { departments: [], roles: [] });
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load attendance");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [period, date, search, department, role]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), search ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [load, search]);

  const openProgressDetail = async (emp: AttendanceRow) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    try {
      const params = new URLSearchParams({ period, date });
      const res = await api.get(`/api/employees/attendance/${emp.id}/detail?${params}`);
      setDetail(res.data as AttendanceDetailPayload);
    } catch (err: any) {
      setDetailError(err?.response?.data?.message || "Failed to load clock-in details");
    } finally {
      setDetailLoading(false);
    }
  };

  const rangeLabel = useMemo(() => {
    if (!range.from) return "";
    if (period === "day" || range.from === range.to) return range.from;
    return `${range.from} → ${range.to}`;
  }, [range, period]);

  const progressLabel =
    period === "day" ? "Day" : period === "week" ? "Week" : "Month";

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-[1400px] mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>
            <p className="text-sm text-gray-500 mt-1">
              Worked vs contracted (38h/week ÷ 5 weekdays) · Holidays for calendar year{" "}
              {range.calendarYear} (Jan 1 – Dec 31)
              {rangeLabel ? <span className="text-gray-400"> · {rangeLabel}</span> : null}
            </p>
            <div className="mt-3 inline-flex rounded-full border border-gray-200 bg-white p-0.5 text-sm font-semibold">
              <Link to="/employees" className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50">
                Directory
              </Link>
              <span className="px-4 py-1.5 rounded-full bg-[#A00000] text-white">Attendance</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="inline-flex rounded-full border border-gray-200 bg-white p-0.5 text-sm font-semibold">
              {(["day", "week", "month"] as Period[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-4 py-2 rounded-full capitalize ${period === p ? "bg-[#A00000] text-white" : "text-gray-600 hover:bg-gray-50"
                    }`}
                >
                  {p === "day" ? "Daily" : p === "week" ? "Weekly" : "Monthly"}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-1 py-1">
              <button
                type="button"
                onClick={() => setDate((d) => shiftDate(d, period, -1))}
                className="p-2 rounded-lg text-gray-600 hover:bg-gray-50"
                title={`Previous ${period}`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || todayStr())}
                className="px-2 py-1.5 text-sm font-semibold text-gray-800 border-0 focus:outline-none focus:ring-0 bg-transparent"
              />
              <button
                type="button"
                onClick={() => setDate((d) => shiftDate(d, period, 1))}
                className="p-2 rounded-lg text-gray-600 hover:bg-gray-50"
                title={`Next ${period}`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDate(todayStr())}
                className="px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#A00000] hover:bg-red-50 rounded-lg"
              >
                Today
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employees..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Department"
                value={department}
                options={filterOpts.departments}
                onChange={setDepartment}
              />
              <FilterSelect label="Role" value={role} options={filterOpts.roles} onChange={setRole} />
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          <div className="px-5 py-3 bg-gray-50/80 border-b border-gray-100 flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span className="font-semibold text-gray-700">Presence</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Online
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-gray-300" /> Offline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Clocked in
            </span>
            <span className="text-gray-400 hidden md:inline">
              Click {progressLabel.toLowerCase()} progress to see clock-ins and hour totals
            </span>
          </div>

          {error ? (
            <div className="px-6 py-12 text-center text-sm text-red-600">{error}</div>
          ) : loading && rows.length === 0 ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-white text-left text-xs font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-100">
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3 min-w-[220px]">{progressLabel} progress</th>
                    <th className="px-5 py-3 min-w-[170px] whitespace-nowrap">Holidays ({range.calendarYear})</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 w-28">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-gray-500">
                        No employees found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((emp) => (
                      <tr key={emp.id} className="hover:bg-gray-50/70">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0" title={presenceLabel(emp.presence)}>
                              <EmployeeAvatar
                                employee={{
                                  id: emp.id,
                                  fullName: emp.fullName,
                                  email: emp.email,
                                  role: emp.role as EmployeeRole,
                                  profileImage: emp.profileImage,
                                  avatarPresetId: emp.avatarPresetId,
                                }}
                              />
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${presenceDot(
                                  emp.presence
                                )}`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-bold text-gray-900 truncate">{emp.fullName}</p>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/employees/${emp.id}`)}
                                  className="p-1 rounded-lg text-gray-400 hover:text-[#A00000] hover:bg-red-50"
                                  title="View profile"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </div>
                              <p className="text-xs text-gray-500 truncate">{emp.email}</p>
                              <p className="text-[11px] text-gray-400 mt-0.5">
                                {emp.weeklyContractedHours}h / week
                                {emp.dailyContractedHours != null
                                  ? ` · ${emp.dailyContractedHours}h / weekday`
                                  : ""}
                                {emp.shiftLabel ? ` · ${emp.shiftLabel}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <EmployeeRolePills
                            role={emp.role}
                            alsoMachinistApprovedAt={emp.alsoMachinistApprovedAt}
                          />
                        </td>
                        <td className="px-5 py-4">
                          {emp.department ? (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-violet-50 text-violet-700">
                              {emp.department}
                            </span>
                          ) : (
                            <span className="text-sm text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => void openProgressDetail(emp)}
                            className="w-full text-left rounded-xl p-2 -m-2 hover:bg-red-50/70 transition-colors group"
                            title={`View ${progressLabel.toLowerCase()} clock-ins and hours`}
                          >
                            <div className="h-2 rounded-full bg-gray-100 overflow-hidden mb-1.5">
                              <div
                                className={`h-full rounded-full ${emp.progressPercent >= 100
                                  ? "bg-emerald-500"
                                  : emp.progressPercent >= 60
                                    ? "bg-[#A00000]"
                                    : "bg-amber-400"
                                  }`}
                                style={{ width: `${emp.progressPercent}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-gray-500 group-hover:text-gray-700">
                              <span className="font-semibold text-gray-800">{emp.contractedHours}h</span> scheduled
                              {" · "}
                              <span className="font-semibold text-gray-800">{emp.pendingHours}h</span> pending
                              {" · "}
                              <span className="font-semibold text-gray-800">{emp.workedHours}h</span> completed
                            </p>
                            <p className="text-[10px] font-semibold text-[#A00000] mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              View clock-ins →
                            </p>
                          </button>
                        </td>
                        <td className="px-5 py-4 min-w-[170px] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEmpForAbsences(emp);
                              setAbsencesOpen(true);
                            }}
                            className="text-left rounded-xl p-2 -m-2 hover:bg-emerald-50 transition-colors group w-full"
                            title="View absence dates"
                          >
                            <div className="inline-flex items-center gap-2 text-sm">
                              <Palmtree className="w-4 h-4 text-emerald-600" />
                              <div>
                                <p className="font-semibold text-gray-900 group-hover:text-emerald-900">
                                  {emp.holidaysRemaining}
                                  <span className="text-gray-400 font-normal"> / {emp.holidayEntitlement}</span>
                                </p>
                                <p className="text-[11px] text-gray-500 group-hover:text-emerald-700">
                                  {emp.holidaysTaken} taken in {emp.holidayYear || range.calendarYear}
                                </p>
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="px-5 py-4">
                          <EmployeeStatusPill status={emp.approvalStatus as any} />
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => navigate(`/employees/${emp.id}`)}
                            className="text-sm font-semibold text-[#A00000] hover:underline"
                          >
                            View record
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {detailOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            aria-label="Close"
            onClick={() => setDetailOpen(false)}
          />
          <div className="relative w-full max-w-3xl max-h-[85vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-200 flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[#A00000]">
                  <Clock className="w-4 h-4" />
                  <p className="text-xs font-bold uppercase tracking-wide">{progressLabel} hours breakdown</p>
                </div>
                <h2 className="text-lg font-bold text-gray-900 mt-1 truncate">
                  {detail?.employee.fullName || "Employee"}
                </h2>
                <p className="text-sm text-gray-500">
                  {detail?.from && detail?.to
                    ? detail.from === detail.to
                      ? detail.from
                      : `${detail.from} → ${detail.to}`
                    : rangeLabel || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {detailLoading ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
                </div>
              ) : detailError ? (
                <div className="py-10 text-center text-sm text-red-600">{detailError}</div>
              ) : detail ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Scheduled</p>
                      <p className="text-xl font-bold text-gray-900 mt-1">{detail.summary.contractedHours}h</p>
                    </div>
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Worked</p>
                      <p className="text-xl font-bold text-emerald-800 mt-1">{detail.summary.workedHours}h</p>
                    </div>
                    <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Pending</p>
                      <p className="text-xl font-bold text-amber-800 mt-1">{detail.summary.pendingHours}h</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 overflow-hidden">
                    <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                      <p className="text-sm font-bold text-gray-900">Clock-ins ({detail.summary.sessionCount})</p>
                      <p className="text-xs text-gray-500">
                        Total {detail.summary.totalMinutes} min · {detail.summary.progressPercent}% of schedule
                      </p>
                    </div>
                    {detail.sessions.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-gray-500">
                        No clock-in sessions in this period.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-500 border-b border-gray-100">
                              <th className="px-4 py-2.5">Date</th>
                              <th className="px-4 py-2.5">Clock in</th>
                              <th className="px-4 py-2.5">Clock out</th>
                              <th className="px-4 py-2.5">Duration</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {detail.sessions.map((s) => (
                              <tr key={s.id}>
                                <td className="px-4 py-3 font-semibold text-gray-800">{formatClockDate(s.date)}</td>
                                <td className="px-4 py-3 text-gray-700">{formatClockTime(s.clockInAt)}</td>
                                <td className="px-4 py-3 text-gray-700">
                                  {s.open ? (
                                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">
                                      Still clocked in
                                    </span>
                                  ) : (
                                    formatClockTime(s.clockOutAt)
                                  )}
                                </td>
                                <td className="px-4 py-3 font-semibold text-gray-900">
                                  {s.durationHours}h
                                  <span className="text-gray-400 font-normal text-xs ml-1">
                                    ({s.durationMinutes} min)
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
      {absencesOpen && selectedEmpForAbsences && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            aria-label="Close"
            onClick={() => setAbsencesOpen(false)}
          />
          <div className="relative w-full max-w-lg max-h-[85vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-200 flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-emerald-600">
                  <Palmtree className="w-4 h-4" />
                  <p className="text-xs font-bold uppercase tracking-wide">Absence Dates</p>
                </div>
                <h2 className="text-lg font-bold text-gray-900 mt-1 truncate">
                  {selectedEmpForAbsences.fullName}
                </h2>
                <p className="text-sm text-gray-500">
                  {selectedEmpForAbsences.holidaysTaken} days taken in {selectedEmpForAbsences.holidayYear || range.calendarYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAbsencesOpen(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {!selectedEmpForAbsences.absencesTaken || selectedEmpForAbsences.absencesTaken.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-500">
                  No absence dates found for this year.
                </div>
              ) : (
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-500 bg-gray-50 border-b border-gray-100">
                        <th className="px-4 py-2.5">Start Date</th>
                        <th className="px-4 py-2.5">End Date</th>
                        <th className="px-4 py-2.5">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedEmpForAbsences.absencesTaken.map((absence, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-3 font-semibold text-gray-800">{formatClockDate(absence.startDate)}</td>
                          <td className="px-4 py-3 text-gray-700">{formatClockDate(absence.endDate)}</td>
                          <td className="px-4 py-3 text-gray-700 capitalize">{absence.type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
