// "Drift": khula, be-tarteeb magar saaf top dashboard. Chhote rounded pieces, kuch card mein, kuch bahir
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";

type Props = PebblesData & { greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode };

const PILL: Record<string, [slot: string, short: string]> = {
  "Low Stock Alert": ["stock", "items low on stock"],
  "Overdue Jobs": ["late", "jobs overdue"],
  "Pending Quotations": ["quotes", "quotations waiting"],
  "Pending Sales Orders": ["so", "sales orders pending"],
  "Pending POs": ["pos", "POs pending"],
  "Pending RFQs": ["rfqs", "RFQs open"],
};
const KPI: Record<string, string> = {
  "Total Customers": "cust", "Total Quotations": "quot", "Inventory Value": "value",
  "Sales Orders": "sales", "Purchase Orders": "buy", "Open Jobs": "jobs",
};
const num = (n: number) => Math.round(n).toLocaleString("en-GB");

export function DriftTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  const free = Math.max(shop.machines - shop.running - shop.idle, 0);
  return (
    <article className="dr">
      <div className="dr-canvas">
        <div className="dr-hello">
          {greeting}
          <p>{today}</p>
        </div>
        <div className="dr-search">{search}</div>
        <div className="dr-tools">{tools}</div>

        <i className="dr-deco dr-ring" aria-hidden="true" />
        <i className="dr-deco dr-disc" aria-hidden="true" />
        <i className="dr-deco dr-speck" aria-hidden="true" />

        <div className="dr-shop">
          <Link to="/scheduling" className="dr-score"><b>{onTime}%</b><span>on time</span></Link>
          <h2>Shop floor</h2>
          <Link to="/jobs"><b>{num(shop.overdueJobs)}</b> of {num(shop.openJobs)} jobs overdue</Link>
          <Link to="/scheduling"><b>{num(shop.running)}</b> of {num(shop.machines)} machines running</Link>
          <Link to="/scheduling"><b>{num(free)}</b> machines without a job</Link>
        </div>

        {pills.map((p) => {
          const [slot, short] = PILL[p.label] ?? ["rfqs", p.label];
          return (
            <Link key={p.label} to={p.to} onClick={(e) => onPill(p, e)} className={`dr-item dr-${slot}`} title={p.sub}>
              <b>{num(Number(p.value) || 0)}</b>
              <span>{short}</span>
            </Link>
          );
        })}

        {kpis.map((k) => (
          <Link key={k.title} to={k.href ?? "#"} className={`dr-item dr-${KPI[k.title]}`}>
            <b>{k.prefix}{num(k.value)}</b>
            <span>{k.title.toLowerCase()}</span>
          </Link>
        ))}
      </div>
    </article>
  );
}

export function DriftSkeleton() {
  const bones = ["stock", "late", "quotes", "so", "pos", "rfqs", "cust", "quot", "value", "sales", "buy", "jobs"];
  return (
    <article className="dr" aria-hidden="true">
      <div className="dr-canvas">
        <div className="dr-hello space-y-3"><Skeleton className="h-10 w-56 max-w-full rounded-full" /><Skeleton className="h-3 w-40" /></div>
        <div className="dr-search"><Skeleton className="h-11 w-full rounded-full" /></div>
        <div className="dr-tools">{[0, 1, 2].map((i) => <Skeleton key={i} className="size-10 rounded-full" />)}</div>
        <div className="dr-shop dr-bone"><Skeleton className="h-full w-full rounded-[2.5rem]" /></div>
        {bones.map((s) => <div key={s} className={`dr-item dr-${s} dr-bone`}><Skeleton className="h-full w-full rounded-full" /></div>)}
      </div>
    </article>
  );
}
