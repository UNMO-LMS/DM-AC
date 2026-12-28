import { useState } from "react";
import { Link } from "react-router-dom";

export type Segment = { label: string; value: number; color: string; href: string };

type Props = {
  headline: string | number;
  caption: string;
  segments: Segment[];
};

/** Ek segmented bar + legend. Row par hover karein to sirf woh hissa highlight hota hai */
export function SegmentBreakdown({ headline, caption, segments }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const dim = (label: string) => (active && active !== label ? 0.25 : 1);

  return (
    <div className="w-full">
      <p className="text-3xl font-semibold leading-none text-gray-900 tabular-nums">{headline}</p>
      <p className="mt-1 text-xs text-gray-500">{caption}</p>

      <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
        {segments.filter((s) => s.value > 0).map((s) => (
          <span key={s.label} className="min-w-1 transition-opacity" style={{ flexGrow: s.value, flexBasis: 0, background: s.color, opacity: dim(s.label) }} />
        ))}
      </div>

      <ul className="mt-3">
        {segments.map((s) => (
          <li key={s.label} onPointerEnter={() => setActive(s.label)} onPointerLeave={() => setActive(null)}>
            <Link to={s.href} onFocus={() => setActive(s.label)} onBlur={() => setActive(null)}
              className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-[13px] text-gray-700 no-underline hover:bg-gray-50">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <span className="font-semibold text-gray-900 tabular-nums">{s.value}</span>
              <span className="w-9 text-right text-xs text-gray-500 tabular-nums">{total ? Math.round((s.value / total) * 100) : 0}%</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}