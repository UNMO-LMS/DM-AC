import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, User as UserIcon, Repeat, Menu, LogOut, ClipboardCheck } from "lucide-react";
import toast from "react-hot-toast";
import { clockService } from "../../api/clockService";
import { MachinistPortalSidebar, MobileMachinistSidebarDrawer } from "./MachinistPortalSidebar";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { useMyProfile } from "../../hooks/useMyProfile";
import { api } from "../../lib/api";
import { machinistPortalService } from "../../api/machinistPortalService";
import { notifyAuthLogout } from "../../lib/profileSync";
import { NotificationDropdownPanel } from "../notifications/NotificationDropdownPanel";
import { openNotificationFromBell, viewAllNotificationsHref } from "../../lib/openNotificationFromBell";
import type { NotificationItemLike } from "../../lib/notificationPresentation";
import type { MachinistStatusCounts } from "../../types/machinist.types";
import { useMachinistTerminalSession } from "../../hooks/useMachinistTerminalSession";
import { clearTerminalSession, readTerminalSession } from "../../pages/machinistPortal/shopFloor/terminalSession";

interface Props {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  counts?: MachinistStatusCounts;
  /** Page is already loading the same job list, so sidebar badges wait for those counts. */
  countsPending?: boolean;
  search?: string;
  onSearchChange?: (value: string) => void;
  actions?: React.ReactNode;
  /** Shown beside the notification bell on operation pages (machine name). */
  machineLabel?: string | null;
  hideTopBar?: boolean;
}

const ZERO: MachinistStatusCounts = { ready: 0, running: 0, pending: 0, complete: 0 };

const todayLabel = () =>
  new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", weekday: "long" });

