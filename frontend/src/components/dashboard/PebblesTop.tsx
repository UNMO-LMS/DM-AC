// "Pebbles": grouped, seedha aur aligned top dashboard
import type { ElementType, MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import type { AttentionItem } from "./AttentionCards";
import "./pebbles.css";

export type PebblesData = {
  pills: AttentionItem[];
  onPill: (item: AttentionItem, e: MouseEvent) => void;
  shop: { openJobs: number; overdueJobs: number; machines: number; running: number; idle: number };
  kpis: { title: string; value: number; prefix?: string; href?: string; icon?: ElementType }[];
};

type Props = PebblesData & {
  greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode;
};

// order = zaroori cheez pehle; har card ka apna rang
const LOOK: Record<string, { order: number; tone: string }> = {
  "Overdue Jobs": { order: 1, tone: "red" },
  "Low Stock Alert": { order: 2, tone: "amber" },
  "Pending Quotations": { order: 3, tone: "indigo" },
  "Pending Sales Orders": { order: 4, tone: "green" },
  "Pending POs": { order: 5, tone: "blue" },
  "Pending RFQs": { order: 6, tone: "violet" },
};
const num = (n: number) => Math.round(n).toLocaleString("en-GB");

export function PebblesTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  const cards = [...pills].sort((a, b) => (LOOK[a.label]?.order ?? 9) - (LOOK[b.label]?.order ?? 9));
  const rows = [
    { label: "Jobs overdue", value: shop.overdueJobs, of: shop.openJobs, to: "/jobs" },
    { label: "Machines running", value: shop.running, of: shop.machines, to: "/scheduling" },
    { label: "Machines without a job", value: Math.max(shop.machines - shop.running - shop.idle, 0), of: shop.machines, to: "/scheduling" },
  ];
  return (
    <article className="pb">
      <div className="pb-head">
        <div className="pb-hello">
          {greeting}
          <p>Here's what's happening today. <span>{today}</span></p>
        </div>
        <div className="pb-search">{search}</div>
        <div className="pb-tools">{tools}</div>
      </div>

      <div className="pb-body">
        <div className="pb-main">
          <section className="pb-group">
            <h2>Shop floor</h2>
            <div className="pb-shop">
              <Link to="/scheduling" className="pb-score">
                <b>{onTime}%</b>
                <span>of open jobs on time</span>
                <i className="pb-bar"><i style={{ width: `${onTime}%` }} /></i>
              </Link>
              <ul>
                {rows.map((r) => (
                  <li key={r.label}>
                    <Link to={r.to}>
                      <span>{r.label}</span>
                      <em><b>{num(r.value)}</b> / {num(r.of)}</em>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="pb-group">
            <h2>Needs attention</h2>
            <div className="pb-cards">
              {cards.map((p) => {
                const Icon = p.icon;
                const count = Number(p.value) || 0;
                return (
                  <Link key={p.label} to={p.to} onClick={(e) => onPill(p, e)} className="pb-card" data-tone={count ? LOOK[p.label]?.tone : "clear"}>
                    <span className="pb-card-top"><span>{p.label}</span><i><Icon size={18} aria-hidden="true" /></i></span>
                    <b>{num(count)}</b>
                    <small>{count ? p.sub : "All clear"}</small>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <section className="pb-group">
          <h2>Key numbers</h2>
          <div className="pb-kpis">
            {kpis.map((k) => {
              const Icon = k.icon;
              return (
                <Link key={k.title} to={k.href ?? "#"} className="pb-kpi">
                  <span>{Icon && <Icon size={15} aria-hidden="true" />}{k.title}</span>
                  <b>{k.prefix}{num(k.value)}</b>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </article>
  );
}

export function PebblesSkeleton() {
  const six = [0, 1, 2, 3, 4, 5];
  return (
    <article className="pb" aria-hidden="true">
      <div className="pb-head">
        <div className="pb-hello space-y-3"><Skeleton className="h-12 w-64 max-w-full rounded-xl" /><Skeleton className="h-3 w-56 max-w-full" /></div>
        <div className="pb-search"><Skeleton className="h-12 w-full rounded-xl" /></div>
        <div className="pb-tools">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="size-11 rounded-xl" />)}</div>
      </div>
      <div className="pb-body">
        <div className="pb-main">
          <section className="pb-group"><Skeleton className="h-4 w-24" /><Skeleton className="h-64 w-full rounded-2xl" /></section>
          <section className="pb-group">
            <Skeleton className="h-4 w-32" />
            <div className="pb-cards">{six.map((i) => <Skeleton key={i} className="h-32 w-full rounded-2xl" />)}</div>
          </section>
        </div>
        <section className="pb-group"><Skeleton className="h-4 w-28" /><Skeleton className="h-24 w-full rounded-2xl" /></section>
      </div>
    </article>
  );
}
