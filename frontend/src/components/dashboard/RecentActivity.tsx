import { useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, Briefcase, FileText, Package, ShoppingCart, Users, type LucideIcon } from "lucide-react";
import type { DashboardOverview } from "../../api/dashboardService";

type Kind = { icon: LucideIcon; group: string; color: string };
const KINDS: Record<string, Kind> = {
  "sales-order": { icon: ShoppingCart, group: "Sales", color: "#059669" },
  quotation: { icon: FileText, group: "Sales", color: "#7C3AED" },
  customer: { icon: Users, group: "Sales", color: "#2563EB" },
  "purchase-order": { icon: Package, group: "Purchases", color: "#D97706" },
  vendor: { icon: Users, group: "Purchases", color: "#D97706" },
  job: { icon: Briefcase, group: "Jobs", color: "#A00000" },
  item: { icon: Boxes, group: "Stock", color: "#0D9488" },
};
const kindOf = (type?: string): Kind =>
  KINDS[String(type || "").toLowerCase().replace(/_/g, "-")] ?? { icon: FileText, group: "Other", color: "#64748B" };

type Props = { items: DashboardOverview["activities"]; timeLabel: (time: string) => string };

export function RecentActivity({ items, timeLabel }: Props) {
  const [filter, setFilter] = useState("All");
  const groups = ["All", ...new Set(items.map((a) => kindOf(a.recordType).group))];
  const active = groups.includes(filter) ? filter : "All";
  const rows = items.filter((a) => active === "All" || kindOf(a.recordType).group === active).slice(0, 7);

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {groups.map((g) => (
          <button key={g} type="button" aria-pressed={active === g} onClick={() => setFilter(g)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${active === g ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
            {g}
          </button>
        ))}
      </div>
      <ul className="space-y-1">
        {rows.map((a, i) => {
          const { icon: Icon, color } = kindOf(a.recordType);
          const row = (
            <>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}18`, color }}>
                <Icon size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-gray-900">{a.title}</span>
                <span className="block truncate text-xs text-gray-500">{a.detail}</span>
              </span>
              <span className="shrink-0 text-xs text-gray-500">{timeLabel(a.time)}</span>
            </>
          );
          const cls = "flex items-center gap-3 rounded-2xl p-2 no-underline";
          return (
            <li key={`${a.recordType}-${a.recordId}-${i}`}>
              {a.href ? <Link to={a.href} className={`${cls} hover:bg-gray-50`}>{row}</Link> : <div className={cls}>{row}</div>}
            </li>
          );
        })}
      </ul>
      <Link to="/notifications" className="self-end text-xs font-semibold text-[#A00000] hover:underline">View all activities</Link>
    </div>
  );
}