# change4.ps1 - Purchase Planning: items page jaisa table + side se khulne wala responsive panel
# Sirf frontend. Backup nahi banta. change2.ps1 ke baad chalayein.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change4.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend\src'
$dir = Join-Path $src 'components\purchase-planning'
$pagePath = Join-Path $src 'pages\purchasePlanning\PurchasePlanning.tsx'
$skelPath = Join-Path $dir 'PlanningSkeleton.tsx'
$panelPath = Join-Path $dir 'PlanningDetailPanel.tsx'
if (Test-Path (Join-Path $dir 'PlanningTable.tsx')) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }
if (-not (Test-Path $skelPath)) { throw 'PlanningSkeleton.tsx nahi mila. Pehle change2.ps1 chalayein, aur script Code2 folder mein rakhein.' }

$utf8 = New-Object System.Text.UTF8Encoding($false)
function LF([string]$s) { $s.Replace("`r`n", "`n") }
function Hash([string]$s) {
  $sha = [Security.Cryptography.SHA256]::Create()
  -join ($sha.ComputeHash($utf8.GetBytes($s)) | ForEach-Object { $_.ToString('x2') })
}
$errors = @()
$pageRaw = [IO.File]::ReadAllText($pagePath)
$panelRaw = [IO.File]::ReadAllText($panelPath)
if ((Hash (LF $pageRaw)) -ne '53eec3b81bcb287f2432fc93010a1c7cc38a0b47c60f4c90990f6fa14c1a8712') { $errors += 'PurchasePlanning.tsx GitHub wale code se mukhtalif hai' }
if ((Hash (LF ([IO.File]::ReadAllText($skelPath)))) -ne 'e185c60914d7a578323c4c3e10bc0858bfbd3b297214583a0b0ed14dfe38ef40') { $errors += 'PlanningSkeleton.tsx GitHub wale code se mukhtalif hai' }
$oldCls = 'className="w-full lg:w-[420px] max-w-full shrink-0 bg-white rounded-[24px] border border-gray-200 lg:min-h-[calc(100vh-220px)] lg:max-h-[calc(100vh-220px)] flex flex-col shadow-lg"'
$newCls = 'className="pp-panel w-[420px] max-w-full shrink-0 bg-white border-l border-[#E8E8E8] rounded-r-[10px] flex flex-col min-h-0 overflow-hidden"'
if (-not $panelRaw.Contains($oldCls)) { $errors += 'PlanningDetailPanel.tsx ka code match nahi hua' }
if ($errors.Count) {
  Write-Host 'Koi file change nahi hui:' -ForegroundColor Red
  $errors | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}

$page = @'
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

