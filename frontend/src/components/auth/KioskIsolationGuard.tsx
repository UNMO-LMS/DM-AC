import React, { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "../../lib/api";

/**
 * Only when this browser has a real `kiosk_token` cookie do we restrict navigation.
 * Browser Back exits kiosk mode (clears kiosk_token) and sends the user to login
 * so an accidental unlock on a laptop is recoverable — they can reach the dashboard again.
 */
export const KioskIsolationGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [isKioskDevice, setIsKioskDevice] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/api/kiosk/status");
        if (!cancelled) setIsKioskDevice(!!res.data?.kiosk);
      } catch {
        if (!cancelled) setIsKioskDevice(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!isKioskDevice) return;

    const exitKioskToLogin = () => {
      // Fire-and-forget clear; full navigation ensures SPA state resets
      void api.post("/api/kiosk/lock").finally(() => {
        window.location.href = "/app/login";
      });
    };

    // Push a history entry so the first Back triggers our handler instead of leaving the site silently
    window.history.pushState({ kioskGuard: 1 }, "", window.location.pathname);
    window.addEventListener("popstate", exitKioskToLogin);
    return () => window.removeEventListener("popstate", exitKioskToLogin);
  }, [isKioskDevice]);

  if (checking) return <>{children}</>;

  const path = location.pathname.replace(/\/+$/, "") || "/";
  const allowed = path === "/clock-in" || path === "/kiosk/unlock" || path === "/kiosk";

  if (isKioskDevice && !allowed) {
    return <Navigate to="/clock-in" replace />;
  }

  return <>{children}</>;
};
