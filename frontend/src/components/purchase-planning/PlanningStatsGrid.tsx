import { Factory, Layers, Package, ShoppingCart, TrendingDown, TrendingUp } from "lucide-react";
import type { DemandAggregationStats } from "../../types/purchasePlanning.types";

function PlanningStatCard({
  label,
  value,
  sub,
  accent,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: "amber" | "blue" | "purple" | "green" | "default";
  icon: React.ReactNode;
}) {
  const cardClass =
    accent === "amber"
      ? "border-amber-200 bg-gradient-to-br from-amber-50 to-white"
      : accent === "blue"
        ? "border-sky-200 bg-gradient-to-br from-sky-50 to-white"
        : accent === "purple"
          ? "border-violet-200 bg-gradient-to-br from-violet-50 to-white"
          : accent === "green"
            ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white"
            : "border-gray-200 bg-gradient-to-br from-white to-gray-50";

  const valueClass =
    accent === "amber"
      ? "text-amber-800"
      : accent === "blue"
        ? "text-sky-800"
        : accent === "purple"
          ? "text-violet-800"
          : accent === "green"
            ? "text-emerald-800"
            : "text-[#A00000]";

  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${cardClass}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
          <p className={`text-2xl font-bold mt-1 ${valueClass}`}>{value}</p>
          {sub ? <p className="text-[11px] text-gray-500 mt-1">{sub}</p> : null}
        </div>
        <div className="w-10 h-10 rounded-xl bg-white/80 border border-white flex items-center justify-center text-gray-500 shrink-0">
          {icon}
        </div>
      </div>
    </div>
  );
}

export function PlanningStatsGrid({ stats }: { stats: DemandAggregationStats }) {
  return (
    <div
      data-tutorial="pp-stats"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4"
    >
      <PlanningStatCard
        label="Purchase materials"
        value={stats.buyMaterialCount ?? 0}
        sub="Order from vendors (PO)"
        accent="blue"
        icon={<ShoppingCart className="w-5 h-5" />}
      />
      <PlanningStatCard
        label="Make items"
        value={stats.makeMaterialCount ?? 0}
        sub="Produce in-house"
        accent="purple"
        icon={<Factory className="w-5 h-5" />}
      />
      <PlanningStatCard
        label="Need action"
        value={stats.shortfallCount ?? 0}
        sub="Net required > 0"
        accent="default"
        icon={<TrendingDown className="w-5 h-5" />}
      />
      <PlanningStatCard
        label="Fully covered"
        value={stats.coveredCount ?? 0}
        sub="Stock + incoming OK"
        accent="green"
        icon={<TrendingUp className="w-5 h-5" />}
      />
      <PlanningStatCard
        label="Batch opportunities"
        value={stats.batchableCount}
        sub={`Within ${stats.batchWindowDays} days`}
        accent="amber"
        icon={<Layers className="w-5 h-5" />}
      />
      <PlanningStatCard
        label="Net purchase value"
        value={`£${stats.totalNetValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
        sub="Buy items only"
        icon={<Package className="w-5 h-5" />}
      />
    </div>
  );
}
