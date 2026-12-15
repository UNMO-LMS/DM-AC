import React, { useEffect, useState } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { useActivityHeartbeat } from "../../hooks/useActivityHeartbeat";
import { SupportCenterModal } from "../support/SupportCenterModal";
import {
  DASHBOARD_BG_URL,
  preloadDashboardBg,
} from "../../lib/dashboardBg";

interface DashboardLayoutProps {
  children: React.ReactNode;
  hideHeader?: boolean;
  disableScroll?: boolean;
  /** true: sidebar content ke upar overlay hota hai (content hover par move/resize nahi hota) */
  overlaySidebar?: boolean;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, hideHeader, disableScroll, overlaySidebar }) => {
  useActivityHeartbeat();
  const showBg = !hideHeader;
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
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
      <Sidebar onHoverStateChange={overlaySidebar ? undefined : setIsSidebarHovered} />
      <div
        className={`flex-1 flex flex-col min-w-0 w-full ${disableScroll ? "overflow-hidden" : "overflow-y-auto"} overflow-x-hidden h-screen relative z-0 ${overlaySidebar ? "" : "transition-[padding-left] duration-300"} ${
          showBg ? "bg-transparent" : ""
        } ${isFullScreen ? "lg:pl-0 p-0" : overlaySidebar ? "lg:pl-[80px]" : isSidebarHovered ? "lg:pl-[280px]" : "lg:pl-[80px]"}`}
      >
        {!hideHeader && <Header />}
        <main className={`flex-1 w-full relative ${showBg ? "bg-transparent" : "bg-[#F8FAFC]"}`}>
          {children}
        </main>
      </div>

      <SupportCenterModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />
    </div>
  );
};
