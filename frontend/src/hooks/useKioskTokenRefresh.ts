import { useEffect } from "react";
import { api } from "../lib/api";

const DEFAULT_MS = 5 * 60 * 1000;

/**
 * Renew the httpOnly `kiosk_token` on an unlocked tablet.
 * Does not touch the normal `auth_token` session cookie.
 *
 * Only refreshes when this browser actually holds a kiosk session: it asks the public
 * `/api/kiosk/status` first, so a normal signed-in browser never calls `/api/kiosk/refresh`
 * (which would answer 401). It stops if the kiosk session ends.
 */
export function useKioskTokenRefresh(enabled: boolean, intervalMs = DEFAULT_MS) {
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let active = false;
    let id: number | undefined;

    const stop = () => {
      active = false;
      if (id !== undefined) window.clearInterval(id);
      id = undefined;
    };

    const tick = async () => {
      if (!active) return;
      try {
        await api.post("/api/kiosk/refresh");
      } catch (err: any) {
        if (cancelled) return;
        if (err?.response?.status === 401) {
          stop();
          return;
        }
        console.warn("[kiosk] token refresh failed", err);
      }
    };

    const onWake = () => {
      if (document.visibilityState === "visible") void tick();
    };

    void (async () => {
      try {
        const res = await api.get<{ ok: boolean; kiosk?: boolean }>("/api/kiosk/status");
        if (cancelled || !res.data?.kiosk) return;
      } catch {
        return;
      }
      active = true;
      void tick();
      id = window.setInterval(tick, intervalMs);
    })();

    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);

    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, [enabled, intervalMs]);
}