/** Presets for large / monthly order cycles __U2014__ up to 6 months. */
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
      meta: `__U00A3__${Math.round(stats.totalNetValue).toLocaleString("en-GB")}`,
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
              {lastUpdated ? ` __U00B7__ ${lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}
              {liveRefresh ? " __U00B7__ 60s" : ""}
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
            summary={agentSummary}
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
          <PlanningKpiCards cards={kpiCards} activeId={filter} onSelect={selectFilter} />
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
          </>
        )}
        </div>
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};
'@

$table = @'
import type { MouseEvent, ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { DataTable, type ColumnDef } from "../ui/DataTable";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { SalesOrderCountBadge } from "./SalesOrderCountBadge";
import { ProcurementBadge } from "./PlanningTypeLegend";
import { getItemPreviewSource } from "../../lib/itemDetailUtils";
import { resolveItemSecondaryDescription } from "../../lib/catalogItemDisplay";
import { openPlanningPurchaseOrderDraft } from "../../lib/planningPurchaseOrderDraft";
import { exportToCsv } from "../../lib/exportCsv";
import type { DemandLine } from "../../types/purchasePlanning.types";
import "./planningTable.css";

type Row = DemandLine & { id: number };

const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const soCount = (line: DemandLine) => new Set(line.linkedSalesOrders.map((o) => o.soId)).size;
// Row click se panel khulta hai, is liye buttons ka click yahin rok do
const stop = (e: MouseEvent) => e.stopPropagation();
const muted = (n: number, extra = "") => <span className={n > 0 ? extra : "text-gray-400"}>{qty(n)}</span>;

const PILL = "inline-flex h-6 items-center justify-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold";

function actionCell(line: Row): ReactNode {
  if (line.netRequiredQty <= 0) return <span className={`${PILL} border border-[#86EFAC] bg-[#F0FDF4] text-[#16A34A]`}>Covered</span>;
  if (line.procurementAction === "manufacture")
    return <span className={`${PILL} border border-purple-100 bg-purple-50 text-purple-700`}>Plan production</span>;
  const orders = soCount(line);
  return (
    <button
      type="button"
      onClick={() => openPlanningPurchaseOrderDraft(line)}
      className={`${PILL} cursor-pointer bg-[#A90000] text-white transition-colors hover:bg-[#850000]`}
    >
      {line.isBatchable ? `Batch ${orders} ${orders === 1 ? "order" : "orders"}` : "Create PO"}
    </button>
  );
}

const material: ColumnDef<Row> = {
  header: "Material",
  className: "pp-c-name",
  truncateCell: false,
  sortValue: (l) => l.itemName,
  cell: (line) => {
    const preview = getItemPreviewSource({ itemImage: line.itemImage });
    const description =
      line.itemSubtitle?.trim() ||
      resolveItemSecondaryDescription({ itemName: line.itemName, itemSubtitle: line.itemSubtitle });
    return (
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0">
          <div className="font-semibold break-words">{line.itemName}</div>
          {description ? <div className="text-xs text-gray-500 line-clamp-1">{description}</div> : null}
          {line.needsManualReview ? (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#B45309]">
              <AlertTriangle className="h-3 w-3" />
              Manual review
            </span>
          ) : null}
        </div>
        <div className="fp-thumb flex shrink-0 items-center justify-center overflow-hidden border">
          {preview ? (
            <AttachmentPreview
              path={preview}
              name={line.itemName}
              className="h-full w-full justify-center"
              thumbnailClassName="h-8 w-12 object-contain"
              showName={false}
              showHoverPreview
              compact
            />
          ) : (
            <span className="text-[10px] font-bold uppercase text-gray-400">Img</span>
          )}
        </div>
      </div>
    );
  },
};

const type: ColumnDef<Row> = {
  header: "Type",
  className: "pp-c-type",
  truncateCell: false,
  cell: (l) => <ProcurementBadge action={l.procurementAction} itemType={l.itemType} />,
};
const total: ColumnDef<Row> = { header: "Total Required", sortValue: (l) => l.totalRequiredQty, cell: (l) => qty(l.totalRequiredQty) };
const onHand: ColumnDef<Row> = { header: "On Hand", sortValue: (l) => l.onHandQty, cell: (l) => muted(l.onHandQty) };
const incoming: ColumnDef<Row> = {
  header: "Incoming",
  sortValue: (l) => l.incomingQty,
  cell: (l) => muted(l.incomingQty, "font-semibold text-[#2563EB]"),
};
const net: ColumnDef<Row> = {
  header: "Net Required",
  sortValue: (l) => l.netRequiredQty,
  cell: (l) => muted(l.netRequiredQty, "font-bold text-[#B00000]"),
};
const orders: ColumnDef<Row> = {
  header: "Sales Orders",
  truncateCell: false,
  sortValue: soCount,
  cell: (l) =>
    soCount(l) > 0 ? (
      <div className="w-fit" onClick={stop}>
        <SalesOrderCountBadge count={soCount(l)} orders={l.linkedSalesOrders} />
      </div>
    ) : (
      <span className="text-gray-400">-</span>
    ),
};
const action: ColumnDef<Row> = {
  header: "Action",
  className: "pp-c-action",
  truncateCell: false,
  cell: (l) => (
    <div className="w-fit" onClick={stop}>
      {actionCell(l)}
    </div>
  ),
};

const ALL_COLUMNS = [material, type, total, onHand, incoming, net, orders, action];
// Panel khula ho to sirf zaroori columns, baaki detail panel mein hain
const SPLIT_COLUMNS = [material, net, orders, action];

export function PlanningTable({
  lines,
  selectedId,
  onRowClick,
}: {
  lines: DemandLine[];
  selectedId: number | null;
  onRowClick: (itemId: number) => void;
}) {
  const split = selectedId != null;
  const rows: Row[] = lines.map((line) => ({ ...line, id: line.itemId }));

  return (
    <DataTable<Row>
      visualVariant="catalog-v2"
      compactToolbar={split}
      connectedDetailPanel={split}
      catalogSplitEmbedded
      boxedPagination
      tableLayout="fixed"
      selectable={false}
      title="Materials"
      description={`${rows.length} entries`}
      data={rows}
      columns={split ? SPLIT_COLUMNS : ALL_COLUMNS}
      onRowClick={(row) => onRowClick(row.id)}
      activeRowId={selectedId}
      searchPlaceholder="Search material, SKU, or spec..."
      searchPredicate={(l, term) =>
        `${l.itemName} ${l.itemSubtitle ?? ""} ${l.itemType ?? ""}`.toLowerCase().includes(term.trim().toLowerCase())
      }
      filterOptions={[
        { label: "All Statuses", value: "all" },
        { label: "Needs action", value: "action" },
        { label: "Covered", value: "covered" },
      ]}
      filterPredicate={(l, value) => (value === "action" ? l.netRequiredQty > 0 : l.netRequiredQty <= 0)}
      sortOptions={[
        { label: "Net Required High-Low", value: "recent" },
        { label: "Net Required Low-High", value: "net_asc" },
        { label: "Material A-Z", value: "name" },
      ]}
      sortPredicate={(a, b, value) =>
        value === "name"
          ? a.itemName.localeCompare(b.itemName)
          : (value === "net_asc" ? -1 : 1) * (b.netRequiredQty - a.netRequiredQty)
      }
      disableCsvDatePrompt
      onExport={(data) =>
        exportToCsv(`purchase-planning-${new Date().toISOString().slice(0, 10)}`, data, [
          { header: "Material", value: (l) => l.itemName },
          { header: "Total Required", value: (l) => qty(l.totalRequiredQty) },
          { header: "On Hand", value: (l) => qty(l.onHandQty) },
          { header: "Incoming", value: (l) => qty(l.incomingQty) },
          { header: "Net Required", value: (l) => qty(l.netRequiredQty) },
        ])
      }
    />
  );
}
'@

$css = @'
/* Purchase Planning: items page ka table style, columns apne */
.items-fp.pp-fp { background: transparent; }
.items-fp.pp-fp > div { padding: 0; }
.items-fp.pp-fp .fp-list th:nth-child(n) { width: auto !important; }
.items-fp.pp-fp .fp-list th.pp-c-name { width: 30% !important; }
.items-fp.pp-fp .fp-list th.pp-c-type { width: 15% !important; }
.items-fp.pp-fp .fp-list th.pp-c-action { width: 13% !important; }
.items-fp.pp-fp .fp-split table { min-width: 960px; }
.items-fp.pp-fp .fp-split.pp-split table { min-width: 520px; }
.items-fp.pp-fp .pp-split th.pp-c-name { width: 42% !important; }
.items-fp.pp-fp .pp-split th.pp-c-action { width: 24% !important; }
.items-fp.pp-fp .fp-list td.pp-c-name > div { justify-content: space-between; }
.items-fp.pp-fp .fp-list td:last-child svg { transform: none; width: 14px; height: 14px; }
.items-fp.pp-fp .fp-list td:last-child button:hover { background: #850000; border-radius: 999px; }
.items-fp.pp-fp .pp-panel h3 { font-size: 13px !important; }
@media (min-width: 1280px) {
  .items-fp.pp-fp .pp-panel { position: sticky; top: 12px; align-self: flex-start; max-height: calc(100vh - 24px); }
}
.items-fp .fp-panel-opening > .pp-panel { animation: panelIn 320ms var(--ui-ease) backwards; }
.items-fp .fp-panel-closing > .pp-panel { animation: panelOut 240ms ease-in forwards; pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .items-fp .fp-split > .pp-panel { animation-duration: 1ms; }
}
'@

$skeleton = @'
const bar = (cls: string) => <span className={`ui-shimmer block rounded-md ${cls}`} />;

const CARDS = [
  "bg-[#F9E9E9]",
  "bg-[#EFF6FF]",
  "bg-[#F5F3FF]",
  "bg-[#FEF2F2]",
  "bg-[#FFFBEB]",
];

/** KPI cards jaisi shakal wala shimmer. */
export function PlanningKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-5 gap-2" aria-hidden>
      {CARDS.map((tone) => (
        <div key={tone} className={`flex items-start justify-between gap-2 min-h-[66px] rounded-[9px] px-3 py-2 ${tone}`}>
          <div className="space-y-2.5 pt-0.5">
            {bar("h-2.5 w-24")}
            {bar("h-5 w-9")}
          </div>
          {bar("h-2.5 w-14 mt-0.5")}
        </div>
      ))}
    </div>
  );
}

