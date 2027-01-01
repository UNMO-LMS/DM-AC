import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CircleHelp, Compass, RefreshCw } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { PlanningKpiCards, type PlanningKpi } from "../../components/purchase-planning/PlanningKpiCards";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { purchasePlanningService } from "../../api/purchasePlanningService";
import type { DemandAggregationStats, DemandLine, PlanningFilter } from "../../types/purchasePlanning.types";
import { PlanningTable } from "../../components/purchase-planning/PlanningTable";
import { PlanningDetailPanel } from "../../components/purchase-planning/PlanningDetailPanel";
import { PlanningAgentGuide } from "../../components/purchase-planning/PlanningAgentGuide";
import { PlanningTypeLegend } from "../../components/purchase-planning/PlanningTypeLegend";
import { PlanningFilterTabs } from "../../components/purchase-planning/PlanningFilterTabs";
import { PlanningKpiSkeleton, PlanningTableSkeleton } from "../../components/purchase-planning/PlanningSkeleton";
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

const HEADER_BTN =
  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[12px] font-semibold text-[#424650] hover:bg-gray-50 disabled:opacity-50 cursor-pointer transition-colors";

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
  const [showLegend, setShowLegend] = useState(false);
  const [panelAnim, setPanelAnim] = useState<"opening" | "closing" | null>(null);

  const { startTour } = useFormTutorial(purchasePlanningTutorial);

  const [switching, setSwitching] = useState(false);
  useEffect(() => {
    if (!switching) return;
    const timer = window.setTimeout(() => setSwitching(false), 550);
    return () => window.clearTimeout(timer);
  }, [switching, filter]);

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

  const filteredLines = useMemo(
    () => [...applyFilter(demandLines, filter)].sort((a, b) => b.netRequiredQty - a.netRequiredQty),
    [demandLines, filter]
  );

  // Items page jaisa panel open / close animation
  useEffect(() => {
    if (!panelAnim) return;
    const timer = window.setTimeout(
      () => {
        if (panelAnim === "closing") setSelectedItemId(null);
        setPanelAnim(null);
      },
      panelAnim === "closing" ? 240 : 340
    );
    return () => window.clearTimeout(timer);
  }, [panelAnim]);

  const closePanel = () => setPanelAnim("closing");
  const toggleItem = (id: number) => {
    if (selectedItemId === id) return closePanel();
    setPanelAnim(selectedItemId == null ? "opening" : null);
    setSelectedItemId(id);
  };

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
    setShowLegend(true);
    // Prefer a batchable row so the bulk-buy step has a real example; else first row.
    const batchable = filteredLines.find((l) => l.isBatchable && l.netRequiredQty > 0);
    const pick = batchable ?? filteredLines[0];
    if (pick) setSelectedItemId(pick.itemId);
    // Let the detail panel mount before driver.js queries it.
    window.setTimeout(() => startTour(), 260);
  };

  const selectFilter = (id: PlanningFilter) => {
    if (id !== filter) setSwitching(true);
    setFilter(id);
    setSelectedItemId(null);
  };

  const kpiCards: PlanningKpi[] = [
    { id: "all", tone: "primary", label: "All Materials", count: demandLines.length, meta: `${stats.coveredCount} covered` },
    {
      id: "purchase",
      tone: "purchase",
      label: "Purchase (Buy)",
      count: stats.buyMaterialCount,
      meta: `£${Math.round(stats.totalNetValue).toLocaleString("en-GB")}`,
    },
    { id: "manufacture", tone: "manufacture", label: "Manufacture (Make)", count: stats.makeMaterialCount, meta: "In-house" },
    { id: "shortfall", tone: "action", label: "Need Action", count: stats.shortfallCount, meta: "Net > 0" },
    { id: "batchable", tone: "batch", label: "Batchable", count: stats.batchableCount, meta: `Within ${batchWindowDays}d` },
  ];

  return (
    <DashboardLayout hideHeader>
      <div className="min-h-screen min-w-0 bg-[#F8F9FB] text-[#252833]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
        <TagGatedSection entityType="purchase_planning" sectionKey="purchase_planning_queue">
        <header
          data-tutorial="pp-header"
          className="flex flex-wrap items-center justify-between gap-3 min-h-[52px] px-4 py-1.5 bg-white border-b border-[#E9EBEF]"
        >
          <div className="flex flex-col items-start">
            <h1 className="text-[16px] font-bold leading-5 tracking-[-0.3px]">Purchase Planning</h1>
            <button
              type="button"
              onClick={() => setLiveRefresh((v) => !v)}
              aria-pressed={liveRefresh}
              title={liveRefresh ? "Pause auto-refresh" : "Resume auto-refresh"}
              className={`inline-flex items-center gap-1.5 h-4 px-2 rounded-full text-[10px] font-medium cursor-pointer ${
                liveRefresh ? "bg-[#DCFCE7] text-[#15803D]" : "bg-gray-100 text-gray-500"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${liveRefresh ? "bg-[#16A34A] animate-pulse" : "bg-gray-400"}`} />
              {liveRefresh ? "Live" : "Paused"}
              {lastUpdated ? ` · ${lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}
              {liveRefresh ? " · 60s" : ""}
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label data-tutorial="pp-batch-window" className={HEADER_BTN}>
              <span className="font-medium text-[#737983]">Batch window</span>
              <select
                value={batchWindowDays}
                onChange={(e) => setBatchWindowDays(Number(e.target.value))}
                className="text-[12px] font-semibold text-[#252833] bg-transparent border-0 py-0 pl-1 pr-6 focus:ring-0 cursor-pointer"
              >
                {BATCH_WINDOW_OPTIONS.map((opt) => (
                  <option key={opt.days} value={opt.days}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" aria-expanded={showLegend} aria-controls="pp-how-to-read" onClick={() => setShowLegend((v) => !v)} className={HEADER_BTN}>
              <CircleHelp className="w-3.5 h-3.5 text-[#B91C1C]" />
              How to read
            </button>
            <button type="button" onClick={handleStartTour} className={`${HEADER_BTN} !bg-[#FFF0F0] hover:!bg-[#FFE4E4]`}>
              <Compass className="w-3.5 h-3.5" />
              Take a Tour
            </button>
            <NotificationBellButton className="[&>button]:h-8 [&>button]:w-8" />
            <button type="button" onClick={() => void load()} disabled={loading} className={HEADER_BTN}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </header>

        <div className="px-3 sm:px-5 pt-3 pb-5 space-y-3">
        <PlanningTypeLegend open={showLegend} onClose={() => setShowLegend(false)} />

        {showLegend && showGuide && agentSummary ? (
          <PlanningAgentGuide
            summary={agentSummary.replace(/\s*\u2014\s*/g, "; ")}
            actionCount={stats.shortfallCount}
            onShowAction={() => selectFilter("shortfall")}
            onDismiss={() => setShowGuide(false)}
          />
        ) : (
          <div data-tutorial="pp-agent" className="sr-only" aria-hidden>
            Planning agent
          </div>
        )}

        {loading && demandLines.length === 0 ? (
          <PlanningKpiSkeleton />
        ) : (
          <PlanningKpiCards cards={kpiCards} lines={demandLines} activeId={filter} onSelect={selectFilter} />
        )}

        {loading && demandLines.length === 0 ? (
          <PlanningTableSkeleton />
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
            <div className="flex max-w-full">
              <PlanningFilterTabs
                tabs={FILTER_TABS.map((tab) => ({ ...tab, count: applyFilter(demandLines, tab.id).length }))}
                active={filter}
                onSelect={selectFilter}
              />
            </div>

            {switching ? <PlanningTableSkeleton tabs={false} /> : null}
            <div className={switching ? "hidden" : "space-y-3"}>
            <div className="items-fp pp-fp">
              <div
                data-tutorial="pp-table"
                className={`fp-split flex w-full min-w-0 items-stretch rounded-[10px] border border-[#E8E8E8] bg-white ${
                  selectedLine ? "pp-split" : ""
                } ${panelAnim ? `fp-panel-${panelAnim}` : ""}`}
              >
                <div className="fp-list flex min-w-0 flex-1 flex-col overflow-hidden rounded-[10px]">
                  <PlanningTable
                    lines={filteredLines}
                    selectedId={selectedLine?.itemId ?? null}
                    onRowClick={toggleItem}
                  />
                </div>
                {selectedLine ? (
                  <PlanningDetailPanel
                    key={selectedLine.itemId}
                    line={selectedLine}
                    onClose={closePanel}
                    onPrev={filteredLines.length > 1 ? () => navigateItem(-1) : undefined}
                    onNext={filteredLines.length > 1 ? () => navigateItem(1) : undefined}
                    positionLabel={`${selectedIndex + 1} of ${filteredLines.length}`}
                  />
                ) : null}
              </div>
              {selectedLine ? null : (
                <div data-tutorial="pp-detail" className="sr-only" aria-hidden>
                  Detail panel
                </div>
              )}
            </div>
            <div className="px-1 text-right text-[11px] font-mono text-[#737983]">Window: {batchWindowDays} days</div>
            </div>
          </>
        )}
        </div>
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};
