import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../lib/api";
import {
  clearNetworkLock,
  isNetworkLocked,
  isPublicAuthPath,
  setNetworkLock,
} from "../lib/networkSessionLock";
import { notifyAuthLogout } from "../lib/profileSync";

const OFFLINE_DEBOUNCE_MS = 1200;

/**
 * When the browser reports network/WiFi loss, require password again for normal dashboard sessions.
 * Kiosk clock-in tablets are skipped — brief offline must not force daily admin unlock.
 */
export function useNetworkSessionLock() {
  const location = useLocation();
  const [locked, setLocked] = useState(() => isNetworkLocked());
  const offlineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockingRef = useRef(false);

  const engageLock = useCallback(async () => {
    if (lockingRef.current) return;
    if (isPublicAuthPath(location.pathname)) return;

    lockingRef.current = true;
    try {
      let isKiosk = false;
      try {
        const status = await api.get("/api/kiosk/status");
        isKiosk = !!status.data?.kiosk;
      } catch {
        /* offline — fall through using path heuristics */
        const path = location.pathname.replace(/\/+$/, "") || "/";
        isKiosk = path === "/clock-in" || path === "/kiosk";
      }

      if (isKiosk) {
        // Shop-floor tablets: do not wipe kiosk session on brief WiFi drops.
        // Employees only use PIN; unlock password should not be needed daily.
        return;
      }

      let email: string | null = null;
      try {
        const me = await api.get("/api/auth/me");
        if (me.data?.ok && me.data.user?.email) email = me.data.user.email;
      } catch {
        /* may already be offline */
      }

      setNetworkLock(email);
      setLocked(true);

      try {
        await api.post("/api/auth/logout");
      } catch {
        /* ignore — cookie clear may fail offline; lock UI still blocks access */
      }

      notifyAuthLogout();
    } finally {
      lockingRef.current = false;
    }
  }, [location.pathname]);

  useEffect(() => {
    const onOffline = () => {
      if (offlineTimer.current) clearTimeout(offlineTimer.current);
      offlineTimer.current = setTimeout(() => {
        void engageLock();
      }, OFFLINE_DEBOUNCE_MS);
    };

    const onOnline = () => {
      if (offlineTimer.current) {
        clearTimeout(offlineTimer.current);
        offlineTimer.current = null;
      }
      // Stay locked until password succeeds — only sync UI state from storage
      if (isNetworkLocked()) {
        setLocked(true);
        // Ensure session cookie is cleared once network is back
        void api.post("/api/auth/logout").catch(() => { });
        notifyAuthLogout();
      }
    };

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    // Already offline on mount while in a protected route
    if (typeof navigator !== "undefined" && !navigator.onLine && !isPublicAuthPath(location.pathname)) {
      onOffline();
    } else if (isNetworkLocked() && !isPublicAuthPath(location.pathname)) {
      setLocked(true);
    }

    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      if (offlineTimer.current) clearTimeout(offlineTimer.current);
    };
  }, [engageLock, location.pathname]);

  // Don't keep the overlay on public auth pages
  useEffect(() => {
    if (isPublicAuthPath(location.pathname)) {
      setLocked(false);
    } else if (isNetworkLocked()) {
      setLocked(true);
    }
  }, [location.pathname]);

  const unlock = useCallback(() => {
    clearNetworkLock();
    setLocked(false);
  }, []);

  return {
    locked: locked && !isPublicAuthPath(location.pathname),
    unlock,
  };
}
