import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Radio } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { purchasePlanningService } from "../../api/purchasePlanningService";
import type { DemandAggregationStats, DemandLine, PlanningFilter } from "../../types/purchasePlanning.types";
import { PlanningStatsGrid } from "../../components/purchase-planning/PlanningStatsGrid";
import { PlanningRow } from "../../components/purchase-planning/PlanningRow";
import { PlanningDetailPanel } from "../../components/purchase-planning/PlanningDetailPanel";
import { PlanningAgentGuide } from "../../components/purchase-planning/PlanningAgentGuide";
import { PlanningTypeLegend } from "../../components/purchase-planning/PlanningTypeLegend";
import { FormTourButton } from "../../components/tutorial/FormTourButton";
import { useFormTutorial } from "../../components/tutorial/useFormTutorial";
import { purchasePlanningTutorial } from "../../lib/tutorials/purchasePlanning.tutorial";

const DEFAULT_STATS: DemandAggregationStats = {
  totalNetValue: 0,
  batchableCount: 0,
  freeIssuePendingCount: 0,
  subcontractedJobCount: 0,
  batchWindowDays: 21,
  buyMaterialCount: 0,
  makeMaterialCount: 0,
  coveredCount: 0,
  shortfallCount: 0,
};

const FILTER_TABS: { id: PlanningFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "purchase", label: "Purchase" },
  { id: "manufacture", label: "Manufacture" },
  { id: "batchable", label: "Batchable" },
  { id: "shortfall", label: "Shortfall" },
];

/** Presets for large / monthly order cycles — up to 6 months. */
const BATCH_WINDOW_OPTIONS: { days: number; label: string }[] = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 21, label: "3 weeks" },
  { days: 30, label: "1 month" },
  { days: 60, label: "2 months" },
  { days: 90, label: "3 months" },
  { days: 180, label: "6 months" },
];

const REFRESH_MS = 60_000;

function applyFilter(lines: DemandLine[], filter: PlanningFilter): DemandLine[] {
  switch (filter) {
    case "purchase":
      return lines.filter((l) => l.procurementAction === "purchase");
    case "manufacture":
      return lines.filter((l) => l.procurementAction === "manufacture");
    case "batchable":
      return lines.filter((l) => l.isBatchable && l.netRequiredQty > 0);
    case "shortfall":
      return lines.filter((l) => l.netRequiredQty > 0);
    default:
      return lines;
  }
}

