import type { ElementType, MouseEvent } from "react";
import { Link } from "react-router-dom";

export type AttentionItem = { value: number | string; label: string; sub: string; to: string; color: string; icon: ElementType };

type Props = { items: AttentionItem[]; onSelect: (item: AttentionItem, e: MouseEvent) => void };

const TILES = [["#8B3DFF", "#fff"], ["#7CFF5B", "#0a0a0a"], ["#FFB800", "#0a0a0a"], ["#22D3EE", "#0a0a0a"], ["#FF5A1F", "#0a0a0a"], ["#FF3DA5", "#0a0a0a"]];

export function AttentionCards({ items, onSelect }: Props) {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  return (
    <div className="grid grid-cols-2 gap-2 rounded-3xl bg-[#111113] p-3 lg:grid-cols-3">
      {items.map((item, i) => {
        const { value, label, sub, to, icon: Icon } = item;
        const count = Number(value) || 0;
        const [bg, ink] = count ? TILES[i % TILES.length] : ["#3f3f46", "#fff"];
        return (
          <Link key={label} to={to} onClick={(e) => onSelect(item, e)} style={{ background: bg, color: ink }}
            className="flex min-h-[170px] min-w-0 flex-col justify-between rounded-2xl p-4 no-underline transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide"><Icon size={16} className="shrink-0" /><span className="truncate">{label}</span></span>
            <span>
              <span className="flex items-end justify-between gap-2">
                <span className="font-mono text-4xl font-medium leading-none tracking-tighter sm:text-5xl">{count.toLocaleString("en-GB")}</span>
                <span className="rounded-md bg-black/80 px-1.5 py-1 font-mono text-[11px] text-white" title="Share of all open items">{total ? ((count / total) * 100).toFixed(1) : 0}%</span>
              </span>
              <span className="mt-2 block truncate text-xs font-medium">{count ? sub : "All clear"}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}