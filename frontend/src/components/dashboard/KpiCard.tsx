import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { animate, useReducedMotion } from "motion/react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";

export type KpiCardProps = {
  title: string;
  value: number;
  prefix?: string;
  icon: React.ElementType;
  color: string;
  href: string;
  /** e.g. "+17.5%": total abhi vs pichle mahine ke end par */
  delta?: string;
  /** har mahine ke naye records */
  trend?: { month: string; value: number }[];
  note?: string;
};

function CountUp({ value, prefix = "" }: { value: number; prefix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  const still = useReducedMotion();
  const format = (v: number) => prefix + Math.round(v).toLocaleString("en-GB");

  useEffect(() => {
    const controls = animate(last.current, value, {
      duration: still ? 0 : 0.9,
      ease: "easeOut",
      onUpdate: (v) => {
        last.current = v;
        if (ref.current) ref.current.textContent = format(v);
      },
    });
    return () => controls.stop();
  }, [value, prefix, still]);

  return <span ref={ref}>{format(last.current)}</span>;
}

export function KpiCard({ title, value, prefix, icon: Icon, color, href, delta, trend, note }: KpiCardProps) {
  const gradientId = useId().replace(/:/g, "");
  const change = delta ? parseFloat(delta) : NaN;
  const Arrow = change > 0 ? ArrowUp : change < 0 ? ArrowDown : ArrowRight;
  const tone = change > 0 ? "bg-emerald-50 text-emerald-700" : change < 0 ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-600";
  const values = trend?.map((t) => t.value) ?? [];
  const latest = values[values.length - 1] ?? 0;

  return (
    <Link to={href} className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md no-underline text-inherit">
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gray-700">
            <Icon className="w-4 h-4 shrink-0" style={{ color }} />
            <span className="truncate">{title}</span>
          </span>
          {Number.isFinite(change) && (
            <span title="vs end of last month" className={`flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
              <Arrow className="w-3 h-3" />
              {Math.abs(change).toFixed(1)}%
            </span>
          )}
        </div>
        <p className="mt-2 truncate text-4xl font-semibold tracking-tight text-gray-900 tabular-nums">
          <CountUp value={value} prefix={prefix} />
        </p>
        <p className="text-xs text-gray-500">{trend?.length ? `${latest} new this month` : note}</p>
      </div>

      <div className="mt-2 h-20">
        {trend && trend.length > 1 && (
          <ResponsiveContainer width="100%" height="100%" debounce={150}>
            <AreaChart data={trend} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="month" hide />
              <YAxis hide domain={[0, "dataMax"]} />
              <Tooltip formatter={(v) => [Number(v), "New"]} />
              <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gradientId})`} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {trend && trend.length > 1 && (
        <p className="flex justify-between border-t border-gray-100 px-5 py-2 text-[11px] text-gray-500">
          <span>{trend[0].month} - {trend[trend.length - 1].month}</span>
          <span>peak {Math.max(...values)} / avg {Math.round(values.reduce((a, b) => a + b, 0) / values.length)}</span>
        </p>
      )}
    </Link>
  );
}
