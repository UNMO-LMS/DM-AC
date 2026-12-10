import { useEffect, useRef } from "react";

/**
 * Periodic data refresh for unattended kiosk screens.
 * Invokes `onRefresh` immediately when enabled, then on the interval.
 */
export function useKioskAutoRefresh(
  onRefresh: () => void | Promise<void>,
  enabled: boolean,
  intervalMs = 60_000
) {
  const cbRef = useRef(onRefresh);
  cbRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const tick = async () => {
      try {
        await cbRef.current();
      } catch (err) {
        if (!cancelled) console.warn("[kiosk] data refresh failed", err);
      }
    };

    void tick();
    const id = window.setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled, intervalMs]);
}
