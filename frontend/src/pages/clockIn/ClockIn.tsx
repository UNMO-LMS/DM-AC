import React, { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronDown, ChevronRight } from "lucide-react";
import { PinPad } from "../../components/clock/PinPad";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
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

function isAdminOrDirector(role?: string) {
  const r = (role || "").toLowerCase();
  return r === "admin" || r === "director";
}

export const ClockIn: React.FC = () => {
  const [deviceMode, setDeviceMode] = useState<DeviceMode>("loading");
  const [kioskUser, setKioskUser] = useState<KioskAuthUser | null>(null);

  const [clockMode, setClockMode] = useState<ClockMode>("in");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [greeting, setGreeting] = useState<string | null>(null);
  const [todaySessions, setTodaySessions] = useState<ClockSessionRow[]>([]);
  const [lastEmployeeId, setLastEmployeeId] = useState<number | null>(null);
  const [liveTime, setLiveTime] = useState("--:--");
  const [liveDate, setLiveDate] = useState("--");

  // Rollup Modal States
  const [showRollupModal, setShowRollupModal] = useState(false);
  const [rollupFromDate, setRollupFromDate] = useState("");
  const [rollupToDate, setRollupToDate] = useState("");
  const [rollupEmployeeFilter, setRollupEmployeeFilter] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rollupRecords, setRollupRecords] = useState<ClockSessionRecord[]>([]);
  const [rollupLoading, setRollupLoading] = useState(false);
  const [rollupExpanded, setRollupExpanded] = useState<Set<string>>(() => new Set());
  const [rollupView, setRollupView] = useState<"attendance" | "machine_checks">("attendance");
  const [liveBoard, setLiveBoard] = useState<ClockSessionRecord[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(() => {
    try {
      return localStorage.getItem(CLOCK_AUTO_REFRESH_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [lastBoardRefresh, setLastBoardRefresh] = useState<Date | null>(null);

  const isKioskDevice = deviceMode === "kiosk";
  const pinReady = deviceMode === "kiosk" || deviceMode === "normal";
  useWakeLock(isKioskDevice);
  useKioskTokenRefresh(isKioskDevice);
  // No nightly full reload on clock-in — it can interrupt a long-lived kiosk session after sleep.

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
      setLiveTime(
        now.toLocaleTimeString("en-GB", {
          timeZone: UK_TZ,
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
        })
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
    const id = window.setInterval(tick, 15_000);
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
    try {
      const records = await clockService.getRecords({ from: today, to: today });
      setLiveBoard(records.filter((r) => r.date === today));
      setLastBoardRefresh(new Date());
    } catch {
      setLiveBoard([]);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CLOCK_AUTO_REFRESH_KEY, autoRefresh ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [autoRefresh]);

  const currentlyIn = React.useMemo(
    () => liveBoard.filter((r) => r.clockInAt && !r.clockOutAt),
    [liveBoard]
  );

  const handleLock = async () => {
    try {
      await clockService.lockKioskDevice();
    } catch {
      /* ignore */
    }
    // Clear kiosk_token only — then go to the deliberate unlock screen for this tablet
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

      if (clockMode === "in") {
        const result = await clockService.clockIn(userId, null, null);
        if (result.alreadyClockedIn) {
          setGreeting(`Hi ${fullName}, you are already clocked in. Please clock out first.`);
          toast.error(result.message || "Already clocked in, clock out first");
          return;
        }
        if (!result.ok) throw new Error(result.message || "Clock-in failed");
        const h = new Date().getHours();
        const timeOfDay = h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
        setGreeting(`Hi ${fullName}, ${timeOfDay}! You have successfully clocked in.`);
        toast.success("Clocked in");
      } else if (clockMode === "machine_check") {
        const result = await clockService.machineCheck(userId, null, null);
        if (!result.ok) throw new Error(result.message || "Machine check failed");
        setGreeting(`Hi ${fullName}, machine check recorded at ${formatTime(result.clockInAt)}.`);
        toast.success("Machine check recorded");
      } else {
        const result = await clockService.clockOut(userId, null, null);
        if (result.alreadyClockedOut) {
          setGreeting(`Hi ${fullName}, you are already clocked out. Please clock in first.`);
          toast.error(result.message || "Already clocked out, clock in first");
          return;
        }
        if (!result.ok) throw new Error(result.message || "Clock-out failed");
        const dayMins = result.totalMinutesToday ?? result.totalMinutes ?? 0;
        const hrs = Math.floor(dayMins / 60);
        const m = dayMins % 60;
        setGreeting(`Good Night, ${fullName}! Total working time today: ${hrs} h ${m} m.`);
        toast.success(`Clocked out, ${hrs}h ${m}m today`);
      }

      await loadTodaySessions(userId);
      await loadLiveBoard();
      window.setTimeout(() => setGreeting(null), 4000);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : "PIN verification failed");
      setPinError(msg);
    } finally {
      setPinLoading(false);
    }
  };

  // Rollup Modal Handlers
  const handleOpenRollup = async () => {
    const today = new Date();
    const to = today.toISOString().slice(0, 10);
    const from = new Date(today.setDate(today.getDate() - 7)).toISOString().slice(0, 10);
    setRollupToDate(to);
    setRollupFromDate(from);
    setRollupEmployeeFilter("");
    setShowRollupModal(true);

    if (kioskUser?.role === "director") {
      try {
        const list = await employeeService.getAll();
        setEmployees(list.filter((u) => u.role === "machinist" || u.role === "admin" || u.role === "director"));
      } catch {
        setEmployees([]);
      }
    }
    loadRollupRecords(from, to, "");
  };

  const loadRollupRecords = useCallback(async (from: string, to: string, empFilter: string) => {
    setRollupLoading(true);
    try {
      const filterUserId = kioskUser?.role === "admin" ? undefined : empFilter ? Number(empFilter) : undefined;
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
  }, [kioskUser?.role]);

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

  const handleDownloadCsv = () => {
    if (rollupRecords.length === 0) {
      toast.error("No records to download");
      return;
    }
    const headers = ["Employee", "Role", "Date", "Clocked In", "Clocked Out", "Entry Type", "Duration"];
    const rows = rollupRecords.map((r) => {
      const durationStr =
        r.entryType === "machine_check" ? "—" : formatDuration(r.durationMinutes ?? r.totalMinutes);
      const inTime = r.clockInAt
        ? new Date(r.clockInAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: UK_TZ })
        : "—";
      const outTime =
        r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check"
          ? "Machine Check"
          : r.clockOutAt
            ? new Date(r.clockOutAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: UK_TZ })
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

  // One row per employee/day — expand only when that day has multiple clock-ins
  const groupedRollup = React.useMemo(() => {
    const byKey: Record<
      string,
      {
        key: string;
        fullName: string;
        date: string;
        sessions: ClockSessionRecord[];
        firstIn: string;
        lastOut: string | null;
        stillOpen: boolean;
        totalMinutes: number;
      }
    > = {};

    const filteredRecords = rollupRecords.filter(r => 
      rollupView === "machine_checks" 
        ? (r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check")
        : (r.entryType !== "machine_check" && r.clockOutDisplay !== "Machine Check")
    );

    filteredRecords.forEach((r) => {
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
        };
      }
      byKey[key].sessions.push(r);
    });

    return Object.keys(byKey)
      .map((key) => {
        const group = byKey[key];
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
        return group;
      })
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [rollupRecords, rollupView]);

  const toggleRollupExpand = (key: string) => {
    setRollupExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const displaySessions = todaySessions.filter(s =>
    clockMode === "machine_check"
      ? (s.entryType === "machine_check" || s.clockOutDisplay === "Machine Check")
      : (s.entryType !== "machine_check" && s.clockOutDisplay !== "Machine Check")
  );

  const totalTodayMins = todaySessions
    .filter(s => s.entryType !== "machine_check" && s.clockOutDisplay !== "Machine Check")
    .reduce((sum, r) => sum + (r.durationMinutes ?? r.totalMinutes ?? 0), 0);

  const renderContent = () => {
    if (deviceMode === "loading") {
      return (
        <div className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4">
          <p className="text-sm text-slate-500 font-medium">Loading Time Clock…</p>
        </div>
      );
    }

    return (
      <TagGatedSection entityType="clock_in" sectionKey="clock_records">
      <div className="max-w-4xl mx-auto py-8 px-4 flex flex-col items-center">
        {/* Time Clock custom header inside content */}
        <header className="w-full flex items-center justify-between border-b border-gray-200 pb-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#9F111E] flex items-center justify-center shadow-inner">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-lg font-bold tracking-wider text-slate-800 uppercase">Time Clock</h1>
          </div>
          <div className="flex items-center gap-2">
            <DashboardReportDownloadButton />
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-300 text-[#9F111E] focus:ring-[#9F111E]"
              />
              Auto-refresh
            </label>
            {isKioskDevice && (
              <button
                type="button"
                onClick={handleLock}
                className="px-4 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Lock Access
              </button>
            )}
          </div>
        </header>

        <div className="w-full max-w-lg flex flex-col gap-6">
          <div className="mb-2 text-center">
            <div className="text-5xl font-extrabold text-slate-800 tracking-tight tabular-nums">{liveTime}</div>
            <div className="text-slate-500 text-xs uppercase tracking-wider font-semibold mt-2">{liveDate}</div>
            {autoRefresh && lastBoardRefresh && (
              <p className="text-[11px] text-emerald-700 font-semibold mt-2">
                Live board · updated{" "}
                {lastBoardRefresh.toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: UK_TZ,
                })}
              </p>
            )}
          </div>

          <div className="bg-white w-full rounded-[24px] p-5 border border-gray-200 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                Currently clocked in
              </h3>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                {currentlyIn.length} active
              </span>
            </div>
            {currentlyIn.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-3">No one is clocked in right now.</p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {currentlyIn.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2.5 gap-3">
                    <span className="text-sm font-semibold text-slate-800 truncate">{r.fullName || "Employee"}</span>
                    <span className="text-xs font-mono text-slate-500 shrink-0">since {formatTime(r.clockInAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white w-full rounded-[32px] p-8 border border-gray-200 shadow-xl">
            <div className="flex gap-2 mb-8 bg-slate-100 p-1.5 rounded-[16px]">
              <button
                type="button"
                onClick={() => setClockMode("in")}
                className={`flex-1 py-3.5 rounded-[12px] font-bold text-sm uppercase transition-all ${
                  clockMode === "in" ? "bg-[#9F111E] text-white shadow-md" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Clock-In
              </button>
              <button
                type="button"
                onClick={() => setClockMode("out")}
                className={`flex-1 py-3.5 rounded-[12px] font-bold text-sm uppercase transition-all ${
                  clockMode === "out" ? "bg-[#9F111E] text-white shadow-md" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Clock-Out
              </button>
              <button
                type="button"
                onClick={() => setClockMode("machine_check")}
                className={`flex-1 py-3.5 rounded-[12px] font-bold text-xs uppercase transition-all ${
                  clockMode === "machine_check" ? "bg-slate-800 text-white shadow-md" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Machine Check
              </button>
            </div>

            {clockMode === "machine_check" && (
              <p className="text-xs text-slate-600 text-center -mt-4 mb-6 font-medium">
                Logs a machine check timestamp only — no clock-out required. You can record multiple checks per day.
              </p>
            )}

            <PinPad onSubmit={handlePinSubmit} error={pinError || undefined} disabled={pinLoading} />

            {greeting && (
              <div className="mt-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm font-semibold text-center shadow-sm">
                {greeting}
              </div>
            )}

            <p className="mt-6 text-xs text-slate-500 text-center font-medium">
              To take a break: clock out, then clock in again when you return.
            </p>

            {(displaySessions.length > 0 || lastEmployeeId) && (
              <div className="mt-8 pt-6 border-t border-slate-200">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-3">
                  Today&apos;s sessions
                </h3>
                {displaySessions.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-4">No {clockMode === "machine_check" ? "machine checks" : "sessions"} yet today.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs uppercase text-slate-500 border-b border-slate-100">
                          <th className="py-2 text-left font-semibold">{clockMode === "machine_check" ? "Time" : "In"}</th>
                          <th className="py-2 text-left font-semibold">{clockMode === "machine_check" ? "Type" : "Out"}</th>
                          <th className="py-2 text-right font-semibold">{clockMode === "machine_check" ? "" : "Duration"}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displaySessions.map((r) => (
                          <tr key={r.id} className="align-middle hover:bg-slate-50/50">
                            <td className="py-3 font-mono">{formatTime(r.clockInAt)}</td>
                            <td className="py-3 font-mono">
                              {r.entryType === "machine_check" || r.clockOutDisplay === "Machine Check"
                                ? "Machine Check"
                                : formatTime(r.clockOutAt)}
                            </td>
                            <td className="py-3 text-right font-mono font-semibold text-[#9F111E]">
                              {r.entryType === "machine_check" ? "—" : formatDuration(r.durationMinutes ?? r.totalMinutes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {clockMode !== "machine_check" && displaySessions.length > 0 && (
                  <p className="text-right text-sm font-bold text-[#9F111E] mt-4">
                    Total today: {formatDuration(totalTodayMins)}
                  </p>
                )}
              </div>
            )}

            <div className="mt-8 pt-6 border-t border-slate-200 text-center">
              <button
                type="button"
                onClick={handleOpenRollup}
                className="text-sm text-slate-500 font-semibold hover:text-[#9F111E] transition-colors flex items-center justify-center gap-2 mx-auto"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                View Daily Record Rollup
              </button>
            </div>

            {kioskUser && (
              <p className="mt-6 text-xs text-slate-400 text-center border-t border-slate-100 pt-4 font-medium">
                {isKioskDevice
                  ? `Kiosk unlocked by ${kioskUser.fullName}`
                  : `Signed in as ${kioskUser.fullName}`}
              </p>
            )}
          </div>
        </div>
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
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-sm text-amber-900">
          For a shop-floor tablet that should stay on Clock In, bookmark{" "}
          <a href="/app/kiosk/unlock" className="font-semibold underline">
            Kiosk unlock
          </a>{" "}
          and sign in there once. Logging in through the main app expires about every 24 hours and can lock on WiFi
          blips.
        </div>
      )}
      {renderContent()}

        {/* Attendance Rollup Modal */}
        {showRollupModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl p-8 w-full max-w-5xl max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl">
              <div className="flex items-center justify-between mb-6 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">Attendance Rollup</h2>
                  <p className="text-slate-500 text-sm mt-1">
                    {kioskUser?.role === "admin" ? "Review your shift history" : "Review all employee shift history"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRollupModal(false)}
                  className="p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Filters */}
              <div className="flex flex-col gap-4 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="flex gap-2 p-1.5 bg-slate-200/50 rounded-xl w-fit">
                  <button
                    onClick={() => setRollupView("attendance")}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rollupView === "attendance" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    Attendance
                  </button>
                  <button
                    onClick={() => setRollupView("machine_checks")}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rollupView === "machine_checks" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    Machine Checks
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 items-end">
                  <div className="flex-1 min-w-[140px]">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">From Date</label>
                  <input
                    type="date"
                    value={rollupFromDate}
                    onChange={(e) => {
                      setRollupFromDate(e.target.value);
                      loadRollupRecords(e.target.value, rollupToDate, rollupEmployeeFilter);
                    }}
                    className="w-full h-11 rounded-xl bg-white border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#9F111E]/20 focus:border-[#9F111E] transition-all"
                  />
                </div>
                <div className="flex-1 min-w-[140px]">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">To Date</label>
                  <input
                    type="date"
                    value={rollupToDate}
                    onChange={(e) => {
                      setRollupToDate(e.target.value);
                      loadRollupRecords(rollupFromDate, e.target.value, rollupEmployeeFilter);
                    }}
                    className="w-full h-11 rounded-xl bg-white border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#9F111E]/20 focus:border-[#9F111E] transition-all"
                  />
                </div>

                {kioskUser?.role === "director" && (
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Employee Filter</label>
                    <select
                      value={rollupEmployeeFilter}
                      onChange={(e) => {
                        setRollupEmployeeFilter(e.target.value);
                        loadRollupRecords(rollupFromDate, rollupToDate, e.target.value);
                      }}
                      className="w-full h-11 rounded-xl bg-white border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#9F111E]/20 focus:border-[#9F111E] transition-all"
                    >
                      <option value="">All employees</option>
                      {employees.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} {u.role === "admin" ? "(Admin)" : u.role === "director" ? "(Director)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => loadRollupRecords(rollupFromDate, rollupToDate, rollupEmployeeFilter)}
                    className="h-11 px-6 rounded-xl bg-[#9F111E] text-white text-sm font-bold hover:bg-[#800d17] transition-all"
                  >
                    Query
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="h-11 px-5 rounded-xl bg-slate-800 text-white text-sm font-bold hover:bg-slate-900 transition-all flex items-center gap-1.5"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    CSV
                  </button>
                </div>
                </div>
              </div>

              {/* Records Rollup Table */}
              <div className="overflow-auto flex-1 min-h-[300px] min-w-0 border border-slate-200 rounded-2xl bg-white">
                {rollupLoading ? (
                  <div className="flex items-center justify-center h-full py-16 text-slate-400">
                    Loading rollup records…
                  </div>
                ) : groupedRollup.length === 0 ? (
                  <div className="flex items-center justify-center h-full py-16 text-slate-400">
                    No attendance records found.
                  </div>
                ) : (
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="text-slate-500 font-semibold text-xs tracking-wider uppercase border-b border-slate-200 bg-slate-50">
                        <th className="py-4 px-3 w-10" />
                        <th className="py-4 px-4">Employee</th>
                        <th className="py-4 px-4">Date</th>
                        {rollupView === "machine_checks" ? (
                          <>
                            <th className="py-4 px-4">First Check</th>
                            <th className="py-4 px-4">Last Check</th>
                            <th className="py-4 px-4 text-right"></th>
                            <th className="py-4 px-4">Total Checks</th>
                          </>
                        ) : (
                          <>
                            <th className="py-4 px-4">First Clock In</th>
                            <th className="py-4 px-4">Last Clock Out</th>
                            <th className="py-4 px-4 text-right">Total</th>
                            <th className="py-4 px-4">Sessions</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {groupedRollup.map((group) => {
                        const hasMultiple = group.sessions.length > 1;
                        const isOpen = hasMultiple && rollupExpanded.has(group.key);
                        const outLabel = group.stillOpen
                          ? "Still in"
                          : group.lastOut
                            ? formatTime(group.lastOut)
                            : "—";

                        return (
                          <React.Fragment key={group.key}>
                            <tr className="hover:bg-slate-50 transition-colors align-middle">
                              <td className="py-3 px-3">
                                {hasMultiple ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleRollupExpand(group.key)}
                                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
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
                              <td className="py-3 px-4 font-semibold text-slate-800">{group.fullName}</td>
                              <td className="py-3 px-4 text-slate-600 font-medium">{group.date}</td>
                              {rollupView === "machine_checks" ? (
                                <>
                                  <td className="py-3 px-4 font-mono text-slate-600">
                                    {formatTime(group.firstIn)}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-slate-600">
                                    {group.lastOut ? formatTime(group.lastOut) : formatTime(group.firstIn)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-[#9F111E]">
                                    
                                  </td>
                                  <td className="py-3 px-4">
                                    {hasMultiple ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleRollupExpand(group.key)}
                                        className="text-xs font-semibold text-[#9F111E] hover:underline"
                                      >
                                        {group.sessions.length} checks
                                      </button>
                                    ) : (
                                      <span className="text-xs text-slate-500">1 check</span>
                                    )}
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td className="py-3 px-4 font-mono text-slate-600">
                                    {formatTime(group.firstIn)}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-slate-600">{outLabel}</td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-[#9F111E]">
                                    {formatDuration(group.totalMinutes)}
                                  </td>
                                  <td className="py-3 px-4">
                                    {hasMultiple ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleRollupExpand(group.key)}
                                        className="text-xs font-semibold text-[#9F111E] hover:underline"
                                      >
                                        {group.sessions.length} sessions
                                      </button>
                                    ) : (
                                      <span className="text-xs text-slate-500">1 session</span>
                                    )}
                                  </td>
                                </>
                              )}
                            </tr>
                            {isOpen &&
                              group.sessions.map((s, sIdx) => (
                                <tr key={s.id} className="bg-slate-50/80">
                                  <td className="py-2.5 px-3" />
                                  <td className="py-2.5 px-4 text-xs text-slate-500" colSpan={2}>
                                    {rollupView === "machine_checks" ? `Check ${sIdx + 1}` : `Session ${sIdx + 1}`}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-slate-600">
                                    {formatTime(s.clockInAt)}
                                  </td>
                                  {rollupView === "machine_checks" ? (
                                    <>
                                      <td className="py-2.5 px-4" colSpan={3}></td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-2.5 px-4 font-mono text-slate-600">
                                        {s.clockOutAt ? formatTime(s.clockOutAt) : "Open"}
                                      </td>
                                      <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                                        {formatDuration(s.durationMinutes ?? s.totalMinutes)}
                                      </td>
                                      <td className="py-2.5 px-4" />
                                    </>
                                  )}
                                </tr>
                              ))}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
  );

  // Normal admin session: full app chrome. Kiosk tablet: fullscreen, no sidebar.
  if (deviceMode === "normal") {
    return <DashboardLayout hideHeader>{page}</DashboardLayout>;
  }

  return page;
};
