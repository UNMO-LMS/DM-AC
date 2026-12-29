// "Drift": khula, be-tarteeb magar saaf top dashboard. Chhote rounded pieces, kuch card mein, kuch bahir
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { animate, useReducedMotion } from "motion/react";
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

/** number pehli dafa 0 se, baad mein purani value se ginta hai */
export function Count({ value, prefix = "" }: { value: number; prefix?: string }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    if (still) return;
    const run = animate(last.current, value, {
      duration: 0.9, ease: "easeOut",
      onUpdate: (v) => { last.current = v; setShown(v); },
    });
    return () => run.stop();
  }, [value, still]);
  return <>{prefix}{num(still ? value : shown)}</>;
}

export function DriftTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  const stats = [
    { to: "/jobs", value: shop.overdueJobs, text: `of ${num(shop.openJobs)} jobs overdue` },
    { to: "/scheduling", value: shop.running, text: `of ${num(shop.machines)} machines running` },
    { to: "/scheduling", value: Math.max(shop.machines - shop.running - shop.idle, 0), text: "machines without a job" },
  ];

  const pill = (label: string) => {
    const p = pills.find((x) => x.label === label);
    if (!p) return null;
    const [slot, short] = PILL[p.label];
    return (
      <Link to={p.to} onClick={(e) => onPill(p, e)} className={`dr-item dr-${slot}`} title={p.sub}>
        <b><Count value={Number(p.value) || 0} /></b>
        <span>{short}</span>
      </Link>
    );
  };
  const kpi = (title: string) => {
    const k = kpis.find((x) => x.title === title);
    if (!k) return null;
    return (
      <Link to={k.href ?? "#"} className={`dr-item dr-${KPI[title]}`}>
        <b><Count value={k.value} prefix={k.prefix} /></b>
        <span>{title.toLowerCase()}</span>
      </Link>
    );
  };

  return (
    <article className="dr">
      <header className="dr-head">
        <div className="dr-hello">
          {greeting}
          <p>{today}</p>
        </div>
        <div className="dr-search">{search}</div>
        <div className="dr-tools">{tools}</div>
      </header>

      <div className="dr-body">
        <div className="dr-col dr-left">
          <section className="dr-shop" aria-label="Shop floor">
            <div className="dr-shop-head">
              <h2>Shop floor</h2>
              <Link to="/scheduling" className="dr-score" style={{ background: `conic-gradient(#10b981 ${onTime}%, rgba(148, 163, 184, .25) 0)` }}>
                <span><b><Count value={onTime} />%</b><small>on time</small></span>
              </Link>
            </div>
            <ul>
              {stats.map((r) => (
                <li key={r.text}>
                  <Link to={r.to}><b><Count value={r.value} /></b>{r.text}</Link>
                </li>
              ))}
            </ul>
          </section>
          <div className="dr-pair">{kpi("Total Customers")}{kpi("Total Quotations")}</div>
        </div>

        <div className="dr-col dr-center">
          <section className="dr-flow" aria-label="Inventory and workflow">
            {pill("Low Stock Alert")}
            <div className="dr-side">
              {pill("Overdue Jobs")}
              <div className="dr-link">{pill("Pending Quotations")}{pill("Pending RFQs")}</div>
            </div>
          </section>
          <div className="dr-pair">{kpi("Inventory Value")}{kpi("Sales Orders")}</div>
        </div>

        <div className="dr-col dr-right">
          <section className="dr-orders" aria-label="Orders overview">
            {pill("Pending Sales Orders")}
            {pill("Pending POs")}
          </section>
          <div className="dr-pair">{kpi("Purchase Orders")}{kpi("Open Jobs")}</div>
        </div>
      </div>
    </article>
  );
}

export function DriftSkeleton() {
  const block = (cls: string) => <Skeleton className={cls} />;
  return (
    <article className="dr" aria-hidden="true">
      <header className="dr-head">
        <div className="dr-hello space-y-3">{block("h-9 w-52 max-w-full rounded-full")}{block("h-3 w-40")}</div>
        <div className="dr-search">{block("h-11 w-full rounded-full")}</div>
        <div className="dr-tools">{[0, 1, 2].map((i) => <Skeleton key={i} className="size-10 rounded-full" />)}</div>
      </header>
      <div className="dr-body">
        {["dr-left", "dr-center", "dr-right"].map((c) => (
          <div key={c} className={`dr-col ${c}`}>
            {block("h-48 w-full rounded-[2.25rem]")}
            <div className="dr-pair">{block("h-[92px] w-full rounded-[2rem]")}{block("h-[92px] w-full rounded-[2rem]")}</div>
          </div>
        ))}
      </div>
    </article>
  );
}
