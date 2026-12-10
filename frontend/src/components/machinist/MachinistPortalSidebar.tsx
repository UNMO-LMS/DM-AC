import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, MessageSquare, Calendar, LogOut, User, UsersRound, ShieldCheck } from "lucide-react";
import type { MachinistStatusCounts } from "../../types/machinist.types";
import { useMyProfile } from "../../hooks/useMyProfile";
import { notifyAuthLogout } from "../../lib/profileSync";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { useChatOptional } from "../../contexts/ChatContext";
import siLogo from "../../assets/si-logo.png";
import siLogoCollapsed from "../../assets/si-logo-collapsed.png";
import ampracoreLogo from "../../assets/ampra-white.png";
import ampracoreIcon from "../../assets/ampracore-icon.png";

interface Props {
  counts: MachinistStatusCounts;
}

const STATUS_ITEMS: { key: keyof MachinistStatusCounts; label: string; color: string; to: string }[] = [
  { key: "ready", label: "Ready", color: "#2563EB", to: "/machinist-portal/dashboard?status=ready" },
  { key: "running", label: "Running", color: "#059669", to: "/machinist-portal/dashboard?status=running" },
  { key: "pending", label: "Pending", color: "#A00000", to: "/machinist-portal/dashboard?status=pending" },
  { key: "complete", label: "Complete", color: "#64748B", to: "/machinist-portal/dashboard?status=complete" },
];

