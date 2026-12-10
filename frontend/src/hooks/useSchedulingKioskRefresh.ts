import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Scheduling-board refresh that skips cycles while a drag (or other
 * board interaction) is in progress so cards aren't yanked mid-action.
 * Returns seconds remaining until next auto-refresh.
 */
export function useSchedulingKioskRefresh(
  onRefresh: () => void | Promise<void>,
  isDragInProgress: boolean,
  enabled: boolean,
  intervalMs = 30_000
) {
  const totalSeconds = Math.max(1, Math.round(intervalMs / 1000));
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);

  const dragRef = useRef(isDragInProgress);
  dragRef.current = isDragInProgress;
  const cbRef = useRef(onRefresh);
  cbRef.current = onRefresh;

  const resetCountdown = useCallback(() => {
    setSecondsLeft(totalSeconds);
  }, [totalSeconds]);

  useEffect(() => {
    if (!enabled) {
      setSecondsLeft(totalSeconds);
      return;
    }

    let cancelled = false;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!dragRef.current) {
            void (async () => {
              try {
                await cbRef.current();
              } catch (err) {
                if (!cancelled) console.warn("[scheduling-kiosk] refresh failed", err);
              }
            })();
          }
          return totalSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, totalSeconds]);

  return { secondsLeft, resetCountdown };
}

