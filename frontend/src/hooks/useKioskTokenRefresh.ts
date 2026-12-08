import { useEffect } from "react";
import { api } from "../lib/api";

const DEFAULT_MS = 5 * 60 * 1000;

/**
 * Renew the httpOnly `kiosk_token` on an unlocked tablet.
 * Does not touch the normal `auth_token` session cookie.
 */
export function useKioskTokenRefresh(enabled: boolean, intervalMs = DEFAULT_MS) {
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const tick = async () => {
      try {
        await api.post("/api/kiosk/refresh");
      } catch (err) {
        if (!cancelled) {
          console.warn("[kiosk] token refresh failed", err);
        }
      }
    };

    void tick();
    const id = window.setInterval(tick, intervalMs);

    const onWake = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, [enabled, intervalMs]);
}