export const MachinistLayout: React.FC<Props> = ({
  children,
  title,
  subtitle,
  counts = ZERO,
  countsPending = false,
  search,
  onSearchChange,
  actions,
  machineLabel,
  hideTopBar,
}) => {
  const navigate = useNavigate();
  const { profile } = useMyProfile();
  useMachinistTerminalSession();
  const [liveCounts, setLiveCounts] = useState<MachinistStatusCounts>(counts);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [machineCheckBusy, setMachineCheckBusy] = useState(false);

  useEffect(() => {
    if (countsPending || hideTopBar) return;
    const hasCounts = counts && (counts.ready > 0 || counts.running > 0 || counts.pending > 0 || counts.complete > 0);
    if (hasCounts) {
      setLiveCounts(counts);
    } else {
      machinistPortalService
        .getJobs({})
        .then((data) => {
          if (data.statusCounts) {
            setLiveCounts(data.statusCounts);
          }
        })
        .catch(() => {});
    }
  }, [counts?.ready, counts?.running, counts?.pending, counts?.complete, countsPending, hideTopBar]);

  const role = (profile?.role || "").toLowerCase();
  const canSwitchToAdmin = role === "admin" || role === "director";

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const loadAllNotifications = () => {
    api
      .get("/api/notifications?jobOnly=true")
      .then((res) => {
        const list = res.data?.notifications || [];
        setNotifications(list);
        setUnreadCount(res.data?.unreadCount ?? list.filter((n: any) => !n.isRead).length);
      })
      .catch(() => { });
  };

  useEffect(() => {
    loadAllNotifications();
    const interval = window.setInterval(() => {
      api
        .get("/api/notifications/unread?jobOnly=true")
        .then((res) => {
          if (Array.isArray(res.data?.notifications)) {
            setUnreadCount(res.data?.unreadCount ?? res.data.notifications.length);
          }
        })
        .catch(() => { });
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isNotifOpen) return;
    loadAllNotifications();
  }, [isNotifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    const wasTerminal = !!readTerminalSession();
    clearTerminalSession();
    try {
      await api.post("/api/auth/logout", {});
    } catch (err) {
      console.error(err);
    } finally {
      notifyAuthLogout();
      navigate(wasTerminal ? "/machinist-portal" : "/login", { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] font-sans">
      <MachinistPortalSidebar counts={liveCounts} />
      <MobileMachinistSidebarDrawer counts={liveCounts} isOpen={mobileSidebarOpen} onClose={() => setMobileSidebarOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-y-auto">
        {!hideTopBar && (
          <header className="flex flex-row flex-wrap lg:flex-nowrap items-center justify-between gap-4 px-5 py-4 shrink-0 bg-white shadow-[0px_2px_10px_rgba(0,0,0,0.04)] relative z-30">
            {/* Left Title Area */}
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl text-gray-700 hover:bg-gray-100 hover:text-[#A00000] transition-colors shrink-0 border border-gray-200 shadow-sm bg-white"
                aria-label="Open mobile menu"
              >
                <Menu className="w-5 h-5 stroke-[2.5]" />
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  <span>Machinist Portal</span>
                  <span>/</span>
                  <span className="text-[#A00000]">Dashboard</span>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <h1 className="text-[22px] font-semibold text-[#0F172A] leading-tight truncate">
                    {title || "Executive Dashboard"}
                  </h1>
                  <span className="hidden md:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-50 border border-gray-150 text-[11px] font-medium text-gray-500">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    {todayLabel()}
                  </span>
                </div>
                {subtitle && (
                  <p className="text-[13px] text-[#94A3B8] font-normal mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls Area */}
            <div className="flex flex-nowrap items-center gap-3 sm:gap-5 flex-1 justify-end">
              {onSearchChange && (
                <div className="relative flex-1 max-w-[260px] sm:max-w-[300px]">
                  <input
                    value={search || ""}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search jobs, parts, machines..."
                    className="block w-full pl-5 pr-10 py-2 bg-white border border-gray-200 shadow-sm rounded-full text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000] focus:border-transparent transition-all"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
                    <Search className="h-4 w-4 text-gray-400" strokeWidth={2.5} />
                  </div>
                </div>
              )}

              {/* Machine Check is for dashboard/list views only — hide on open operations. */}
              {!machineLabel && (
              <button
                type="button"
                disabled={!profile?.id || machineCheckBusy}
                onClick={() => {
                  if (!profile?.id) return;
                  setMachineCheckBusy(true);
                  void clockService
                    .machineCheck(profile.id, null, null)
                    .then((result) => {
                      const when = result.clockInAt
                        ? new Date(result.clockInAt).toLocaleTimeString("en-GB", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "";
                      toast.success(when ? `Machine check recorded at ${when}` : "Machine check recorded");
                    })
                    .catch((err: any) => {
                      toast.error(err?.response?.data?.message || "Machine check failed");
                    })
                    .finally(() => setMachineCheckBusy(false));
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-800 hover:text-slate-900 disabled:opacity-50"
                title="Record a machine check timestamp. This does not clock you in or out."
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                {machineCheckBusy ? "Saving…" : "Machine Check"}
              </button>
              )}

              {machineLabel ? (
                <span
                  className="hidden sm:inline max-w-[220px] truncate text-sm font-bold text-[#A00000] px-3 py-1.5 rounded-xl bg-red-50/80 border border-red-100"
                  title={machineLabel}
                >
                  {machineLabel}
                </span>
              ) : null}

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setIsNotifOpen((o) => !o)}
                  className="relative h-9 w-9 rounded-full bg-white border border-none shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-all"
                  aria-label="Open notifications"
                >
                  <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-[#A00000] text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>

                {isNotifOpen && (
                  <NotificationDropdownPanel
                    notifications={notifications as NotificationItemLike[]}
                    unreadCount={unreadCount}
                    onMarkAllRead={() => void handleMarkAllRead()}
                    onSelect={(notif) =>
                      openNotificationFromBell({
                        notif,
                        userRole: "machinist",
                        onClose: () => setIsNotifOpen(false),
                        setNotifications: setNotifications as React.Dispatch<
                          React.SetStateAction<NotificationItemLike[]>
                        >,
                        setUnreadCount,
                      })
                    }
                    onViewAll={() => {
                      setIsNotifOpen(false);
                      window.location.href = viewAllNotificationsHref("machinist");
                    }}
                  />
                )}
              </div>

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  title="Account"
                  className="rounded-full ring-2 ring-transparent hover:ring-[#A00000]/30 transition"
                >
                  <EmployeeAvatar
                    name={profile?.fullName || "Me"}
                    avatarUrl={profile?.avatarUrl}
                    avatarPresetId={profile?.avatarPresetId}
                    size="sm"
                    pending={!profile}
                  />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-[12px] border border-gray-100 shadow-lg py-1 z-50">
                    <button
                      type="button"
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate("/machinist-portal/profile");
                      }}
                    >
                      <UserIcon className="w-4 h-4 text-gray-400" />
                      Profile
                    </button>
                    {canSwitchToAdmin && (
                      <button
                        type="button"
                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate("/dashboard");
                        }}
                      >
                        <Repeat className="w-4 h-4 text-gray-400" />
                        Switch to Admin
                      </button>
                    )}
                    <div className="border-t border-gray-100 my-1" />
                    <button
                      type="button"
                      className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 font-medium"
                      onClick={() => void handleLogout()}
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      Logout
                    </button>
                  </div>
                )}
              </div>

              {actions}
            </div>
          </header>
        )}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
};
