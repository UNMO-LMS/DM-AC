// "Balanced Floating": teen zones upar, teen business groups neeche, aik hi grid par
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import { Count } from "./DriftTop";
import type { PebblesData } from "./PebblesTop";
import type { ReactNode } from "react";
import "./balanced.css";

type Props = PebblesData & { greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode };

export function BalancedTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  const stats = [
    { to: "/jobs", value: shop.overdueJobs, text: `of ${shop.openJobs.toLocaleString("en-GB")} jobs overdue` },
    { to: "/scheduling", value: shop.running, text: `of ${shop.machines.toLocaleString("en-GB")} machines running` },
    { to: "/scheduling", value: Math.max(shop.machines - shop.running - shop.idle, 0), text: "machines without a job" },
  ];
  const pill = (label: string, cls: string, short: string) => {
    const p = pills.find((x) => x.label === label);
    if (!p) return null;
    return (
      <Link to={p.to} onClick={(e) => onPill(p, e)} className={`bl-card ${cls}`} title={p.sub}>
        <b><Count value={Number(p.value) || 0} /></b>
        <span>{short}</span>
      </Link>
    );
  };
  const kpi = (title: string, cls = "") => {
    const k = kpis.find((x) => x.title === title);
    if (!k) return null;
    return (
      <Link to={k.href ?? "#"} className={`bl-card ${cls}`}>
        <b><Count value={k.value} prefix={k.prefix} /></b>
        <span>{title.toLowerCase()}</span>
      </Link>
    );
  };

  return (
    <article className="bl">
      <header className="bl-head">
        <div className="bl-hello">{greeting}<p>{today}</p></div>
        <div className="bl-search">{search}</div>
        <div className="bl-tools">{tools}</div>
      </header>

      <div className="bl-body">
        <section className="bl-shop" aria-label="Shop floor">
          <div className="bl-shop-head">
            <h2>Shop floor</h2>
            <Link to="/scheduling" className="bl-ring" style={{ background: `conic-gradient(#10b981 ${onTime}%, rgba(148, 163, 184, .25) 0)` }}>
              <span><b><Count value={onTime} />%</b><small>on time</small></span>
            </Link>
          </div>
          <ul>
            {stats.map((r) => (
              <li key={r.text}><Link to={r.to}><b><Count value={r.value} /></b>{r.text}</Link></li>
            ))}
          </ul>
        </section>

        <section className="bl-flow" aria-label="Inventory and workflow">
          {pill("Low Stock Alert", "bl-stock", "items low on stock")}
          <div className="bl-side">
            {pill("Overdue Jobs", "bl-late", "jobs overdue")}
            <div className="bl-link">
              {pill("Pending Quotations", "bl-quotes", "quotations waiting")}
              {pill("Pending RFQs", "bl-rfqs", "RFQs open")}
            </div>
          </div>
        </section>

        <section className="bl-orders" aria-label="Orders pending">
          {pill("Pending Sales Orders", "bl-so", "sales orders pending")}
          {pill("Pending POs", "bl-pos", "POs pending")}
        </section>

        <div className="bl-group bl-g1">{kpi("Total Customers", "bl-tint")}{kpi("Total Quotations")}</div>
        <div className="bl-group bl-g2">{kpi("Inventory Value")}{kpi("Sales Orders", "bl-navy")}</div>
        <div className="bl-group bl-g3">{kpi("Purchase Orders", "bl-round")}{kpi("Open Jobs", "bl-round bl-dashed")}</div>
      </div>
    </article>
  );
}

export function BalancedSkeleton() {
  return (
    <article className="bl" aria-hidden="true">
      <header className="bl-head">
        <div className="bl-hello space-y-2"><Skeleton className="h-9 w-52 rounded-full" /><Skeleton className="h-3 w-40" /></div>
        <div className="bl-search"><Skeleton className="h-12 w-full rounded-full" /></div>
        <div className="bl-tools">{[0, 1, 2].map((i) => <Skeleton key={i} className="size-10 rounded-full" />)}</div>
      </header>
      <div className="bl-body">
        {["bl-shop-s", "bl-flow-s", "bl-orders-s"].map((c) => <div key={c} className={c}><Skeleton className="h-60 w-full rounded-[24px]" /></div>)}
        {["bl-g1", "bl-g2", "bl-g3"].map((c) => <div key={c} className={`bl-group ${c}`}><Skeleton className="h-28 w-full rounded-[24px]" /><Skeleton className="h-28 w-full rounded-[24px]" /></div>)}
      </div>
    </article>
  );
}