export const MachinistPortalSidebar: React.FC<Props> = ({ counts }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useMyProfile();
  const chatCtx = useChatOptional();
  const totalUnreadCount = chatCtx?.totalUnreadCount || 0;
  const [hovered, setHovered] = useState(false);
  const open = hovered;

  const logout = async () => {
    try {
      const { clearTerminalSession } = await import("../../pages/machinistPortal/shopFloor/terminalSession");
      clearTerminalSession();
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      notifyAuthLogout();
      navigate("/machinist-portal", { replace: true });
    }
  };

  const searchParams = new URLSearchParams(location.search);
  const currentStatusParam = searchParams.get("status");

  const isDashboard = location.pathname.startsWith("/machinist-portal/dashboard") && !currentStatusParam;
  const isFirstOff = location.pathname.startsWith("/machinist-portal/first-off");
  const isProfile = location.pathname.startsWith("/machinist-portal/profile");
  const isCalendar = location.pathname.startsWith("/machinist-portal/calendar");
  const isTeam = location.pathname.startsWith("/machinist-portal/team");
  const isChat = location.pathname.startsWith("/chat") || location.pathname.startsWith("/machinist-portal/chat");

  return (
    <>
      {/* Mobile Drawer Trigger Event Listener Support */}
      {/* Spacer keeps content from shifting on desktop; hidden on mobile */}
      <div className={`hidden lg:block transition-all duration-300 ease-in-out flex-shrink-0 ${open ? "w-[280px]" : "w-[80px]"}`} />
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`hidden lg:flex fixed left-0 top-0 h-screen z-[60] bg-black text-white flex-col border-r border-[#ff2a2a]/20 shadow-[5px_0_30px_rgba(255,0,0,0.15)] transition-all duration-300 ease-in-out ${open ? "w-[280px]" : "w-[80px]"
          }`}
      >
        {/* Logo */}
        <div className="pt-4 pb-4 px-4 flex items-center justify-center">
          {open ? (
            <img src={siLogo} alt="Strategic Innovations" className="h-10 w-auto object-contain" />
          ) : (
            <img src={siLogoCollapsed} alt="SI" className="h-10 w-auto object-contain" />
          )}
        </div>
        <div className="w-full px-8 mb-2">
          <div className="h-px bg-white/10 w-full" />
        </div>

        {/* Role card */}
        <div className={`px-4 py-3 flex items-center gap-3 ${open ? "" : "justify-center"}`}>
          <EmployeeAvatar name={profile?.fullName || "M"} avatarUrl={profile?.avatarUrl} avatarPresetId={profile?.avatarPresetId} size="sm" />
          {open && (
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate capitalize">{profile?.role || "Machinist"}</p>
              <p className="text-[11px] text-gray-400 truncate">{profile?.fullName || "No Active Timer"}</p>
            </div>
          )}
        </div>

        <nav className="flex-1 pb-2 flex flex-col space-y-1.5 z-10 overflow-y-auto overflow-x-hidden relative custom-scrollbar">
          <div className="px-4">
            <Link to="/machinist-portal/dashboard" className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent ${isDashboard
                ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111] rounded-l-[7px] rounded-r-[32px]'
                : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'
              } ${open ? "" : "justify-center"}`} title="Dashboard">
              <LayoutDashboard className="w-5 h-5 shrink-0" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">Dashboard</span>}
            </Link>
          </div>

          {open && <p className="px-7 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Job Status</p>}
          {!open && <div className="pt-2" />}
          {STATUS_ITEMS.map((s) => {
            const active =
              location.pathname.startsWith("/machinist-portal/dashboard") && currentStatusParam === s.key;
            const isReadyGlow = s.key === "ready" && (counts.ready || 0) > 0;
            return (
              <div key={s.key} className="px-4">
                <Link to={s.to} className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent ${active
                    ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111] rounded-l-[7px] rounded-r-[32px]'
                    : isReadyGlow
                    ? 'bg-blue-950/40 rounded-l-[7px] rounded-r-[32px] border-blue-500/30 hover:bg-blue-900/40'
                    : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'
                  } ${open ? "" : "justify-center"}`} title={s.label}>
                  <span
                    className={`h-5 w-5 shrink-0 rounded-full flex items-center justify-center text-[11px] font-bold text-white transition-all ${
                      isReadyGlow ? "animate-pulse ring-2 ring-blue-400 shadow-[0_0_12px_#2563EB]" : ""
                    }`}
                    style={{ background: s.color }}
                  >
                    {counts[s.key] ?? 0}
                  </span>
                  {open && (
                    <span className={`ml-4 whitespace-nowrap flex-1 text-left tracking-wide ${isReadyGlow ? "font-bold text-blue-200 animate-pulse" : ""}`}>
                      {s.label}
                    </span>
                  )}
                </Link>
              </div>
            );
          })}

          {open && <p className="px-7 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Workspace</p>}
          {!open && <div className="pt-2" />}

          <div className="px-4">
            <Link
              to="/machinist-portal/first-off"
              className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent rounded-l-[7px] rounded-r-[32px] ${isFirstOff
                  ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111]'
                  : 'hover:bg-white/5'
                } ${open ? "" : "justify-center"}`}
              title="First-Off Inspections"
            >
              <ShieldCheck className="w-5 h-5 shrink-0 text-amber-400" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">First-Off</span>}
            </Link>
          </div>

          <div className="px-4">
            <Link
              to="/machinist-portal/chat"
              className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent rounded-l-[7px] rounded-r-[32px] ${isChat
                  ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111]'
                  : 'hover:bg-white/5'
                } ${open ? "" : "justify-center"}`}
              title="Chat"
            >
              <div className="relative shrink-0 flex items-center">
                <MessageSquare className="w-5 h-5 shrink-0" />
                {totalUnreadCount > 0 && !open && (
                  <span className="absolute -top-1 -right-1.5 h-3.5 min-w-[14px] px-1 rounded-full bg-[#10B981] text-white text-[9px] font-bold flex items-center justify-center border-2 border-black" />
                )}
              </div>
              {open && (
                <span className="ml-4 whitespace-nowrap flex-1 flex items-center justify-between">
                  <span className="tracking-wide">Chat</span>
                  {totalUnreadCount > 0 && (
                    <span className="ml-2 px-2 py-0.5 text-xs font-bold bg-[#10B981] text-white rounded-full">
                      {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
                    </span>
                  )}
                </span>
              )}
            </Link>
          </div>

          <div className="px-4">
            <Link to="/machinist-portal/calendar" className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent ${isCalendar
                ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111] rounded-l-[7px] rounded-r-[32px]'
                : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'
              } ${open ? "" : "justify-center"}`} title="Calendar">
              <Calendar className="w-5 h-5 shrink-0" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">Calendar</span>}
            </Link>
          </div>

          <div className="px-4">
            <Link to="/machinist-portal/team" className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent ${isTeam
                ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111] rounded-l-[7px] rounded-r-[32px]'
                : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'
              } ${open ? "" : "justify-center"}`} title="My Team">
              <UsersRound className="w-5 h-5 shrink-0" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">My Team</span>}
            </Link>
          </div>

          <div className="px-4">
            <Link to="/machinist-portal/profile" className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent ${isProfile
                ? 'bg-[#A0000080] shadow-[inset_2px_8px_18px_0px_#FF1111] rounded-l-[7px] rounded-r-[32px]'
                : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'
              } ${open ? "" : "justify-center"}`} title="My Profile">
              <User className="w-5 h-5 shrink-0" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">My Profile</span>}
            </Link>
          </div>

          <div className="px-4">
            <button onClick={logout} className={`flex items-center w-full px-4 py-2 text-[15px] font-medium text-white transition-all duration-200 border border-transparent rounded-l-[7px] rounded-r-[32px] hover:bg-white/5 ${open ? "" : "justify-center"}`} title="Logout">
              <LogOut className="w-5 h-5 shrink-0" />
              {open && <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">Logout</span>}
            </button>
          </div>
        </nav>

        {/* Powered by */}
        {open ? (
          <div className="mt-auto shrink-0 relative flex items-end justify-center pb-6 pt-12">
            <div className="absolute inset-0 bg-gradient-to-b from-black via-black/40 to-transparent pointer-events-none" />
            <div className="relative z-10 bg-white/5 backdrop-blur-md border border-white/20 rounded-full px-4 py-2.5 flex items-center shadow-lg w-[85%] max-w-[240px]">
              <div className="flex flex-col justify-center">
                <span className="text-[12px] text-gray-300 font-medium leading-none mb-1 tracking-wide">Powered by</span>
                <img src={ampracoreLogo} alt="Ampracore" className="h-[26px] w-auto object-contain object-left" />
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-auto pb-6 flex justify-center">
            <div className="bg-[#666]/60 rounded-full p-1.5 w-9 h-9 flex items-center justify-center">
              <img src={ampracoreIcon} alt="AmpraCore" className="w-full h-full object-contain opacity-90" />
            </div>
          </div>
        )}
      </aside>
    </>
  );
};

export const MobileMachinistSidebarDrawer: React.FC<{ counts: MachinistStatusCounts; isOpen: boolean; onClose: () => void }> = ({ counts, isOpen, onClose }) => {
  const location = useLocation();
  const { profile } = useMyProfile();
  const chatCtx = useChatOptional();
  const totalUnreadCount = chatCtx?.totalUnreadCount || 0;

  if (!isOpen) return null;

  return (
    <div className="lg:hidden fixed inset-0 z-[100] flex">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-md transition-opacity" onClick={onClose} />
      <aside className="relative w-[280px] max-w-[85vw] h-full bg-black text-white flex flex-col border-r border-[#ff2a2a]/20 shadow-2xl z-10 p-4">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <img src={siLogo} alt="SI" className="h-8 w-auto object-contain" />
          <button type="button" onClick={onClose} className="p-2 text-white/70 hover:text-white rounded-lg text-lg font-bold">
            ✕
          </button>
        </div>

        <div className="py-4 flex items-center gap-3 border-b border-white/10">
          <EmployeeAvatar name={profile?.fullName || "M"} avatarUrl={profile?.avatarUrl} avatarPresetId={profile?.avatarPresetId} size="md" />
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate capitalize">{profile?.role || "Machinist"}</p>
            <p className="text-xs text-gray-400 truncate">{profile?.fullName || "Machinist Portal"}</p>
          </div>
        </div>

        <nav className="flex-1 py-4 space-y-2 overflow-y-auto custom-scrollbar">
          <Link
            to="/machinist-portal/dashboard"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${location.pathname.startsWith("/machinist-portal/dashboard")
                ? "bg-[#A00000]"
                : "text-gray-300 hover:bg-white/10"
              }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Dashboard</span>
          </Link>

          <p className="px-4 pt-4 pb-1 text-xs font-bold uppercase tracking-wider text-gray-500">Job Status</p>
          {STATUS_ITEMS.map((s) => {
            const active = location.search.includes(`status=${s.key}`);
            return (
              <Link
                key={s.key}
                to={s.to}
                onClick={onClose}
                className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${active ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
                  }`}
              >
                <span>{s.label}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/10 text-white">
                  {counts[s.key] ?? 0}
                </span>
              </Link>
            );
          })}

          <p className="px-4 pt-4 pb-1 text-xs font-bold uppercase tracking-wider text-gray-500">Workspace</p>
          <Link
            to="/machinist-portal/first-off"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              location.pathname.startsWith("/machinist-portal/first-off") ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
            }`}
          >
            <ShieldCheck className="w-5 h-5 shrink-0 text-amber-400" />
            <span>First-Off</span>
          </Link>
          <Link
            to="/machinist-portal/chat"
            onClick={onClose}
            className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${(location.pathname.startsWith("/chat") || location.pathname.startsWith("/machinist-portal/chat")) ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
              }`}
          >
            <div className="flex items-center gap-3">
              <MessageSquare className="w-5 h-5 shrink-0" />
              <span>Chat</span>
            </div>
            {totalUnreadCount > 0 && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#10B981] text-white">
                {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
              </span>
            )}
          </Link>
          <Link
            to="/machinist-portal/calendar"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${location.pathname.startsWith("/machinist-portal/calendar") ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
              }`}
          >
            <Calendar className="w-5 h-5 shrink-0" />
            <span>Calendar</span>
          </Link>
          <Link
            to="/machinist-portal/team"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${location.pathname.startsWith("/machinist-portal/team") ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
              }`}
          >
            <UsersRound className="w-5 h-5 shrink-0" />
            <span>My Team</span>
          </Link>
          <Link
            to="/machinist-portal/profile"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${location.pathname.startsWith("/machinist-portal/profile") ? "bg-[#A00000]/60 text-white font-bold" : "text-gray-300 hover:bg-white/10"
              }`}
          >
            <User className="w-5 h-5 shrink-0" />
            <span>My Profile</span>
          </Link>
        </nav>
      </aside>
    </div>
  );
};
