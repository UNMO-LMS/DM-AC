import { useEffect } from "react";
import { activityService } from "../api/activityService";
import { isEmbedMode } from "../lib/embedMode";

/**
 * Mount once in DashboardLayout.
 * Sends a heartbeat every 60s only while the tab is visible.
 */
export function useActivityHeartbeat() {
  useEffect(() => {
    if (isEmbedMode()) return;
    const tick = () => {
      activityService.sendHeartbeat().catch(() => {
        /* ignore — expired session / offline */
      });
    };

    // Catch initial presence quickly and maintain every 15s even in background tab
    tick();
    const interval = setInterval(tick, 15_000);

    const onUnload = () => {
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/activity/disconnect");
        }
      } catch {
        /* ignore */
      }
    };

    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);
}
