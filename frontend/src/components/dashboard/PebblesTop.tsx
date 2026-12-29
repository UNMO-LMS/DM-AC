// "Pebbles": bikhra huwa, rounded, bina rows/columns wala top dashboard
import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import type { AttentionItem } from "./AttentionCards";
import "./pebbles.css";

export type PebblesData = {
  pills: AttentionItem[];
  onPill: (item: AttentionItem, e: MouseEvent) => void;
  shop: { openJobs: number; overdueJobs: number; machines: number; running: number; idle: number };
  kpis: { title: string; value: number; prefix?: string; href?: string }[];
};

type Props = PebblesData & {
  greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode;
};

const PILL_SLOT: Record<string, string> = {
  "Pending Quotations": "quotes", "Pending RFQs": "rfqs", "Pending POs": "pos",
  "Pending Sales Orders": "so", "Low Stock Alert": "stock", "Overdue Jobs": "late",
};
const KPI_SLOT: Record<string, string> = {
  "Total Customers": "cust", "Total Quotations": "quot", "Sales Orders": "sales",
  "Purchase Orders": "buy", "Open Jobs": "jobs", "Inventory Value": "value",
};
const num = (n: number) => Math.round(n).toLocaleString("en-GB");

export function PebblesTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  return (
    <article className="pb">
      <div className="pb-hello">
        <small>System / Dashboard</small>
        {greeting}
        <p>Here's what's happening today.</p>
        <span className="pb-date">{today}</span>
      </div>
      <div className="pb-search">{search}</div>
      <div className="pb-tools">{tools}</div>

      {pills.map((p) => (
        <Link key={p.label} to={p.to} onClick={(e) => onPill(p, e)} className={`pb-stone pb-${PILL_SLOT[p.label]}`} title={p.sub}>
          <b>{num(Number(p.value) || 0)}</b>
          <span>{p.label}</span>
        </Link>
      ))}

      <div className="pb-shop">
        <Link to="/scheduling" className="pb-ring" style={{ background: `conic-gradient(#34d399 ${onTime * 3.6}deg, rgba(148,163,184,.25) 0)` }}>
          <i>{onTime}%</i>
        </Link>
        <div>
          <h2>Shop floor</h2>
          <Link to="/jobs"><b>{shop.overdueJobs}</b> of {shop.openJobs} jobs overdue</Link>
          <Link to="/scheduling"><b>{shop.running}</b> of {shop.machines} machines running</Link>
          <Link to="/scheduling"><b>{Math.max(shop.machines - shop.running - shop.idle, 0)}</b> without a job</Link>
        </div>
      </div>

      {kpis.map((k) => (
        <Link key={k.title} to={k.href ?? "#"} className={`pb-kpi pb-${KPI_SLOT[k.title]}`}>
          <b>{k.prefix}{num(k.value)}</b>
          <span>{k.title}</span>
        </Link>
      ))}
      <i className="pb-dot pb-dot1" aria-hidden="true" />
      <i className="pb-dot pb-dot2" aria-hidden="true" />
    </article>
  );
}

export function PebblesSkeleton() {
  const round = ["stock", "quotes", "late", "buy", "jobs"];
  const soft = ["so", "pos", "rfqs", "sales", "cust", "quot", "value"];
  return (
    <article className="pb" aria-hidden="true">
      <div className="pb-hello space-y-3"><Skeleton className="h-3 w-28" /><Skeleton className="h-16 w-64 max-w-full rounded-full" /><Skeleton className="h-3 w-44" /></div>
      <div className="pb-search"><Skeleton className="h-12 w-full rounded-full" /></div>
      <div className="pb-tools">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="size-11 rounded-full" />)}</div>
      {round.map((s) => <div key={s} className={`pb-bone pb-${s}`}><Skeleton className="h-full w-full rounded-full" /></div>)}
      {soft.map((s) => <div key={s} className={`pb-bone pb-${s}`}><Skeleton className="h-full w-full rounded-[2rem]" /></div>)}
      <div className="pb-bone pb-shop"><Skeleton className="h-full w-full rounded-[45%_55%_50%_50%]" /></div>
    </article>
  );
}
