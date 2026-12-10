import { useEffect, useRef } from "react";

type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
};

/**
 * Keep the screen awake on unattended kiosk tablets (Clock-In / Scheduling).
 * Falls back silently when Wake Lock API is unavailable.
 */
export function useWakeLock(enabled: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const request = async () => {
      try {
        const wakeLock = (navigator as any)?.wakeLock;
        if (!wakeLock?.request) return;
        const sentinel = (await wakeLock.request("screen")) as WakeLockSentinelLike;
        if (cancelled) {
          await sentinel.release().catch(() => undefined);
          return;
        }
        sentinelRef.current = sentinel;
        sentinel.addEventListener?.("release", () => {
          if (sentinelRef.current === sentinel) sentinelRef.current = null;
        });
      } catch {
        /* unsupported / permission denied — ignore */
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void request();
    };

    void request();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      const s = sentinelRef.current;
      sentinelRef.current = null;
      if (s) void s.release().catch(() => undefined);
    };
  }, [enabled]);
}
