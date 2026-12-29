import type { ElementType, MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

export type AttentionItem = { value: number | string; label: string; sub: string; to: string; color: string; icon: ElementType };

type Props = { items: AttentionItem[]; onSelect: (item: AttentionItem, e: MouseEvent) => void };

/** Saaf white cards: hover par card ka rang neeche se upar bharta hai */
export function AttentionCards({ items, onSelect }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ value, label, sub, to, color, icon: Icon }, i) => (
        <Link
          key={label}
          to={to}
          onClick={(e) => onSelect(items[i], e)}
          className="group relative isolate block overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 text-gray-900 no-underline transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:text-white hover:shadow-lg focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 motion-reduce:transition-none"
        >
          <span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 w-1" style={{ background: color }} />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 translate-y-full transition-transform duration-300 group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:transition-none"
            style={{ background: color }}
          />
          <span className="flex items-center gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gray-100 transition-colors group-hover:bg-white group-focus-visible:bg-white"
              style={{ color }}
            >
              <Icon size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{label}</span>
              <span className="block truncate text-xs opacity-60 group-hover:opacity-90">{sub}</span>
            </span>
            <ArrowUpRight
              size={18}
              className="shrink-0 opacity-40 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
            />
          </span>
          <span className="mt-4 block text-4xl font-bold leading-none tracking-tight tabular-nums">
            {(Number(value) || 0).toLocaleString("en-GB")}
          </span>
        </Link>
      ))}
    </div>
  );
}