/** Tabs, toolbar, table aur pagination ki jagah same layout ka shimmer. */
export function PlanningTableSkeleton() {
  const columns = "grid grid-cols-[30%_15%_9%_8%_8%_9%_8%_13%] items-center";
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading purchase planning">
      <div className="flex w-fit max-w-full gap-1 overflow-hidden rounded-xl bg-[#EEEEF1] p-1">
        {["w-16", "w-24", "w-28", "w-24", "w-24"].map((w, i) => (
          <span key={i} className={`ui-shimmer block h-8 rounded-lg ${w}`} />
        ))}
      </div>
      <div className="overflow-x-auto rounded-[10px] border border-[#E8E8E8] bg-white">
        <div className="min-w-[960px]">
          <div className="flex items-center gap-1.5 px-3 py-2.5">
            {bar("h-[34px] flex-1")}
            {bar("h-[34px] w-16")}
            {bar("h-[34px] w-20")}
            {bar("h-[34px] w-16")}
          </div>
          <div className={`${columns} h-[33px] border-y border-[#E7E9EB]`}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="px-2">{bar("h-2.5 w-14")}</div>
            ))}
          </div>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <div key={row} className={`${columns} h-[58px] border-b border-[#E7E8EA]`}>
              <div className="flex items-center justify-between gap-3 px-2">
                <div className="space-y-2">
                  {bar(row % 2 ? "h-3 w-36" : "h-3 w-48")}
                  {bar("h-2.5 w-28")}
                </div>
                {bar("h-[35px] w-[58px] shrink-0")}
              </div>
              <div className="px-2">{bar("h-5 w-28")}</div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="px-2">{bar("h-3 w-8")}</div>
              ))}
              <div className="px-2">{bar("h-6 w-12 !rounded-full")}</div>
              <div className="px-2">{bar("h-6 w-24 !rounded-full")}</div>
            </div>
          ))}
          <div className="flex items-center justify-between px-4 py-3">
            {bar("h-3 w-40")}
            {bar("h-8 w-48")}
          </div>
        </div>
      </div>
    </div>
  );
}
'@

$win = $pageRaw.Contains("`r`n")
function Save([string]$path, [string]$t) {
  $t = (LF $t).TrimEnd("`n") + "`n"
  $t = $t.Replace('__U00A3__', [string][char]0x00A3)
  $t = $t.Replace('__U00B7__', [string][char]0x00B7)
  $t = $t.Replace('__U2014__', [string][char]0x2014)
  if ($win) { $t = $t.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $t, $utf8)
  Write-Host "Saved: $path"
}
Save $pagePath $page
Save (Join-Path $dir 'PlanningTable.tsx') $table
Save (Join-Path $dir 'planningTable.css') $css
Save $skelPath $skeleton
[IO.File]::WriteAllText($panelPath, $panelRaw.Replace($oldCls, $newCls), $utf8)
Write-Host "Saved: $panelPath"
Write-Host 'Done. Browser mein Ctrl+F5 karein.' -ForegroundColor Green