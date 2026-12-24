import React, { useMemo, useState } from "react";
import { TrendingUp } from "lucide-react";

const PERIODS = [7, 14, 30];
const DAY_LABEL: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" };

/** Completed operations per day, built from real end times (no demo data). */
export const ProductionTrendCard: React.FC<{
  dates: Array<string | null | undefined>;
  onOpen?: () => void;
}> = ({ dates, onOpen }) => {
  const [days, setDays] = useState(14);
  const [view, setView] = useState<"curve" | "bars">("bars");
  const [hover, setHover] = useState<number | null>(null);

  const { points, total, previous } = useMemo(() => {
    const perDay = new Map<string, number>();
    for (const raw of dates) {
      if (!raw) continue;
      const key = new Date(raw).toDateString();
      perDay.set(key, (perDay.get(key) ?? 0) + 1);
    }
    const dayAt = (ago: number) => {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - ago);
      return d;
    };
    const countAt = (ago: number) => perDay.get(dayAt(ago).toDateString()) ?? 0;
    const list = Array.from({ length: days }, (_, i) => {
      const ago = days - 1 - i;
      return { label: dayAt(ago).toLocaleDateString("en-GB", DAY_LABEL), value: countAt(ago) };
    });
    let prev = 0;
    for (let ago = days; ago < days * 2; ago++) prev += countAt(ago);
    return { points: list, total: list.reduce((s, p) => s + p.value, 0), previous: prev };
  }, [dates, days]);

  const peak = Math.max(...points.map((p) => p.value));
  const top = Math.max(1, peak);
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (v: number) => 96 - (v / top) * 88;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const diff = total - previous;
  const active = hover === null ? null : points[hover];

  return (
    <section className="mp-trend" aria-label="Completed operations trend">
      <header className="mp-cardhead">
        <h2><TrendingUp className="w-4 h-4" />Completed operations</h2>
        <div className="mp-trend__controls">
          <div role="group" aria-label="Chart type">
            {(["curve", "bars"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {v === "curve" ? "Line" : "Bars"}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Period">
            {PERIODS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={days === n}
                onClick={() => {
                  setDays(n);
                  setHover(null);
                }}
              >
                {n} days
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="mp-trend__body">
      <div className="mp-trend__summary">
        <p className="mp-trend__total">{total}</p>
        <p className={`mp-trend__delta${diff > 0 ? " is-up" : diff < 0 ? " is-down" : ""}`}>
          {diff > 0 ? "+" : ""}
          {diff} vs previous {days} days
        </p>
        <p className="mp-trend__meta">
          Best day {peak}, average {(total / days).toFixed(1)} per day
        </p>
        {onOpen && (
          <button type="button" className="mp-trend__link" onClick={onOpen}>
            Show completed jobs
          </button>
        )}
      </div>

      <div className="mp-trend__main">

        <div className="mp-trend__plot" onMouseLeave={() => setHover(null)}>
          {view === "curve" && total > 0 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <path d={`${line} L${x(points.length - 1)},96 L${x(0)},96 Z`} fill="rgba(5,150,105,.10)" />
              <path d={line} fill="none" stroke="#059669" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <div className="mp-trend__cols">
            {points.map((p, i) => (
              <div
                key={p.label}
                tabIndex={0}
                aria-label={`${p.label}: ${p.value} completed`}
                className={hover === i ? "is-hover" : ""}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                {view === "bars" && p.value > 0 && <span style={{ height: `${(p.value / top) * 88}%` }} />}
              </div>
            ))}
          </div>
          {total === 0 && <p className="mp-trend__empty">No operations completed in the last {days} days.</p>}
        </div>

        <div className="mp-trend__axis">
          <span>{points[0].label}</span>
          <strong>{active ? `${active.label}: ${active.value} completed` : ""}</strong>
          <span>{points[points.length - 1].label}</span>
        </div>
      </div>
      </div>
    </section>
  );
};