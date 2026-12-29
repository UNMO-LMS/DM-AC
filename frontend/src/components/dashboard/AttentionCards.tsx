import type { ElementType, MouseEvent } from "react";
import { Link } from "react-router-dom";

export type AttentionItem = { value: number | string; label: string; sub: string; to: string; color: string; icon: ElementType };

type Props = { items: AttentionItem[]; onSelect: (item: AttentionItem, e: MouseEvent) => void };

const TILES = [["#eef2ff", "#3730a3"], ["#ecfdf5", "#065f46"], ["#fffbeb", "#92400e"], ["#ecfeff", "#155e75"], ["#fff7ed", "#9a3412"], ["#fdf2f8", "#9d174d"]];

export function AttentionCards({ items, onSelect }: Props) {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  return (
    <div className="grid grid-cols-2 gap-2 rounded-3xl border border-slate-200 bg-white p-3 lg:grid-cols-3">
      {items.map((item, i) => {
        const { value, label, sub, to, icon: Icon } = item;
        const count = Number(value) || 0;
        const [bg, ink] = count ? TILES[i % TILES.length] : ["#f8fafc", "#64748b"];
        return (
          <Link key={label} to={to} onClick={(e) => onSelect(item, e)} style={{ background: bg, color: ink }}
            className="flex min-h-[132px] min-w-0 flex-col justify-between rounded-2xl p-4 no-underline transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide"><Icon size={16} className="shrink-0" /><span className="truncate">{label}</span></span>
            <span>
              <span className="flex items-end justify-between gap-2">
                <span className="font-mono text-4xl font-medium leading-none tracking-tighter sm:text-5xl">{count.toLocaleString("en-GB")}</span>
                <span className="rounded-md bg-white/70 px-1.5 py-1 font-mono text-[11px] text-slate-800" title="Share of all open items">{total ? ((count / total) * 100).toFixed(1) : 0}%</span>
              </span>
              <span className="mt-2 block truncate text-xs font-medium">{count ? sub : "All clear"}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}