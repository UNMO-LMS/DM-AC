import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Users,
  Wrench,
} from "lucide-react";
import { PinPad } from "../../components/clock/PinPad";
import { AttendanceRollupModal } from "../../components/clock/AttendanceRollupModal";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { DashboardReportDownloadButton } from "../../components/reports/DashboardReportDownloadButton";
import { clockService } from "../../api/clockService";
import { employeeService } from "../../api/employeeService";
import type { ClockMode, ClockSessionRow, KioskAuthUser } from "../../types/clock.types";
import type { ClockSessionRecord, Employee } from "../../types/employee.types";
import { useWakeLock } from "../../hooks/useWakeLock";
import { useKioskTokenRefresh } from "../../hooks/useKioskTokenRefresh";
import { useKioskAutoRefresh } from "../../hooks/useKioskAutoRefresh";

const UK_TZ = "Europe/London";
const CLOCK_AUTO_REFRESH_KEY = "clockInKioskAutoRefresh";
const CLOCK_AUTO_REFRESH_MS = 60_000;

type DeviceMode = "loading" | "kiosk" | "normal" | "unauthorized";
type GreetingState = { text: string; tone: "success" | "warning" } | null;

function todayDateStr() {
  return new Date().toLocaleDateString("en-CA", { timeZone: UK_TZ });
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

function elapsedSince(iso: string | undefined | null, nowMs: number) {
  if (!iso) return "—";
  const diffMins = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60_000));
  const h = Math.floor(diffMins / 60);
  const m = diffMins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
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

function isAdminOrDirector(role?: string) {
  const r = (role || "").toLowerCase();
  return r === "admin" || r === "director";
}

const MODE_OPTIONS: Array<{
  id: ClockMode;
  label: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: "in",
    label: "Clock-In",
    icon: LogIn,
    activeClass: "bg-[#9E0000] text-white shadow-sm",
  },
  {
    id: "out",
    label: "Clock-Out",
    icon: LogOut,
    activeClass: "bg-[#9E0000] text-white shadow-sm",
  },
  {
    id: "machine_check",
    label: "Machine Check",
    icon: Wrench,
    activeClass: "bg-[#111827] text-white shadow-sm",
  },
];

