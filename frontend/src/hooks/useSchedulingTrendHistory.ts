import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "schedulingKpiTrendHistory";
const MAX_POINTS = 8;

export type SchedulingTrendKey = "machines" | "assignments" | "running" | "unassigned";

type TrendHistory = Record<SchedulingTrendKey, number[]>;

const EMPTY: TrendHistory = {
  machines: [],
  assignments: [],
  running: [],
  unassigned: [],
};

function readHistory(): TrendHistory {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY, machines: [], assignments: [], running: [], unassigned: [] };
    const parsed = JSON.parse(raw) as Partial<TrendHistory>;
    return {
      machines: Array.isArray(parsed.machines) ? parsed.machines.map(Number).filter(Number.isFinite) : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments.map(Number).filter(Number.isFinite) : [],
      running: Array.isArray(parsed.running) ? parsed.running.map(Number).filter(Number.isFinite) : [],
      unassigned: Array.isArray(parsed.unassigned) ? parsed.unassigned.map(Number).filter(Number.isFinite) : [],
    };
  } catch {
    return { machines: [], assignments: [], running: [], unassigned: [] };
  }
}

function pushPoint(series: number[], value: number): number[] {
  const next = [...series, value];
  return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next;
}

/**
 * Rolling sparkline history from live board snapshots (kiosk stays open all day).
 * Prefer this over fake seeded charts so "Awaiting machine" stays in sync with Unassigned.
 */
export function useSchedulingTrendHistory(stats: {
  machines: number;
  assignments: number;
  running: number;
  unassigned: number;
}) {
  const [history, setHistory] = useState<TrendHistory>(() => readHistory());

  const recordSnapshot = useCallback((snapshot: typeof stats) => {
    setHistory((prev) => {
      const next: TrendHistory = {
        machines: pushPoint(prev.machines, snapshot.machines),
        assignments: pushPoint(prev.assignments, snapshot.assignments),
        running: pushPoint(prev.running, snapshot.running),
        unassigned: pushPoint(prev.unassigned, snapshot.unassigned),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Seed history once on first paint when empty so cards aren't blank
  useEffect(() => {
    if (
      history.machines.length === 0 &&
      history.assignments.length === 0 &&
      history.running.length === 0 &&
      history.unassigned.length === 0
    ) {
      recordSnapshot(stats);
    }
    // intentionally only for initial empty history
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spark = (key: SchedulingTrendKey): { value: number }[] => {
    const series = history[key];
    if (series.length === 0) return [{ value: stats[key] }];
    return series.map((value) => ({ value }));
  };

  const deltaPct = (key: SchedulingTrendKey): string => {
    const series = history[key];
    if (series.length < 2) return "—";
    const prev = series[series.length - 2];
    const cur = series[series.length - 1];
    if (prev === 0) return cur === 0 ? "0%" : "+100%";
    const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    return `${pct > 0 ? "+" : ""}${pct}%`;
  };

  return { spark, deltaPct, recordSnapshot };
}