export const PurchasePlanning: React.FC = () => {
  const [demandLines, setDemandLines] = useState<DemandLine[]>([]);
  const [stats, setStats] = useState<DemandAggregationStats>(DEFAULT_STATS);
  const [agentSummary, setAgentSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [filter, setFilter] = useState<PlanningFilter>("all");
  const [showGuide, setShowGuide] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [liveRefresh, setLiveRefresh] = useState(true);
  const [batchWindowDays, setBatchWindowDays] = useState(90);

  const { startTour } = useFormTutorial(purchasePlanningTutorial);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await purchasePlanningService.getDemandAggregation(batchWindowDays);
        if (!data.ok) throw new Error("Failed to load demand aggregation");
        setDemandLines(data.demandLines || []);
        setStats({ ...DEFAULT_STATS, ...data.stats });
        setAgentSummary(data.agentSummary || "");
        setLastUpdated(new Date());
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load purchase planning");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [batchWindowDays]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!liveRefresh) return;
    const id = window.setInterval(() => void load(true), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [liveRefresh, load]);

  const filteredLines = useMemo(() => applyFilter(demandLines, filter), [demandLines, filter]);

  const selectedLine = useMemo(
    () =>
      selectedItemId != null ? filteredLines.find((l) => l.itemId === selectedItemId) ?? null : null,
    [filteredLines, selectedItemId]
  );

  const selectedIndex = selectedLine
    ? filteredLines.findIndex((l) => l.itemId === selectedLine.itemId)
    : -1;

  const navigateItem = (delta: number) => {
    if (selectedIndex < 0 || filteredLines.length === 0) return;
    const next = (selectedIndex + delta + filteredLines.length) % filteredLines.length;
    setSelectedItemId(filteredLines[next].itemId);
  };

  const handleStartTour = () => {
    setShowGuide(true);
    // Prefer a batchable row so the bulk-buy step has a real example; else first row.
    const batchable = filteredLines.find((l) => l.isBatchable && l.netRequiredQty > 0);
    const pick = batchable ?? filteredLines[0];
    if (pick) setSelectedItemId(pick.itemId);
    // Let the detail panel mount before driver.js queries it.
    window.setTimeout(() => startTour(), 80);
  };

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6 min-w-0">
        <div
          data-tutorial="pp-header"
          className="flex flex-wrap items-start justify-between gap-4"
        >
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Purchase Planning</h1>
            <p className="text-sm text-gray-500 mt-1 max-w-2xl">
              Consolidated material demand from open production jobs, netted against stock and incoming POs.
              Blue = purchase from vendors · Purple = manufacture in-house.
            </p>
            {lastUpdated && (
              <p className="text-[11px] text-gray-400 mt-2 flex items-center gap-1.5">
                {liveRefresh && <Radio className="w-3 h-3 text-green-500 animate-pulse" />}
                Last updated {lastUpdated.toLocaleTimeString()} · auto-refresh every 60s
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label
              data-tutorial="pp-batch-window"
              className="inline-flex items-center gap-2 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-full pl-3 pr-2 py-1.5"
            >
              Batch window
              <select
                value={batchWindowDays}
                onChange={(e) => setBatchWindowDays(Number(e.target.value))}
                className="text-sm font-semibold text-gray-900 bg-transparent border-0 focus:ring-0 pr-6 cursor-pointer"
              >
                {BATCH_WINDOW_OPTIONS.map((opt) => (
                  <option key={opt.days} value={opt.days}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <FormTourButton onClick={handleStartTour} />
            <label className="inline-flex items-center gap-2 text-xs text-gray-600 mr-2">
              <input
                type="checkbox"
                checked={liveRefresh}
                onChange={(e) => setLiveRefresh(e.target.checked)}
                className="rounded border-gray-300"
              />
              Live
            </label>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {showGuide && agentSummary ? (
          <PlanningAgentGuide summary={agentSummary} onDismiss={() => setShowGuide(false)} />
        ) : (
          <div data-tutorial="pp-agent" className="sr-only" aria-hidden>
            Planning agent
          </div>
        )}

        <PlanningTypeLegend />

        <PlanningStatsGrid stats={stats} />

        {loading && demandLines.length === 0 ? (
          <div className="text-gray-600 py-12 text-center">Computing demand aggregation…</div>
        ) : error ? (
          <div className="bg-red-50 text-red-700 p-4 rounded-xl border border-red-100">{error}</div>
        ) : demandLines.length === 0 ? (
          <div className="bg-white p-10 text-center rounded-2xl border border-gray-100 text-gray-500 space-y-3">
            <p>No purchasable material demand from open production jobs.</p>
            <p className="text-sm text-gray-400 max-w-lg mx-auto">
              Create Active Production jobs with BOMs (Buy Only / Make Only components). Run{" "}
              <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">node scripts/seed-purchase-planning-demo.js</code>{" "}
              in the backend folder to inspect your database readiness.
            </p>
          </div>
        ) : (
          <>
            <div data-tutorial="pp-filters" className="flex flex-wrap gap-2">
              {FILTER_TABS.map((tab) => {
                const count =
                  tab.id === "all"
                    ? demandLines.length
                    : applyFilter(demandLines, tab.id).length;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-tutorial={tab.id === "batchable" ? "pp-batchable" : undefined}
                    onClick={() => {
                      setFilter(tab.id);
                      setSelectedItemId(null);
                    }}
                    className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                      filter === tab.id
                        ? "bg-[#A00000] text-white"
                        : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {tab.label}
                    <span className="ml-1.5 opacity-70">({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-6 min-h-0 items-start">
              <div
                data-tutorial="pp-table"
                className="flex-1 min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
              >
                {filteredLines.length === 0 ? (
                  <p className="p-8 text-center text-gray-500 text-sm">No items match this filter.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-100">
                      <thead className="bg-gray-50">
                        <tr>
                          {[
                            "Material",
                            "Total Required",
                            "On Hand",
                            "Incoming",
                            "Net Required",
                            "Sales Orders",
                            "Action",
                          ].map((h) => (
                            <th
                              key={h}
                              className="px-4 py-3 text-left text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredLines.map((line) => (
                          <PlanningRow
                            key={line.itemId}
                            line={line}
                            selected={selectedItemId === line.itemId}
                            onSelect={() =>
                              setSelectedItemId((prev) => (prev === line.itemId ? null : line.itemId))
                            }
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedLine ? (
                <PlanningDetailPanel
                  line={selectedLine}
                  onClose={() => setSelectedItemId(null)}
                  onPrev={filteredLines.length > 1 ? () => navigateItem(-1) : undefined}
                  onNext={filteredLines.length > 1 ? () => navigateItem(1) : undefined}
                  positionLabel={`${selectedIndex + 1} of ${filteredLines.length}`}
                />
              ) : (
                <div data-tutorial="pp-detail" className="sr-only" aria-hidden>
                  Detail panel
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};
