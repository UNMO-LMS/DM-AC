import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Palmtree,
  RefreshCw,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import { ManagementKpiCards, type ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import { EmployeeStatusPill } from "../../components/employees/EmployeeStatusPill";
import { EmployeeRolePills } from "../../components/employees/EmployeeRolePills";
import { AttendanceManagement } from "../../components/employees/AttendanceManagement";
import { useEmployees } from "../../hooks/useEmployees";
import { clockService } from "../../api/clockService";
import { api } from "../../lib/api";
import { exportToCsv } from "../../lib/exportCsv";
import { calculateTrendData } from "../../lib/trendUtils";
import { formatAccessRoles } from "../../types/employee.types";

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
type AttendanceTab = "overview" | "sessions";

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

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Presence", value: "all" },
  { label: "Clocked In", value: "clocked_in" },
  { label: "Online", value: "online" },
  { label: "Offline", value: "offline" },
  { label: "On Track (100%+)", value: "on_track" },
];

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

function exportAttendanceCsv(rows: AttendanceRow[]) {
  exportToCsv(`attendance-${new Date().toISOString().slice(0, 10)}`, rows, [
    { header: "Employee", value: (r) => r.fullName },
    { header: "Email", value: (r) => r.email },
    {
      header: "Role",
      value: (r) => formatAccessRoles(r.role, r.alsoMachinistApprovedAt),
    },
    { header: "Department", value: (r) => r.department || "" },
    { header: "Presence", value: (r) => presenceLabel(r.presence) },
    { header: "Scheduled (h)", value: (r) => r.contractedHours },
    { header: "Worked (h)", value: (r) => r.workedHours },
    { header: "Pending (h)", value: (r) => r.pendingHours },
    { header: "Progress (%)", value: (r) => r.progressPercent },
    { header: "Holidays Remaining", value: (r) => r.holidaysRemaining },
    { header: "Holiday Entitlement", value: (r) => r.holidayEntitlement },
  ]);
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
        className="appearance-none h-9 pl-3 pr-8 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 cursor-pointer"
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
    </div>
  );
}

