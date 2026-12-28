// dash-motion (change4): sidebar hover yahan koi state nahi chalata.
// Width/padding animation pure CSS hai (<html data-sidebar>), isliye Header/children re-render nahi hote.
import React, { useEffect, useState } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { useActivityHeartbeat } from "../../hooks/useActivityHeartbeat";
import { prefetchCalendar } from "../../lib/calendarCache";
import { SupportCenterModal } from "../support/SupportCenterModal";
import { ScrollTopButton } from "./ScrollTopButton";
import {
  DASHBOARD_BG_URL,
  preloadDashboardBg,
} from "../../lib/dashboardBg";
import { isEmbedMode } from "../../lib/embedMode";

const MemoHeader = React.memo(Header);

interface DashboardLayoutProps {
  children: React.ReactNode;
  showHeader?: boolean;
  hideHeader?: boolean;
  hideHeaderDesktop?: boolean;
  disableScroll?: boolean;
  /** @deprecated ignored: sidebar ab hamesha content ko push/resize karta hai */
  overlaySidebar?: boolean;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, showHeader = false, hideHeader, hideHeaderDesktop, disableScroll }) => {
  const embed = isEmbedMode();
  useActivityHeartbeat();
  const showBg = Boolean(showHeader && !hideHeader) && !embed;
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const [isFullScreen, setIsFullScreen] = useState(() => typeof document !== "undefined" && !!document.fullscreenElement);

  useEffect(() => {
    const handleFS = () => setIsFullScreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handleFS);
    return () => document.removeEventListener("fullscreenchange", handleFS);
  }, []);

  useEffect(() => {
    if (showBg) preloadDashboardBg();
  }, [showBg]);

  // App khulne ke thori der baad calendar data background mein le aao (session mein 1 dafa).
  useEffect(() => {
    const timer = window.setTimeout(prefetchCalendar, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleOpenSupport = () => setIsSupportOpen(true);
    window.addEventListener("mrp:open-support", handleOpenSupport);
    return () => window.removeEventListener("mrp:open-support", handleOpenSupport);
  }, []);

  return (
    <div
      className={`min-h-screen flex w-full overflow-hidden relative ${showBg ? "bg-cover bg-center bg-no-repeat" : "bg-[#F8FAFC]"}`}
      style={
        showBg
          ? {
              backgroundColor: "#E8EEF4",
              backgroundImage: `url(${DASHBOARD_BG_URL})`,
            }
          : undefined
      }
    >
      {!isFullScreen && !embed && <Sidebar />}
      <div
        className={`dash-content flex-1 flex flex-col min-w-0 w-full ${disableScroll ? "overflow-hidden" : "overflow-y-auto"} overflow-x-hidden h-screen relative z-0 ${
          showBg ? "bg-transparent" : ""
        } ${isFullScreen ? "dash-content--fs" : ""}`}
      >
        {showBg && (hideHeaderDesktop ? <div className="contents lg:hidden"><MemoHeader /></div> : <MemoHeader />)}
        <main className={`flex-1 w-full relative ${showBg ? "bg-transparent" : "bg-[#F8FAFC]"}`}>
          {children}
        </main>
        {!embed && <ScrollTopButton />}
      </div>

      {!embed && <SupportCenterModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />}
    </div>
  );
};
