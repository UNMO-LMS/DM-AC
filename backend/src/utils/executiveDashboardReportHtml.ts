import { PdfTemplate } from "../entity/PdfTemplate";
import type { ExecutiveDashboardAggregation } from "../services/executiveDashboardReport.service";
import type { DashboardMonthlyPoint } from "../services/dashboardReportData.service";
import { periodDayCount } from "../services/salesOrderReportDateRange";

const PRIMARY = "#BF0B1B";
const PRIMARY_LIGHT = "#E8A0A6";

const escapeHtml = (text: string): string => {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

export const formatGbp = (value: number): string =>
  `£${value.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const formatGbpFull = (value: number): string =>
  `£${value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function niceAxisMax(n: number): number {
  if (n <= 0) return 100;
  const exp = Math.pow(10, Math.floor(Math.log10(n)));
  const f = n / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nice * exp;
}

type ChartSeries = { key: keyof DashboardMonthlyPoint; label: string; color: string };

function renderGroupedBarChart(
  points: DashboardMonthlyPoint[],
  series: ChartSeries[],
  fontFamily: string,
  valueLabel: string
): string {
  const w = 700;
  const h = 200;
  const padL = 44;
  const padR = 8;
  const padT = 22;
  const padB = 32;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = niceAxisMax(
    Math.max(
      ...points.flatMap((p) => series.map((s) => Number(p[s.key]) || 0)),
      0
    )
  );
  const n = Math.max(points.length, 1);
  const slot = chartW / n;
  const groupW = Math.min(slot * 0.75, series.length * 10);
  const barW = groupW / series.length;

  const gridLines = [0, 0.5, 1]
    .map((frac) => {
      const y = padT + chartH * (1 - frac);
      const val = maxVal * frac;
      return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#E5E7EB" stroke-width="1"/>
        <text x="${padL - 4}" y="${y + 3}" text-anchor="end" font-size="7" fill="#6B7280" font-family="${fontFamily}">${escapeHtml(formatGbp(val))}</text>`;
    })
    .join("");

  const bars = points
    .map((p, i) => {
      const gx = padL + slot * i + (slot - groupW) / 2;
      const monthLabel = `<text x="${padL + slot * i + slot / 2}" y="${h - 8}" text-anchor="middle" font-size="7" fill="#4B5563" font-family="${fontFamily}">${escapeHtml(p.name)}</text>`;
      const groupBars = series
        .map((s, si) => {
          const val = Number(p[s.key]) || 0;
          const barH = maxVal > 0 ? (val / maxVal) * chartH : 0;
          const x = gx + si * barW;
          const y = padT + chartH - barH;
          return val > 0
            ? `<rect x="${x + 1}" y="${y}" width="${Math.max(barW - 2, 2)}" height="${barH}" fill="${s.color}" rx="1"/>`
            : "";
        })
        .join("");
      return groupBars + monthLabel;
    })
    .join("");

  const legend = series
    .map(
      (s) =>
        `<span class="legend-item"><span class="legend-swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>`
    )
    .join("");

  return `
    <div class="chart-legend">${legend}</div>
    <svg width="100%" viewBox="0 0 ${w} ${h}" class="chart-svg">
      ${gridLines}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="#D1D5DB"/>
      ${bars}
    </svg>
    <div class="chart-caption">${escapeHtml(valueLabel)} — rolling 12 months</div>`;
}

function renderItemsBarChart(points: DashboardMonthlyPoint[], fontFamily: string): string {
  const w = 700;
  const h = 160;
  const padL = 36;
  const padR = 8;
  const padT = 16;
  const padB = 28;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = niceAxisMax(Math.max(...points.map((p) => p.itemsCreated), 0));
  const n = Math.max(points.length, 1);
  const slot = chartW / n;
  const barW = Math.min(18, slot * 0.55);

  const bars = points
    .map((p, i) => {
      const cx = padL + slot * i + slot / 2;
      const barH = maxVal > 0 ? (p.itemsCreated / maxVal) * chartH : 0;
      const y = padT + chartH - barH;
      const fill = p.itemsCreated > 0 ? PRIMARY : "#E5E7EB";
      return `${p.itemsCreated > 0 ? `<rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${barH}" fill="${fill}" rx="2"/>` : ""}
        <text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="7" fill="#4B5563" font-family="${fontFamily}">${escapeHtml(p.name)}</text>`;
    })
    .join("");

  const totalItems = points.reduce((s, p) => s + p.itemsCreated, 0);
  return `
    <svg width="100%" viewBox="0 0 ${w} ${h}" class="chart-svg">
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="#D1D5DB"/>
      ${bars}
    </svg>
    <div class="chart-caption">${totalItems} new catalog items in the last 12 months</div>`;
}

function renderKpiCards(agg: ExecutiveDashboardAggregation): string {
  const k = agg.snapshot.kpis;
  const items = [
    { label: "Customers", value: String(k.totalCustomers), delta: k.deltas.customers },
    { label: "Quotations", value: String(k.totalQuotations), delta: k.deltas.quotations },
    { label: "Sales orders", value: String(k.totalSalesOrders), delta: k.deltas.salesOrders },
    { label: "Purchase orders", value: String(k.totalPurchaseOrders), delta: k.deltas.purchaseOrders },
    { label: "Open jobs", value: String(k.activeJobs), delta: k.deltas.jobs },
    { label: "Inventory value", value: formatGbpFull(k.inventoryValue), delta: k.deltas.inventory },
  ];
  return `<div class="kpi-grid">${items
    .map(
      (it) => `
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(it.label)}</div>
      <div class="kpi-card-value">${escapeHtml(it.value)}</div>
      <span class="kpi-badge kpi-badge--neutral">${escapeHtml(it.delta)} cumulative</span>
    </div>`
    )
    .join("")}</div>`;
}

const ICON_BAR_CHART = `<svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff"><path d="M3 13h4v8H3v-8zm7-10h4v18h-4V3zm7 6h4v12h-4V9z"/></svg>`;
const ICON_CALENDAR = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;

function renderSalesVsProductionPanel(agg: ExecutiveDashboardAggregation, primary: string): string {
  const comp = agg.salesVsProduction;
  const ratioNum = parseFloat(comp.coverageRatioPct) || 0;
  const ratioColor = ratioNum >= 90 ? "#059669" : ratioNum >= 60 ? "#D97706" : primary;
  const ratioBg = ratioNum >= 90 ? "#ECFDF5" : ratioNum >= 60 ? "#FFFBEB" : "#FEF2F2";

  return `
  <div class="summary-panel comparison-panel">
    <div class="summary-panel-title">Sales demand vs. production output (${escapeHtml(agg.periodLabel)})</div>
    <div class="comparison-grid">
      <div class="comparison-card comparison-card--sales">
        <div class="comparison-header">
          <span class="comparison-pill comparison-pill--sales">Sales Demand</span>
          <span class="comparison-delta">${escapeHtml(comp.salesValueChange)}</span>
        </div>
        <div class="comparison-val">${escapeHtml(formatGbpFull(comp.salesTotalValue))}</div>
        <div class="comparison-stat-line"><strong>${comp.salesOrdersCount}</strong> sales orders in period</div>
        <div class="comparison-subline">${comp.salesCompletedCount} completed · ${comp.salesDraftCount} draft</div>
      </div>

      <div class="comparison-vs">
        <span class="vs-badge">VS</span>
      </div>

      <div class="comparison-card comparison-card--prod">
        <div class="comparison-header">
          <span class="comparison-pill comparison-pill--prod">Production Output</span>
          <span class="comparison-delta">${escapeHtml(comp.jobsValueChange)}</span>
        </div>
        <div class="comparison-val">${escapeHtml(formatGbpFull(comp.jobsTotalValue))}</div>
        <div class="comparison-stat-line"><strong>${comp.jobsCount}</strong> production jobs in period</div>
        <div class="comparison-subline">${comp.jobsCompletedCount} completed · ${comp.jobsInProgressCount} in progress</div>
      </div>

      <div class="comparison-card comparison-card--coverage" style="border-left: 3px solid ${ratioColor};">
        <div class="comparison-header">
          <span class="comparison-pill" style="background:${ratioBg}; color:${ratioColor};">Coverage Ratio</span>
        </div>
        <div class="comparison-val" style="color: ${ratioColor};">${escapeHtml(comp.coverageRatioPct)}</div>
        <div class="comparison-stat-line">Production / Sales Value</div>
        <div class="comparison-subline" style="color:${ratioColor}; font-weight: 600;">${escapeHtml(comp.fulfillmentStatus)}</div>
      </div>
    </div>
  </div>`;
}

export function generateExecutiveDashboardReportHTML(
  agg: ExecutiveDashboardAggregation,
  opts: {
    generatedAt: string;
    template?: Partial<PdfTemplate>;
    startDate: string;
    endDate: string;
  }
): string {
  const fontFamily = opts.template?.fontFamily || '"Inter", Arial, sans-serif';
  const primary = opts.template?.primaryColor || PRIMARY;
  const days = periodDayCount(opts.startDate, opts.endDate);
  const daysLabel = days === 1 ? "1 Day" : `${days} Days`;

  const moduleRows = agg.modules
    .map(
      (m) => `
    <tr>
      <td class="col-module">${escapeHtml(m.label)}</td>
      <td class="num">${m.count}</td>
      <td class="num">${formatGbpFull(m.totalValue)}</td>
      <td class="highlight">${escapeHtml(m.highlight)}</td>
      <td class="delta">${escapeHtml(m.countChange)}</td>
      <td class="delta">${escapeHtml(m.valueChange)}</td>
    </tr>`
    )
    .join("");

  const pending = agg.snapshot.pending;
  const pendingRows = [
    { label: "Pending quotations", value: pending.quotations },
    { label: "Pending RFQs", value: pending.rfqs },
    { label: "Pending POs", value: pending.pos },
    { label: "Pending sales orders", value: pending.so },
    { label: "Low stock items", value: pending.lowStock },
    { label: "Overdue production jobs", value: pending.overdueJobs },
  ]
    .map((p) => `<tr><td>${escapeHtml(p.label)}</td><td class="num">${p.value}</td></tr>`)
    .join("");

  const prodMax = Math.max(1, ...agg.snapshot.productionReviewRows.map((r) => r.value));
  const prodBars = agg.snapshot.productionReviewRows
    .filter((r) => r.value > 0)
    .map((r) => {
      const pct = Math.round((r.value / prodMax) * 100);
      return `<div class="po-row"><span class="po-label">${escapeHtml(r.label)}</span><span class="po-val">${r.value}</span>
        <div class="po-track"><div class="po-fill" style="width:${pct}%; background:#7C3AED;"></div></div></div>`;
    })
    .join("");

  const poMax = Math.max(1, ...agg.snapshot.poReviewRows.map((r) => r.value));
  const poBars = agg.snapshot.poReviewRows
    .filter((r) => r.value > 0)
    .map((r) => {
      const pct = Math.round((r.value / poMax) * 100);
      return `<div class="po-row"><span class="po-label">${escapeHtml(r.label)}</span><span class="po-val">${r.value}</span>
        <div class="po-track"><div class="po-fill" style="width:${pct}%"></div></div></div>`;
    })
    .join("");

  const salesProductionChart = renderGroupedBarChart(
    agg.monthly,
    [
      { key: "sales", label: "Sales Orders", color: primary },
      { key: "production", label: "Production Output", color: "#7C3AED" },
    ],
    fontFamily,
    "Sales order value vs production output value"
  );

  const salesQuotedChart = renderGroupedBarChart(
    agg.monthly,
    [
      { key: "sales", label: "Sales Orders", color: primary },
      { key: "quoted", label: "Quoted Pipeline", color: "#2563EB" },
    ],
    fontFamily,
    "Sales order value vs quoted pipeline"
  );

  const businessChart = renderGroupedBarChart(
    agg.monthly,
    [
      { key: "sales", label: "Sales", color: "#059669" },
      { key: "production", label: "Production", color: "#7C3AED" },
      { key: "purchase", label: "Purchases", color: primary },
      { key: "quoted", label: "Quoted", color: "#F59E0B" },
    ],
    fontFamily,
    "Monthly business overview (Sales, Production, Purchasing, Quoting)"
  );

  const itemsChart = renderItemsBarChart(agg.monthly, fontFamily);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4 portrait; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0 42px 6mm;
      font-family: ${fontFamily};
      font-size: 10px;
      color: #111827;
      background: #fff;
      -webkit-print-color-adjust: exact;
    }
    .report-hero {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
      break-inside: avoid;
    }
    .report-hero-left { display: flex; gap: 10px; align-items: center; }
    .report-icon {
      width: 34px; height: 34px; border-radius: 8px;
      display: flex; align-items: center; justify-content: center;
      background: ${primary};
    }
    .report-hero-title { margin: 0 0 3px; font-size: 14px; font-weight: 800; }
    .report-hero-meta { font-size: 8px; color: #6B7280; }
    .report-period-pill {
      display: flex; align-items: center; gap: 6px;
      border: 1px solid #E5E7EB; border-radius: 999px;
      padding: 5px 9px; font-size: 8px; font-weight: 600;
    }
    .period-days-badge {
      font-size: 7px; font-weight: 700; padding: 2px 5px; border-radius: 999px;
      background: #FEE2E2; color: ${primary};
    }
    .summary-panel {
      border: 1px solid #E5E7EB; border-radius: 8px;
      padding: 10px 12px; margin-bottom: 12px; background: #FAFAFA;
      break-inside: avoid;
    }
    .summary-panel-title {
      font-size: 8px; font-weight: 700; color: #9CA3AF;
      text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 6px;
    }
    .pipeline-value { font-size: 17px; font-weight: 800; }
    .pipeline-meta { font-size: 8px; color: #6B7280; margin-top: 4px; }
    .kpi-grid { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 4px; }
    .kpi-card {
      flex: 1 1 30%; min-width: 0;
      background: #fff; border: 1px solid #E5E7EB; border-radius: 8px;
      padding: 6px 6px 7px;
    }
    .kpi-label {
      font-size: 6.5px; color: #9CA3AF; text-transform: uppercase;
      font-weight: 700; letter-spacing: 0.06em;
    }
    .kpi-card-value { font-size: 11px; font-weight: 800; margin: 3px 0 5px; }
    .kpi-badge {
      display: inline-block; font-size: 6px; font-weight: 600;
      padding: 2px 4px; border-radius: 999px; background: #F3F4F6; color: #4B5563;
    }
    .comparison-panel {
      background: #FAFAFA;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .comparison-grid {
      display: flex;
      gap: 8px;
      align-items: stretch;
    }
    .comparison-card {
      flex: 1;
      min-width: 0;
      background: #fff;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 8px 10px;
    }
    .comparison-card--sales { border-top: 3px solid ${primary}; }
    .comparison-card--prod { border-top: 3px solid #7C3AED; }
    .comparison-vs {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 4px;
    }
    .vs-badge {
      font-size: 8px;
      font-weight: 800;
      color: #9CA3AF;
      background: #E5E7EB;
      padding: 3px 6px;
      border-radius: 999px;
    }
    .comparison-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }
    .comparison-pill {
      font-size: 6.5px;
      font-weight: 700;
      padding: 2px 5px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .comparison-pill--sales { background: #FEE2E2; color: #DC2626; }
    .comparison-pill--prod { background: #EDE9FE; color: #7C3AED; }
    .comparison-delta { font-size: 7px; color: #6B7280; }
    .comparison-val { font-size: 13px; font-weight: 800; margin: 2px 0 4px; }
    .comparison-stat-line { font-size: 7.5px; color: #374151; }
    .comparison-subline { font-size: 6.5px; color: #6B7280; margin-top: 2px; }
    .prod-alert-callout {
      margin-top: 6px;
      padding: 6px 8px;
      background: #FEF2F2;
      border-left: 3px solid #DC2626;
      border-radius: 4px;
      font-size: 7.5px;
      font-weight: 600;
      color: #991B1B;
    }
    .section { margin-bottom: 14px; break-inside: avoid; page-break-inside: avoid; }
    .section-title {
      font-size: 10px; font-weight: 800; color: ${PRIMARY};
      text-transform: uppercase; letter-spacing: 0.04em;
      margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1px solid #E5E7EB;
    }
    .chart-block {
      border: 1px solid #E5E7EB; border-radius: 8px;
      padding: 8px 8px 6px; background: #fff;
    }
    .chart-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; font-size: 7px; }
    .legend-item { display: inline-flex; align-items: center; gap: 4px; }
    .legend-swatch { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
    .chart-svg { display: block; max-width: 100%; }
    .chart-caption { font-size: 7.5px; color: #6B7280; margin-top: 4px; }
    .two-col { display: flex; gap: 10px; align-items: stretch; }
    .two-col > * { flex: 1; min-width: 0; }
    .table-panel {
      border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden; background: #fff;
    }
    table.data-table { width: 100%; border-collapse: collapse; font-size: 8px; }
    table.data-table th {
      background: ${PRIMARY}; color: #fff; font-weight: 700;
      text-align: left; padding: 5px 7px;
    }
    table.data-table td { padding: 5px 7px; border-bottom: 1px solid #E5E7EB; }
    table.data-table .num { text-align: right; }
    .col-module { font-weight: 700; }
    .highlight { color: #4B5563; font-size: 7.5px; }
    .delta { font-size: 7px; color: #6B7280; text-align: right; }
    .inventory-callout {
      margin-top: 8px; padding: 8px 10px; background: #EFF6FF;
      border-left: 3px solid #2563EB; border-radius: 4px;
      font-size: 9px; font-weight: 600;
    }
    .po-row { margin-bottom: 6px; font-size: 8px; }
    .po-label { color: #4B5563; }
    .po-val { float: right; font-weight: 700; }
    .po-track { height: 4px; background: #E5E7EB; border-radius: 2px; margin-top: 3px; clear: both; }
    .po-fill { height: 100%; background: ${PRIMARY}; border-radius: 2px; }
  </style>
</head>
<body>
  <div class="report-hero">
    <div class="report-hero-left">
      <div class="report-icon">${ICON_BAR_CHART}</div>
      <div>
        <h1 class="report-hero-title">Executive dashboard</h1>
        <div class="report-hero-meta">Generated on ${escapeHtml(opts.generatedAt)} (Europe/London)</div>
      </div>
    </div>
    <div class="report-period-pill">
      ${ICON_CALENDAR}
      <span>${escapeHtml(agg.periodLabel)}</span>
      <span class="period-days-badge">${escapeHtml(daysLabel)}</span>
    </div>
  </div>

  <div class="summary-panel">
    <div class="summary-panel-title">Portfolio overview</div>
    ${renderKpiCards(agg)}
  </div>

  <div class="summary-panel">
    <div class="summary-panel-title">Month-to-date pipeline (quotations · sales · PO · jobs)</div>
    <div class="pipeline-value">${formatGbpFull(agg.pipelineValue)}</div>
    <div class="pipeline-meta">${escapeHtml(agg.pipelineChange)}</div>
  </div>

  ${renderSalesVsProductionPanel(agg, primary)}

  <div class="section">
    <div class="section-title">Sales demand vs. production output</div>
    <div class="chart-block">${salesProductionChart}</div>
  </div>

  <div class="section">
    <div class="section-title">Sales revenue vs. quoted pipeline</div>
    <div class="chart-block">${salesQuotedChart}</div>
  </div>

  <div class="section">
    <div class="section-title">Monthly business overview</div>
    <div class="chart-block">${businessChart}</div>
  </div>

  <div class="section two-col">
    <div>
      <div class="section-title">Production job status (all time)</div>
      <div class="chart-block">${prodBars || "<span class='chart-caption'>No production jobs</span>"}</div>
      ${agg.snapshot.pending.overdueJobs > 0 ? `<div class="prod-alert-callout">⚠️ ${agg.snapshot.pending.overdueJobs} production jobs are currently overdue past their target date</div>` : ""}
    </div>
    <div>
      <div class="section-title">PO status (all time)</div>
      <div class="chart-block">${poBars || "<span class='chart-caption'>No purchase orders</span>"}</div>
    </div>
  </div>

  <div class="section two-col">
    <div>
      <div class="section-title">Catalog — items created</div>
      <div class="chart-block">${itemsChart}</div>
      <div class="inventory-callout">Current inventory value: ${formatGbpFull(agg.snapshot.kpis.inventoryValue)} (on-hand × unit price)</div>
    </div>
    <div>
      <div class="section-title">Attention required</div>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Item</th><th class="num">Count</th></tr></thead>
          <tbody>${pendingRows}</tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Operations in period</div>
    <div class="table-panel">
      <table class="data-table">
        <thead>
          <tr>
            <th>Area</th><th class="num">Created</th><th class="num">Value</th>
            <th>Status mix</th><th class="num">Count Δ</th><th class="num">Value Δ</th>
          </tr>
        </thead>
        <tbody>${moduleRows}</tbody>
      </table>
    </div>
  </div>
</body>
</html>`;
}
