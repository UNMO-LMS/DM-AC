import { useEffect, useRef, useState } from "react";

type Props = { quotationStatus: string; salesOrderStatus: string };

const QUIET_MS = 700;
const MAX_SETTLE_MS = 8000;

// Full progress screen for the first load, then a thin bar whenever the browser is busy.
export function ExtensionLoading({ quotationStatus, salesOrderStatus }: Props) {
  const [done, setDone] = useState(false);
  const busyBar = useRef<HTMLDivElement>(null);
  const lastBusy = useRef(0);

  const finished = [quotationStatus, salesOrderStatus].filter((status) => status !== "loading").length;

  useEffect(() => {
    let recent: { at: number; ms: number }[] = [];
    let hide = 0;
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        const now = performance.now();
        list.getEntries().forEach((entry) => recent.push({ at: now, ms: entry.duration }));
        recent = recent.filter((task) => now - task.at < 1000);
        lastBusy.current = now;
        if (recent.reduce((sum, task) => sum + task.ms, 0) < 250) return;
        busyBar.current?.classList.add("is-on");
        window.clearTimeout(hide);
        hide = window.setTimeout(() => busyBar.current?.classList.remove("is-on"), 900);
      });
      observer.observe({ entryTypes: ["longtask"] });
    } catch {
      /* browsers without long task timing only get the loading screen */
    }
    return () => {
      window.clearTimeout(hide);
      observer?.disconnect();
    };
  }, []);

  // Stay up until both forms are in and the browser has been quiet for a moment.
  useEffect(() => {
    if (done || finished < 2) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (now - Math.max(lastBusy.current, started) > QUIET_MS || now - started > MAX_SETTLE_MS) setDone(true);
    }, 150);
    return () => window.clearInterval(timer);
  }, [done, finished]);

  const target = finished === 2 ? 0.96 : finished === 1 ? 0.85 : 0.45;
  const step =
    finished === 2 ? "Finishing up" : quotationStatus === "loading" ? "Loading quotation" : "Loading sales order";

  return (
    <>
      <div ref={busyBar} className="xc-busy" aria-hidden="true" />
      {done ? null : (
        <div className="xc-loading" data-canvas-toolbar role="status">
          <p>
            {step}
            {"\u2026"}
          </p>
          <div className="xc-loading__track">
            <div key={finished} className="xc-loading__fill" style={{ "--from": finished * 0.4, "--to": target } as React.CSSProperties} />
          </div>
          <span>{finished} of 2 screens ready</span>
        </div>
      )}
    </>
  );
}
