import { Link } from "react-router-dom";
import { Boxes, Briefcase, FileText, Package, ShoppingCart, Users, type LucideIcon } from "lucide-react";
import type { DashboardOverview } from "../../api/dashboardService";

const ICONS: Record<string, LucideIcon> = {
  "purchase-order": Package,
  "sales-order": ShoppingCart,
  quotation: FileText,
  customer: Users,
  vendor: Users,
  job: Briefcase,
  item: Boxes,
};

type Props = { items: DashboardOverview["activities"]; timeLabel: (time: string) => string };

/** Timeline: aaj ki aur purani activities alag */
export function RecentActivity({ items, timeLabel }: Props) {
  const today = new Date().toDateString();
  const rows = items.slice(0, 7);
  const groups = [
    { name: "Today", list: rows.filter((a) => new Date(a.time).toDateString() === today) },
    { name: "Earlier", list: rows.filter((a) => new Date(a.time).toDateString() !== today) },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="w-full flex flex-col gap-3">
      {groups.map((g) => (
        <section key={g.name}>
          <h4 className="mb-1 text-xs font-semibold text-gray-500">{g.name}</h4>
          <ul>
            {g.list.map((a, i) => {
              const Icon = ICONS[String(a.recordType || "").toLowerCase().replace(/_/g, "-")] ?? FileText;
              const row = (
                <>
                  <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF4F6]">
                    <Icon className="h-3.5 w-3.5 text-[#A00000]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-gray-900">{a.title}</span>
                    <span className="block truncate text-xs text-gray-500">{a.detail}</span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-500">{timeLabel(a.time)}</span>
                </>
              );
              const cls = "flex items-center gap-3 rounded-xl py-1.5 no-underline";
              return (
                <li key={`${a.recordType}-${a.recordId}-${i}`} className="relative">
                  {i < g.list.length - 1 && <span aria-hidden="true" className="absolute left-4 top-8 h-full w-px bg-gray-200" />}
                  {a.href ? <Link to={a.href} className={`${cls} hover:bg-gray-50`}>{row}</Link> : <div className={cls}>{row}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Link to="/notifications" className="self-end text-xs font-semibold text-[#A00000] hover:underline">View all activities</Link>
    </div>
  );
}