export const ClockIn: React.FC = () => {
  const [deviceMode, setDeviceMode] = useState<DeviceMode>("loading");
  const [kioskUser, setKioskUser] = useState<KioskAuthUser | null>(null);

  const [clockMode, setClockMode] = useState<ClockMode>("in");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [greeting, setGreeting] = useState<GreetingState>(null);
  const [todaySessions, setTodaySessions] = useState<ClockSessionRow[]>([]);
  const [lastEmployeeId, setLastEmployeeId] = useState<number | null>(null);
  const [lastEmployeeName, setLastEmployeeName] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [liveTime, setLiveTime] = useState("--:--");
  const [liveSeconds, setLiveSeconds] = useState("--");
  const [liveDate, setLiveDate] = useState("--");

  // Live board
  const [liveBoard, setLiveBoard] = useState<ClockSessionRecord[]>([]);
  const [boardSearch, setBoardSearch] = useState("");
  const [boardRefreshing, setBoardRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(() => {
    try {
      return localStorage.getItem(CLOCK_AUTO_REFRESH_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [lastBoardRefresh, setLastBoardRefresh] = useState<Date | null>(null);

  // Export dropdown
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [exportMenuOpen]);

  // Rollup Modal States
  const [showRollupModal, setShowRollupModal] = useState(false);
  const [rollupFromDate, setRollupFromDate] = useState("");
  const [rollupToDate, setRollupToDate] = useState("");
  const [rollupEmployeeFilter, setRollupEmployeeFilter] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rollupRecords, setRollupRecords] = useState<ClockSessionRecord[]>([]);
  const [rollupLoading, setRollupLoading] = useState(false);
  const [rollupView, setRollupView] = useState<"attendance" | "machine_checks">("attendance");

  const isKioskDevice = deviceMode === "kiosk";
  const pinReady = deviceMode === "kiosk" || deviceMode === "normal";
  useWakeLock(isKioskDevice);
  useKioskTokenRefresh(isKioskDevice);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const kiosk = await clockService.getKioskDeviceStatus();
        if (cancelled) return;
        if (kiosk.ok && kiosk.kiosk && kiosk.user && isAdminOrDirector(kiosk.user.role)) {
          setKioskUser(kiosk.user);
          setDeviceMode("kiosk");
          return;
        }

        const session = await clockService.getSession();
        if (cancelled) return;
        if (session.ok && session.user && isAdminOrDirector(session.user.role)) {
          setKioskUser(session.user);
          setDeviceMode("normal");
          return;
        }

        setDeviceMode("unauthorized");
      } catch {
        if (!cancelled) setDeviceMode("unauthorized");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!pinReady) return;
    const tick = () => {
      const now = new Date();
      setNowMs(now.getTime());
      setLiveTime(
        now.toLocaleTimeString("en-GB", {
          timeZone: UK_TZ,
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
        })
      );
      setLiveSeconds(
        now
          .toLocaleTimeString("en-GB", {
            timeZone: UK_TZ,
            hour12: false,
            second: "2-digit",
          })
          .padStart(2, "0")
      );
      setLiveDate(
        now.toLocaleDateString("en-GB", {
          timeZone: UK_TZ,
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      );
    };
    tick();
    const id = window.setInterval(tick, 1_000);
    return () => window.clearInterval(id);
  }, [pinReady]);

  const loadTodaySessions = useCallback(async (userId: number) => {
    const today = todayDateStr();
    try {
      const records = await clockService.getRecords({ from: today, to: today, userId });
      setTodaySessions(records.filter((r) => r.date === today));
    } catch {
      setTodaySessions([]);
    }
  }, []);

  const loadLiveBoard = useCallback(async () => {
    const today = todayDateStr();
    setBoardRefreshing(true);
    try {
      const records = await clockService.getRecords({ from: today, to: today });
      setLiveBoard(records.filter((r) => r.date === today));
      setLastBoardRefresh(new Date());
    } catch {
      setLiveBoard([]);
    } finally {
      setBoardRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!pinReady) return;
    let cancelled = false;
    const today = todayDateStr();
    clockService
      .getRecords({ from: today, to: today })
      .then((records) => {
        if (cancelled) return;
        setLiveBoard(records.filter((r) => r.date === today));
        setLastBoardRefresh(new Date());
      })
      .catch(() => {
        if (!cancelled) setLiveBoard([]);
      });
    return () => {
      cancelled = true;
    };
  }, [pinReady]);

  useEffect(() => {
    try {
      localStorage.setItem(CLOCK_AUTO_REFRESH_KEY, autoRefresh ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [autoRefresh]);

  const currentlyIn = useMemo(
    () =>
      liveBoard.filter(
        (r) =>
          r.clockInAt &&
          !r.clockOutAt &&
          r.entryType !== "machine_check" &&
          r.clockOutDisplay !== "Machine Check"
      ),
    [liveBoard]
  );

  const filteredCurrentlyIn = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    if (!q) return currentlyIn;
    return currentlyIn.filter((r) => (r.fullName || "").toLowerCase().includes(q));
  }, [currentlyIn, boardSearch]);

  const handleLock = async () => {
    try {
      await clockService.lockKioskDevice();
    } catch {
      /* ignore */
    }
    window.location.href = "/app/kiosk/unlock";
  };

  const handlePinSubmit = async (pin: string) => {
    setPinLoading(true);
    setPinError(null);
    setGreeting(null);
    try {
      const pinResult = await clockService.validatePin(pin);
      if (!pinResult.ok || !pinResult.userId) {
        if (pinResult.lockedOut) {
          setPinError(pinResult.message || "Too many attempts. Please wait.");
        } else {
          setPinError(pinResult.message || "Invalid PIN");
        }
        return;
      }

      const userId = pinResult.userId;
      const fullName = pinResult.fullName || "Employee";
      setLastEmployeeId(userId);
      setLastEmployeeName(fullName);

      if (clockMode === "in") {
        const result = await clockService.clockIn(userId, null, null);
        if (result.alreadyClockedIn) {
          setGreeting({
            text: `Hi ${fullName}, you are already clocked in. Please clock out first.`,
            tone: "warning",
          });
          toast.error(result.message || "Already clocked in, clock out first");
          return;
        }
        if (!result.ok) throw new Error(result.message || "Clock-in failed");
        const h = new Date().getHours();
        const timeOfDay = h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
        setGreeting({
          text: `Hi ${fullName}, ${timeOfDay}! You have successfully clocked in.`,
          tone: "success",
        });
        toast.success("Clocked in");
      } else if (clockMode === "machine_check") {
        const result = await clockService.machineCheck(userId, null, null);
        if (!result.ok) throw new Error(result.message || "Machine check failed");
        setGreeting({
          text: `Hi ${fullName}, machine check recorded at ${formatTime(result.clockInAt)}.`,
          tone: "success",
        });
        toast.success("Machine check recorded");
      } else {
        const result = await clockService.clockOut(userId, null, null);
        if (result.alreadyClockedOut) {
          setGreeting({
            text: `Hi ${fullName}, you are already clocked out. Please clock in first.`,
            tone: "warning",
          });
          toast.error(result.message || "Already clocked out, clock in first");
          return;
        }
        if (!result.ok) throw new Error(result.message || "Clock-out failed");
        const dayMins = result.totalMinutesToday ?? result.totalMinutes ?? 0;
        const hrs = Math.floor(dayMins / 60);
        const m = dayMins % 60;
        setGreeting({
          text: `Good Night, ${fullName}! Total working time today: ${hrs} h ${m} m.`,
          tone: "success",
        });
        toast.success(`Clocked out, ${hrs}h ${m}m today`);
      }

      await loadTodaySessions(userId);
      await loadLiveBoard();
      window.setTimeout(() => setGreeting(null), 5000);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : "PIN verification failed");
      setPinError(msg);
    } finally {
      setPinLoading(false);
    }
  };

  const kioskRole = kioskUser?.role;
  const loadRollupRecords = useCallback(
    async (from: string, to: string, empFilter: string) => {
      setRollupLoading(true);
      try {
        const filterUserId =
          kioskRole === "admin" ? undefined : empFilter ? Number(empFilter) : undefined;
        const records = await clockService.getRecords({
          from: from || undefined,
          to: to || undefined,
          userId: filterUserId,
        });
        setRollupRecords(records);
      } catch {
        setRollupRecords([]);
      } finally {
        setRollupLoading(false);
      }
    },
    [kioskRole]
  );

  const handleOpenRollup = async () => {
    const today = new Date();
    const to = today.toISOString().slice(0, 10);
    const fromDateObj = new Date(today);
    fromDateObj.setDate(fromDateObj.getDate() - 7);
    const from = fromDateObj.toISOString().slice(0, 10);
    setRollupToDate(to);
    setRollupFromDate(from);
    setRollupEmployeeFilter("");
    setShowRollupModal(true);

    if (kioskUser?.role === "director") {
      try {
        const list = await employeeService.getAll();
        setEmployees(
          list.filter(
            (u) => u.role === "machinist" || u.role === "admin" || u.role === "director"
          )
        );
      } catch {
        setEmployees([]);
      }
    }
    void loadRollupRecords(from, to, "");
  };

  useKioskAutoRefresh(
    async () => {
      await loadLiveBoard();
      if (lastEmployeeId) await loadTodaySessions(lastEmployeeId);
      if (showRollupModal) {
        await loadRollupRecords(rollupFromDate, rollupToDate, rollupEmployeeFilter);
      }
    },
    pinReady && autoRefresh,
    CLOCK_AUTO_REFRESH_MS
  );

  const exportLiveBoardCsv = () => {
    if (liveBoard.length === 0) {
      toast.error("No records to export for today");
      return;
    }
    const headers = ["Employee", "Role", "Date", "Clocked In", "Clocked Out", "Entry Type", "Duration"];
    const rows = liveBoard.map((r) => {
      const durationStr =
        r.entryType === "machine_check"
          ? "—"
          : formatDuration(r.durationMinutes ?? r.totalMinutes);
      const inTime = r.clockInAt
        ? new Date(r.clockInAt).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: UK_TZ,
          })
        : "—";
      const outTime =
        r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check"
          ? "Machine Check"
          : r.clockOutAt
            ? new Date(r.clockOutAt).toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: UK_TZ,
              })
            : "—";
      return [
        `"${r.fullName || ""}"`,
        `"${r.role || ""}"`,
        `"${r.date || ""}"`,
        `"${inTime}"`,
        `"${outTime}"`,
        `"${r.entryType === "machine_check" ? "Machine Check" : "Attendance"}"`,
        `"${durationStr}"`,
      ].join(",");
    });
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `time-clock-${todayDateStr()}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("CSV Downloaded");
  };

  const handleDownloadCsv = () => {
    if (rollupRecords.length === 0) {
      toast.error("No records to download");
      return;
    }
    const headers = [
      "Employee",
      "Role",
      "Date",
      "Clocked In",
      "Clocked Out",
      "Entry Type",
      "Duration",
    ];
    const rows = rollupRecords.map((r) => {
      const durationStr =
        r.entryType === "machine_check"
          ? "—"
          : formatDuration(r.durationMinutes ?? r.totalMinutes);
      const inTime = r.clockInAt
        ? new Date(r.clockInAt).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: UK_TZ,
          })
        : "—";
      const outTime =
        r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check"
          ? "Machine Check"
          : r.clockOutAt
            ? new Date(r.clockOutAt).toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: UK_TZ,
              })
            : "—";
      return [
        `"${r.fullName || ""}"`,
        `"${r.role || ""}"`,
        `"${r.date || ""}"`,
        `"${inTime}"`,
        `"${outTime}"`,
        `"${r.entryType === "machine_check" ? "Machine Check" : "Attendance"}"`,
        `"${durationStr}"`,
      ].join(",");
    });
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance-rollup-${rollupFromDate}-to-${rollupToDate}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("CSV Downloaded");
  };

  const displaySessions = todaySessions.filter((s) =>
    clockMode === "machine_check"
      ? s.entryType === "machine_check" || s.clockOutDisplay === "Machine Check"
      : s.entryType !== "machine_check" && s.clockOutDisplay !== "Machine Check"
  );

  const totalTodayMins = todaySessions
    .filter((s) => s.entryType !== "machine_check" && s.clockOutDisplay !== "Machine Check")
    .reduce((sum, r) => sum + (r.durationMinutes ?? r.totalMinutes ?? 0), 0);

  const renderContent = () => {
    if (deviceMode === "loading") {
      return (
        <div className="min-h-[calc(100vh-140px)] flex flex-col items-center justify-center p-6 gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-gray-200 border-t-[#9E0000] animate-spin" />
          <p className="text-[13px] text-gray-500 font-medium">Loading Time Clock…</p>
        </div>
      );
    }

    return (
      <TagGatedSection entityType="clock_in" sectionKey="clock_records">
        <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
          {/* Top Header Row — single clean header matching ManagementListShell */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
            <div>
              <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
                Time Clock
              </h1>
              <p className="text-[12.5px] text-gray-500 mt-0.5 leading-snug">
                Shop-floor attendance, live active roster, and machine check terminal
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label
                className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer select-none"
                title="Automatically refresh live board every 60 seconds"
              >
                <span
                  role="switch"
                  aria-checked={autoRefresh}
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                    autoRefresh ? "bg-[#9E0000]" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform ${
                      autoRefresh ? "translate-x-3.5" : "translate-x-0.5"
                    }`}
                  />
                </span>
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="sr-only"
                />
                <span>Auto-refresh</span>
              </label>

              <button
                type="button"
                onClick={() => void loadLiveBoard()}
                disabled={boardRefreshing}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] disabled:opacity-60 cursor-pointer"
                title="Refresh live board"
                aria-label="Refresh live board"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${boardRefreshing ? "animate-spin" : ""}`} />
              </button>

              {!isKioskDevice && <NotificationBellButton />}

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
                            exportLiveBoardCsv();
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-[13px] text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer flex items-center gap-2.5"
                        >
                          <FileSpreadsheet className="w-4 h-4 text-gray-500 shrink-0" />
                          <span className="font-medium">Export CSV ({liveBoard.length})</span>
                        </button>
                      </div>
                    ) : null
                  }
                />
              </div>

              <button
                type="button"
                onClick={handleOpenRollup}
                className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
              >
                View Rollup
              </button>

              {isKioskDevice && (
                <button
                  type="button"
                  onClick={handleLock}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#111827] hover:bg-gray-800 text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Access</span>
                </button>
              )}
            </div>
          </div>

          {/* Main Balanced 2-Column Content (locked height — unaffected by active staff count) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT: Live Clock + Currently Clocked-In Roster (scrolls internally) */}
            <section className="lg:col-span-6 xl:col-span-7 flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden min-h-0 lg:relative">
              <div className="lg:absolute lg:inset-0 flex flex-col min-h-0">
                {/* Clean Live Time Strip inside left card */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-5 py-5 border-b border-gray-100 bg-gray-50/50">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      <Clock className="w-3.5 h-3.5 text-[#9E0000]" />
                      <span>UK Time ({UK_TZ})</span>
                    </div>
                    <div className="flex items-baseline gap-1 mt-1 tabular-nums leading-none">
                      <span className="text-4xl sm:text-5xl font-bold text-[#111827] tracking-tight">
                        {liveTime}
                      </span>
                      <span className="text-xl sm:text-2xl font-medium text-gray-400">
                        :{liveSeconds}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 font-medium mt-1.5">{liveDate}</p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      {currentlyIn.length} clocked in
                    </span>
                    {lastBoardRefresh && (
                      <span className="text-[11px] text-gray-400">
                        Synced{" "}
                        {lastBoardRefresh.toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: UK_TZ,
                        })}
                      </span>
                    )}
                  </div>
                </div>

                {/* Currently Clocked In Roster Header */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-bold text-[#111827]">
                      Currently Clocked In
                    </h2>
                    <span className="text-xs text-gray-400 font-medium">
                      ({filteredCurrentlyIn.length === currentlyIn.length
                        ? `${currentlyIn.length} active`
                        : `${filteredCurrentlyIn.length} of ${currentlyIn.length}`})
                    </span>
                  </div>

                  {currentlyIn.length > 0 && (
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={boardSearch}
                        onChange={(e) => setBoardSearch(e.target.value)}
                        placeholder="Search active staff…"
                        className="w-full h-9 rounded-lg bg-white border border-gray-200 pl-8 pr-3 text-[13px] text-gray-800 outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                      />
                    </div>
                  )}
                </div>

                {/* Roster List — strictly scrolls within locked card height */}
                <div className="flex-1 min-h-0 flex flex-col p-5 overflow-y-auto max-h-[340px] lg:max-h-none">
                  {currentlyIn.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/50 py-10 px-4 text-center">
                      <Users className="w-8 h-8 text-gray-300 mb-2" />
                      <p className="text-[13.5px] font-semibold text-gray-600">
                        No one is clocked in right now
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Clocked-in employees will appear here automatically.
                      </p>
                    </div>
                  ) : filteredCurrentlyIn.length === 0 ? (
                    <p className="text-[13px] text-gray-400 text-center py-8">
                      No active employees match &ldquo;{boardSearch}&rdquo;.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
                      {filteredCurrentlyIn.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-semibold text-gray-700 flex items-center justify-center">
                                {initials(r.fullName)}
                              </div>
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-white" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-[#111827] truncate">
                                {r.fullName || "Employee"}
                              </div>
                              <div className="text-[11px] font-mono text-gray-500">
                                In at {formatTime(r.clockInAt)}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-semibold font-mono tabular-nums">
                            {elapsedSince(r.clockInAt, nowMs)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* RIGHT: PIN Kiosk Terminal — dictates natural row height */}
            <section className="lg:col-span-6 xl:col-span-5 flex flex-col bg-white rounded-xl p-5 sm:p-6 border border-gray-200 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className="mb-4">
                <h2 className="text-[14px] font-bold text-[#111827]">PIN Terminal</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Select an action and enter your 4-digit PIN
                </p>
              </div>

              {/* Animated Mode Switcher */}
              <div className="grid grid-cols-3 gap-1 mb-5 bg-gray-100 p-1 rounded-lg relative">
                {MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = clockMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setClockMode(opt.id);
                        setPinError(null);
                      }}
                      className={`relative py-2 px-2 rounded-md font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 z-10 cursor-pointer ${
                        active ? "text-white" : "text-gray-600 hover:text-[#111827]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="clock-mode-active-pill"
                          transition={{ type: "spring", stiffness: 450, damping: 32 }}
                          className={`absolute inset-0 rounded-md -z-10 ${opt.activeClass}`}
                        />
                      )}
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {clockMode === "machine_check" && (
                  <motion.div
                    key="mc-note"
                    initial={{ opacity: 0, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    className="mb-4 rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-xs text-gray-600 text-center"
                  >
                    Logs a machine check timestamp only — no clock-out required.
                  </motion.div>
                )}
              </AnimatePresence>

              <PinPad
                onSubmit={handlePinSubmit}
                error={pinError || undefined}
                disabled={pinLoading}
                loading={pinLoading}
                mode={clockMode}
              />

              <AnimatePresence>
                {greeting && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className={`mt-4 p-3 rounded-lg border text-[13px] font-medium flex items-start gap-2 ${
                      greeting.tone === "success"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    {greeting.tone === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <span>{greeting.text}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="mt-4 text-[11.5px] text-gray-500 text-center">
                To take a break: clock out, then clock in again when you return.
              </p>

              {kioskUser && (
                <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-center gap-1.5 text-[11.5px] text-gray-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>
                    {isKioskDevice
                      ? `Kiosk unlocked by ${kioskUser.fullName}`
                      : `Signed in as ${kioskUser.fullName}`}
                  </span>
                </div>
              )}
            </section>
          </div>

          {/* Today's Sessions — full-width row below so it never distorts the PIN Terminal height */}
          <AnimatePresence>
            {(displaySessions.length > 0 || lastEmployeeId) && (
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-gray-100">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#111827]">
                      Today&apos;s {clockMode === "machine_check" ? "Machine Checks" : "Sessions"}
                    </h3>
                    {lastEmployeeName && (
                      <p className="text-xs text-gray-500 mt-0.5">{lastEmployeeName}</p>
                    )}
                  </div>
                  {clockMode !== "machine_check" && displaySessions.length > 0 && (
                    <span className="px-2.5 py-1 rounded-md bg-[#9E0000]/[0.07] text-[#9E0000] text-xs font-semibold tabular-nums">
                      Total: {formatDuration(totalTodayMins)}
                    </span>
                  )}
                </div>

                {displaySessions.length === 0 ? (
                  <p className="text-[13px] text-gray-400 text-center py-6">
                    No {clockMode === "machine_check" ? "machine checks" : "sessions"} yet today.
                  </p>
                ) : (
                  <div className="overflow-auto max-h-56">
                    <table className="w-full text-[13px]">
                      <thead className="sticky top-0 bg-gray-50 border-b border-gray-200">
                        <tr className="text-[11px] uppercase tracking-wider text-gray-500">
                          <th className="py-2.5 px-5 text-left font-semibold">
                            {clockMode === "machine_check" ? "Time" : "Clock In"}
                          </th>
                          <th className="py-2.5 px-5 text-left font-semibold">
                            {clockMode === "machine_check" ? "Type" : "Clock Out"}
                          </th>
                          {clockMode !== "machine_check" && (
                            <th className="py-2.5 px-5 text-right font-semibold">Duration</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {displaySessions.map((r) => (
                          <tr key={r.id} className="align-middle hover:bg-gray-50/70">
                            <td className="py-2.5 px-5 font-mono text-gray-700 tabular-nums">
                              {formatTime(r.clockInAt)}
                            </td>
                            <td className="py-2.5 px-5 font-mono text-gray-700 tabular-nums">
                              {r.entryType === "machine_check" ||
                              r.clockOutDisplay === "Machine Check" ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-xs font-medium">
                                  Machine Check
                                </span>
                              ) : r.clockOutAt ? (
                                formatTime(r.clockOutAt)
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                                  Active
                                </span>
                              )}
                            </td>
                            {clockMode !== "machine_check" && (
                              <td className="py-2.5 px-5 text-right font-mono font-semibold text-[#9E0000] tabular-nums">
                                {formatDuration(r.durationMinutes ?? r.totalMinutes)}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </TagGatedSection>
    );
  };

  if (deviceMode === "unauthorized") {
    return <Navigate to="/login" replace state={{ from: "/clock-in" }} />;
  }

  const page = (
    <div className={`w-full ${isKioskDevice ? "min-h-screen bg-[#F8FAFC]" : ""}`}>
      {deviceMode === "normal" && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900">
          For a shop-floor tablet that should stay on Clock In, bookmark{" "}
          <a href="/app/kiosk/unlock" className="font-semibold underline">
            Kiosk unlock
          </a>{" "}
          and sign in there once. Logging in through the main app expires about every 24 hours and
          can lock on WiFi blips.
        </div>
      )}

      {renderContent()}

      <AttendanceRollupModal
        open={showRollupModal}
        onClose={() => setShowRollupModal(false)}
        userRole={kioskUser?.role}
        employees={employees}
        records={rollupRecords}
        loading={rollupLoading}
        fromDate={rollupFromDate}
        toDate={rollupToDate}
        employeeFilter={rollupEmployeeFilter}
        view={rollupView}
        onFromDateChange={setRollupFromDate}
        onToDateChange={setRollupToDate}
        onEmployeeFilterChange={setRollupEmployeeFilter}
        onViewChange={setRollupView}
        onQuery={(from, to, emp) => void loadRollupRecords(from, to, emp)}
        onDownloadCsv={handleDownloadCsv}
      />
    </div>
  );

  // Normal admin session: sidebar + single Time Clock header (avoid Header.tsx fallback). Kiosk tablet: fullscreen.
  if (deviceMode === "normal") {
    return <DashboardLayout hideHeader>{page}</DashboardLayout>;
  }

  return page;
};
