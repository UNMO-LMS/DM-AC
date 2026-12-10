import { useEffect } from "react";

/**
 * Hard safety-net reload once per day at the given local hour (default 3 AM)
 * so long-running kiosk tablets clear leaked memory / stale sockets.
 */
export function useScheduledKioskReload(hour = 3, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    let timeoutId: number | undefined;

    const schedule = () => {
      const now = new Date();
      const next = new Date(now);
      next.setHours(hour, 0, 0, 0);
      if (next.getTime() <= now.getTime()) {
        next.setDate(next.getDate() + 1);
      }
      const delay = next.getTime() - now.getTime();
      timeoutId = window.setTimeout(() => {
        window.location.reload();
      }, delay);
    };

    schedule();
    return () => {
      if (timeoutId != null) window.clearTimeout(timeoutId);
    };
  }, [hour, enabled]);
}
