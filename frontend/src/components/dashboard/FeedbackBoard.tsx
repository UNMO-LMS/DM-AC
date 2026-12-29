import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Download, MessageSquare } from "lucide-react";
import type { DashboardOverview } from "../../api/dashboardService";

export type Mood = "positive" | "neutral" | "negative";
type Props = {
  summary: NonNullable<DashboardOverview["feedbackSummary"]>;
  period: string;
  onPeriodChange: (period: string) => void;
  onExport: () => void;
  onView: (filter: "all" | Mood) => void;
};

const PERIODS = [["all", "All time"], ["year", "Year"], ["month", "Month"], ["week", "Week"]];
const COLORS = ["#fb7185", "#fb923c", "#fbbf24", "#60a5fa", "#34d399", "#c084fc"];
const MOODS: Mood[] = ["negative", "negative", "neutral", "neutral", "positive", "positive"];

export function FeedbackBoard({ summary, period, onPeriodChange, onExport, onView }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const still = useReducedMotion();
  const rows = summary.distribution ?? [];
  const total = rows.reduce((s, r) => s + r.value, 0);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const share = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  const delta = summary.totalResponsesDeltaText;
  const moods = [
    { key: "positive" as Mood, label: "Positive", value: summary.positiveRating, color: "#34d399" },
    { key: "neutral" as Mood, label: "Neutral", value: summary.neutralRating, color: "#fbbf24" },
    { key: "negative" as Mood, label: "Negative", value: summary.negativeRating, color: "#fb7185" },
  ];

  return (
    <section aria-label="Customer feedback" className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold !text-slate-800">Customer feedback</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Feedback period" className="inline-flex rounded-full bg-slate-50 p-1">
            {PERIODS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={period === key} onClick={() => onPeriodChange(key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${period === key ? "bg-indigo-100 text-indigo-800" : "text-slate-500 hover:text-slate-900"}`}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onExport} className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold hover:bg-slate-200">
            <Download size={14} /> Export CSV
          </button>
          <button type="button" onClick={() => onView("all")} className="flex items-center gap-1.5 rounded-full bg-[#A00000] px-4 py-2 text-xs font-bold text-white hover:bg-[#c00000]">
            <MessageSquare size={14} /> View feedbacks
          </button>
        </div>
      </header>

      {total === 0 ? (
        <p className="py-14 text-center text-sm text-slate-600">{period === "all" ? "No customer ratings yet. They appear here once a customer submits feedback." : "No ratings in this period. Choose a longer period to see earlier feedback."}</p>
      ) : (
        <>
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div>
              <p className="text-6xl font-bold leading-none tracking-tighter tabular-nums">
                {summary.averageRating.toFixed(2)}<span className="text-xl font-medium text-gray-500"> / 6</span>
              </p>
              <div className="mt-4 flex gap-1" aria-hidden="true">
                {COLORS.map((c, i) => (
                  <span key={c} className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full" style={{ background: c, width: `${Math.max(0, Math.min(1, summary.averageRating - i)) * 100}%` }} />
                  </span>
                ))}
              </div>
              <p className="mt-4 text-sm text-slate-600">{summary.totalResponses.toLocaleString()} responses</p>
              {delta && <p className={`text-xs font-semibold ${delta.startsWith("-") ? "text-rose-700" : "text-emerald-700"}`}>{delta}</p>}
            </div>

            <div className="min-w-0">
              <div className="flex h-40 items-end gap-2" onPointerLeave={() => setHover(null)}>
                {rows.map((r, i) => (
                  <button key={r.label} type="button" onClick={() => onView(MOODS[i])} onPointerEnter={() => setHover(i)}
                    onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                    aria-label={`${r.label}: ${r.value} ratings. View ${MOODS[i]} feedbacks`}
                    className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1 rounded-lg">
                    <span className="text-center text-xs font-bold tabular-nums">{r.value}</span>
                    <motion.span className="block w-full rounded-lg" initial={still ? false : { height: 0 }}
                      animate={{ height: `${Math.max(3, (r.value / max) * 82)}%` }} transition={{ duration: 0.7, delay: i * 0.05 }}
                      style={{ background: COLORS[i], opacity: hover === null || hover === i ? 1 : 0.3 }} />
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                {rows.map((r) => <span key={r.label} className="min-w-0 flex-1 truncate text-center text-[11px] text-gray-500">{r.label}</span>)}
              </div>
              <p className="mt-2 text-center text-xs text-slate-500" aria-live="polite">
                {hover === null || !rows[hover] ? "Select a bar to see those responses" : `${rows[hover].label}: ${share(rows[hover].value)}% of all ratings`}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-2 sm:grid-cols-3">
            {moods.map((m) => (
              <button key={m.key} type="button" onClick={() => onView(m.key)} className="rounded-2xl bg-slate-50 p-3 text-left hover:bg-slate-100">
                <span className="flex justify-between text-sm font-semibold"><span>{m.label}</span><span className="tabular-nums">{m.value}%</span></span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full" style={{ width: `${m.value}%`, background: m.color }} />
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}