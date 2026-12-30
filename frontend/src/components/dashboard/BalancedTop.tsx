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
      <div className="bl-side">
        <header className="bl-head">
          <div className="bl-hello">{greeting}<p>{today}</p></div>
          <div className="bl-search">{search}</div>
          <div className="bl-tools">{tools}</div>
        </header>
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
      </div>

      <div className="bl-main">
        <section className="bl-stage" aria-label="Inventory and workflow">
          {pill("Low Stock Alert", "bl-stock", "items low on stock")}
          {pill("Overdue Jobs", "bl-dot bl-late", "jobs overdue")}
          {pill("Pending Quotations", "bl-dot bl-quotes", "quotations waiting")}
          {pill("Pending RFQs", "bl-dot bl-rfqs", "RFQs open")}
          {kpi("Open Jobs", "bl-dot bl-jobs")}
        </section>
        <div className="bl-money">
          {kpi("Inventory Value", "bl-value")}
          {kpi("Sales Orders", "bl-sales")}
        </div>
      </div>

      <div className="bl-rail">
        {pill("Pending Sales Orders", "bl-big bl-so", "sales orders pending")}
        {pill("Pending POs", "bl-big bl-pos", "POs pending")}
        {kpi("Total Customers", "bl-row")}
        {kpi("Total Quotations", "bl-row")}
        {kpi("Purchase Orders", "bl-row")}
      </div>
    </article>
  );
}

export function BalancedSkeleton() {
  return (
    <article className="bl" aria-hidden="true">
      <div className="bl-side"><Skeleton className="h-9 w-52 rounded-full" /><Skeleton className="h-12 w-full rounded-full" /><Skeleton className="h-64 w-full rounded-[24px]" /></div>
      <div className="bl-main"><Skeleton className="mx-auto size-72 rounded-full" /><Skeleton className="h-32 w-full rounded-[24px]" /></div>
      <div className="bl-rail">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full rounded-[20px]" />)}</div>
    </article>
  );
}