export const EmployeeAttendancePage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AttendanceTab>("overview");
  const [period, setPeriod] = useState<Period>("month");
  const [date, setDate] = useState(todayStr);
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [range, setRange] = useState({
    from: "",
    to: "",
    calendarYear: new Date().getFullYear(),
  });
  const [filterOpts, setFilterOpts] = useState<{
    departments: string[];
    roles: string[];
  }>({
    departments: [],
    roles: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<AttendanceDetailPayload | null>(null);
  const [absencesOpen, setAbsencesOpen] = useState(false);
  const [selectedEmpForAbsences, setSelectedEmpForAbsences] =
    useState<AttendanceRow | null>(null);

  const {
    employees,
    attendance,
    attendanceLoading,
    loadAttendance,
  } = useEmployees();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ period, date });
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
  }, [period, date, department, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const openProgressDetail = useCallback(
    async (emp: AttendanceRow) => {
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
    },
    [period, date]
  );

  const rangeLabel = useMemo(() => {
    if (!range.from) return "";
    if (period === "day" || range.from === range.to) return range.from;
    return `${range.from} → ${range.to}`;
  }, [range, period]);

  const progressLabel =
    period === "day" ? "Day" : period === "week" ? "Week" : "Month";

  const searchPredicate = useCallback((emp: AttendanceRow, term: string) => {
    const s = term.toLowerCase();
    return [
      emp.fullName,
      emp.email,
      emp.department,
      emp.role,
      formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt),
    ].some((f) => f?.toLowerCase().includes(s));
  }, []);

  const statusPredicate = useCallback((emp: AttendanceRow, statusValue: string) => {
    if (statusValue === "all") return true;
    if (statusValue === "on_track") return emp.progressPercent >= 100;
    return emp.presence === statusValue;
  }, []);

  const kpiCards: ManagementKpiCardItem[] = useMemo(() => {
    const total = rows.length;
    const clockedIn = rows.filter((r) => r.presence === "clocked_in").length;
    const online = rows.filter((r) => r.presence === "online").length;
    const offline = rows.filter((r) => r.presence === "offline").length;
    const onTrack = rows.filter((r) => r.progressPercent >= 100).length;

    const allTrend = calculateTrendData(employees, "createdAt");
    const clockedInIds = new Set(rows.filter((r) => r.presence === "clocked_in").map((r) => r.id));
    const onlineIds = new Set(rows.filter((r) => r.presence === "online").map((r) => r.id));
    const offlineIds = new Set(rows.filter((r) => r.presence === "offline").map((r) => r.id));
    const onTrackIds = new Set(rows.filter((r) => r.progressPercent >= 100).map((r) => r.id));

    const clockedInTrend = calculateTrendData(employees, "createdAt", undefined, (e) => clockedInIds.has(e.id));
    const onlineTrend = calculateTrendData(employees, "createdAt", undefined, (e) => onlineIds.has(e.id));
    const offlineTrend = calculateTrendData(employees, "createdAt", undefined, (e) => offlineIds.has(e.id));
    const onTrackTrend = calculateTrendData(employees, "createdAt", undefined, (e) => onTrackIds.has(e.id));

    return [
      {
        id: "all",
        label: "All Staff",
        count: total,
        amount: rangeLabel || `${progressLabel} view`,
        sparklineData: allTrend.sparklineData,
        accentColor: "#9E0000",
        activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
      },
      {
        id: "clocked_in",
        label: "Clocked In",
        count: clockedIn,
        amount: "Active shift",
        sparklineData: clockedInTrend.sparklineData,
        accentColor: "#C26D1F",
        activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
      },
      {
        id: "online",
        label: "Online",
        count: online,
        amount: "Connected",
        sparklineData: onlineTrend.sparklineData,
        accentColor: "#15803D",
        activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
      },
      {
        id: "offline",
        label: "Offline",
        count: offline,
        amount: "Not active",
        sparklineData: offlineTrend.sparklineData,
        accentColor: "#4B5563",
        activeBackground: "linear-gradient(135deg, #6B7280 0%, #4B5563 100%)",
      },
      {
        id: "on_track",
        label: "On Track (100%+)",
        count: onTrack,
        amount: `${progressLabel} target met`,
        sparklineData: onTrackTrend.sparklineData,
        accentColor: "#2563EB",
        activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
      },
    ];
  }, [rows, employees, rangeLabel, progressLabel]);

  const columns: ManagementTableColumn<AttendanceRow>[] = useMemo(
    () => [
      {
        header: "Employee",
        className: "min-w-[250px]",
        sortValue: (emp) => emp.fullName,
        cell: (emp) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0" title={presenceLabel(emp.presence)}>
              <EmployeeHoverCard
                employee={{
                  id: emp.id,
                  name: emp.fullName,
                  jobTitle: emp.designation,
                  department: emp.department || undefined,
                  status: emp.approvalStatus === "blocked" ? "inactive" : "active",
                  avatarUrl: emp.profileImage,
                  avatarPresetId: emp.avatarPresetId,
                }}
              >
                {(display) => (
                  <EmployeeAvatar
                    name={display.name || emp.fullName}
                    avatarUrl={display.avatarUrl}
                    avatarPresetId={display.avatarPresetId}
                    size="sm"
                  />
                )}
              </EmployeeHoverCard>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${presenceDot(
                  emp.presence
                )}`}
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="font-semibold text-[#111827] text-[13px] truncate">
                {emp.fullName}
              </div>
              <div className="text-[11px] text-gray-400 truncate mt-0.5">
                {emp.weeklyContractedHours}h/wk
                {emp.shiftLabel ? ` · ${emp.shiftLabel}` : ""}
              </div>
            </div>
          </div>
        ),
      },
      {
        header: "Role",
        className: "min-w-[165px] whitespace-nowrap",
        sortValue: (emp) => formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt),
        cell: (emp) => (
          <EmployeeRolePills
            role={emp.role}
            alsoMachinistApprovedAt={emp.alsoMachinistApprovedAt}
          />
        ),
      },
      {
        header: "Department",
        className: "w-[160px] whitespace-nowrap",
        sortValue: (emp) => emp.department || "",
        cell: (emp) =>
          emp.department ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-violet-200 bg-violet-50 text-violet-700 text-[11.5px] font-semibold">
              {emp.department}
            </span>
          ) : (
            <span className="text-[13px] text-gray-300">—</span>
          ),
      },
      {
        header: `${progressLabel} Progress`,
        className: "min-w-[220px]",
        sortValue: (emp) => emp.progressPercent,
        cell: (emp) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void openProgressDetail(emp);
            }}
            className="w-full text-left rounded-lg p-1.5 -m-1.5 hover:bg-red-50/60 transition-colors group cursor-pointer"
            title={`View ${progressLabel.toLowerCase()} clock-ins and hours`}
          >
            <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden mb-1.5">
              <div
                className={`h-full rounded-full ${
                  emp.progressPercent >= 100
                    ? "bg-emerald-500"
                    : emp.progressPercent >= 60
                      ? "bg-[#9E0000]"
                      : "bg-amber-400"
                }`}
                style={{ width: `${Math.min(100, emp.progressPercent)}%` }}
              />
            </div>
            <p className="text-[11.5px] text-gray-500 group-hover:text-gray-700">
              <span className="font-semibold text-gray-800">{emp.workedHours}h</span> /{" "}
              {emp.contractedHours}h
              {emp.pendingHours > 0 ? (
                <span className="text-gray-400"> · {emp.pendingHours}h left</span>
              ) : null}
            </p>
          </button>
        ),
      },
      {
        header: `Holidays (${range.calendarYear})`,
        className: "min-w-[165px] whitespace-nowrap",
        sortValue: (emp) => emp.holidaysRemaining,
        cell: (emp) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedEmpForAbsences(emp);
              setAbsencesOpen(true);
            }}
            className="text-left rounded-lg p-1.5 -m-1.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer"
            title="View absence dates"
          >
            <div className="inline-flex items-center gap-2 text-[13px]">
              <Palmtree className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="leading-tight">
                <p className="font-semibold text-gray-900">
                  {emp.holidaysRemaining}
                  <span className="text-gray-400 font-normal"> / {emp.holidayEntitlement}</span>
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {emp.holidaysTaken} taken in {emp.holidayYear || range.calendarYear}
                </p>
              </div>
            </div>
          </button>
        ),
      },
      {
        header: "Status",
        className: "w-[120px] whitespace-nowrap",
        sortValue: (emp) => emp.approvalStatus || "",
        cell: (emp) => <EmployeeStatusPill status={emp.approvalStatus as any} />,
      },
      {
        header: "Action",
        className: "w-[72px] whitespace-nowrap",
        headerClassName: "text-center",
        cell: (emp) => (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/employees/${emp.id}`);
              }}
              className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
              title="View employee profile"
              aria-label="View employee profile"
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        ),
      },
    ],
    [progressLabel, range.calendarYear, openProgressDetail, navigate]
  );

  const tabToggle = (
    <div className="inline-flex items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80">
      <button
        type="button"
        onClick={() => setActiveTab("overview")}
        className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
          activeTab === "overview"
            ? "bg-white text-[#9E0000] shadow-xs"
            : "text-gray-600 hover:text-gray-900"
        }`}
      >
        Overview
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("sessions")}
        className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
          activeTab === "sessions"
            ? "bg-white text-[#9E0000] shadow-xs"
            : "text-gray-600 hover:text-gray-900"
        }`}
      >
        Sessions &amp; Checks
      </button>
    </div>
  );

  const overviewTopSection = (
    <div className="flex flex-col gap-3">
      <ManagementKpiCards
        cards={kpiCards}
        activeId={activeFilter}
        onSelect={setActiveFilter}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80">
            {(["day", "week", "month"] as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`h-8 px-2.5 rounded-md text-[12px] font-semibold transition-all cursor-pointer ${
                  period === p
                    ? "bg-white text-gray-900 shadow-xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {p === "day" ? "Daily" : p === "week" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 h-9 rounded-lg border border-gray-200 bg-white px-1 max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setDate((d) => shiftDate(d, period, -1))}
              className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 cursor-pointer"
              title={`Previous ${period}`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || todayStr())}
              className="px-1.5 py-1 text-[12.5px] font-semibold text-gray-800 border-0 focus:outline-none focus:ring-0 bg-transparent"
            />
            <button
              type="button"
              onClick={() => setDate((d) => shiftDate(d, period, 1))}
              className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 cursor-pointer"
              title={`Next ${period}`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDate(todayStr())}
              className="px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-[#9E0000] hover:bg-red-50 rounded-md cursor-pointer"
            >
              Today
            </button>
          </div>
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
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
            title="Refresh attendance"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>
    </div>
  );

  if (activeTab === "overview" && loading && rows.length === 0) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      {activeTab === "sessions" ? (
        <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
              Attendance Management
            </h1>
            <div className="flex items-center gap-2.5">
              {tabToggle}
              <NotificationBellButton />
            </div>
          </div>

          <AttendanceManagement
            employees={employees}
            records={attendance}
            loading={attendanceLoading}
            onLoad={loadAttendance}
            onCreate={async (payload) => {
              try {
                await clockService.createSession({
                  userId: payload.userId,
                  date: payload.date,
                  clockInAt: payload.clockInAt,
                  clockOutAt: payload.clockOutAt || null,
                });
                showSuccessToast("Session added");
              } catch (err: any) {
                toast.error(err?.response?.data?.message || "Failed to add session");
                throw err;
              }
            }}
            onUpdate={async (id, payload) => {
              try {
                await clockService.updateSession(id, {
                  date: payload.date,
                  clockInAt: payload.clockInAt,
                  clockOutAt: payload.clockOutAt || null,
                });
                showSuccessToast("Session updated");
              } catch (err: any) {
                toast.error(err?.response?.data?.message || "Failed to update session");
                throw err;
              }
            }}
            onDelete={async (id) => {
              showConfirmModal({
                title: "Delete this session?",
                message: "This cannot be undone.",
                confirmText: "Delete",
                cancelText: "Cancel",
                type: "danger",
                onConfirm: async () => {
                  try {
                    await clockService.deleteSession(id);
                    showSuccessToast("Session deleted");
                    loadAttendance();
                  } catch (err: any) {
                    toast.error(
                      err?.response?.data?.message || "Failed to delete session"
                    );
                  }
                },
              });
            }}
          />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load attendance
          </p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="px-4 py-2 bg-[#9E0000] text-white rounded-lg text-sm font-semibold hover:bg-[#820000] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <ManagementListShell
          title="Attendance Management"
          headerExtra={tabToggle}
          onExport={(filteredRows) => exportAttendanceCsv(filteredRows)}
          disableCsvDatePrompt
          customTopSection={overviewTopSection}
          searchPlaceholder="Search employees..."
          searchPredicate={searchPredicate}
          statusOptions={STATUS_OPTIONS}
          activeStatus={activeFilter}
          onStatusChange={setActiveFilter}
          statusPredicate={statusPredicate}
          data={rows}
          columns={columns}
          getRowKey={(emp) => emp.id}
          getRowLink={(emp) => `/employees/${emp.id}`}
          pageSize={12}
          ledgerStyle
          emptyTitle="No attendance records found"
          emptyDescription="Try adjusting your search term, date range, or filters."
        />
      )}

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
                <div className="flex items-center gap-2 text-[#9E0000]">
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
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {detailLoading ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-[#9E0000]" />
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
                  {selectedEmpForAbsences.holidaysTaken} days taken in{" "}
                  {selectedEmpForAbsences.holidayYear || range.calendarYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAbsencesOpen(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {!selectedEmpForAbsences.absencesTaken ||
              selectedEmpForAbsences.absencesTaken.length === 0 ? (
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
                          <td className="px-4 py-3 font-semibold text-gray-800">
                            {formatClockDate(absence.startDate)}
                          </td>
                          <td className="px-4 py-3 text-gray-700">
                            {formatClockDate(absence.endDate)}
                          </td>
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
