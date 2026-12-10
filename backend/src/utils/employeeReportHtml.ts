import { PdfTemplate } from "../entity/PdfTemplate";
import type {
  EmployeeReportAggregation,
  TrendPoint,
} from "../services/employeeReportAggregation.service";
import { pctChangeLabel } from "../services/employeeReportAggregation.service";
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

export const formatHours = (value: number): string =>
  `${value.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h`;

function niceAxisMax(n: number): number {
  if (n <= 0) return 100;
  const exp = Math.pow(10, Math.floor(Math.log10(n)));
  const f = n / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function renderDailyValueChart(agg: EmployeeReportAggregation, fontFamily: string): string {
  const points = agg.trend;
  const w = 700;
  const h = 220;
  const padL = 48;
  const padR = 12;
  const padT = 28;
  const padB = 36;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = niceAxisMax(Math.max(...points.map((p) => p.value), 0));
  const peak: TrendPoint = points.reduce(
    (best, p) => (p.value > best.value ? p : best),
    points[0] || { value: 0, dateKey: "", label: "—", count: 0 }
  );
  const n = Math.max(points.length, 1);
  const slot = chartW / n;
  const barW = Math.min(28, slot * 0.55);

  const yTicks = 4;
  const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
    const y = padT + (chartH * i) / yTicks;
    const val = maxVal - (maxVal * i) / yTicks;
      return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#E5E7EB" stroke-width="1"/>
      <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="8" fill="#6B7280" font-family="${fontFamily}">${escapeHtml(formatHours(val))}</text>`;
  }).join("");

  const bars = points
    .map((p, i) => {
      const cx = padL + slot * i + slot / 2;
      const barH = maxVal > 0 ? (p.value / maxVal) * chartH : 0;
      const y = padT + chartH - barH;
      const fill = p.dateKey === peak.dateKey && p.value > 0 ? PRIMARY : PRIMARY_LIGHT;
      const valueLabel =
        p.value > 0
          ? `<text x="${cx}" y="${y - 4}" text-anchor="middle" font-size="7.5" fill="#374151" font-family="${fontFamily}">${escapeHtml(formatHours(p.value))}</text>`
          : "";
      const bar =
        p.value > 0
          ? `<rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${barH}" fill="${fill}" rx="2"/>`
          : "";
      return `${bar}${valueLabel}<text x="${cx}" y="${h - 10}" text-anchor="middle" font-size="8" fill="#4B5563" font-family="${fontFamily}">${escapeHtml(p.label)}</text>`;
    })
    .join("");

  const totalDays = points.length;
  const daysWithOrders = points.filter((p) => p.count > 0).length;
  const avgPerDay = totalDays > 0 ? agg.totalHours / totalDays : 0;
  const peakLabel = peak.value > 0 ? `${peak.label} (${formatHours(peak.value)})` : "—";

  return `
    <svg width="100%" viewBox="0 0 ${w} ${h}" style="display:block;max-width:100%;">
      ${gridLines}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="#D1D5DB" stroke-width="1"/>
      ${bars}
    </svg>
    <div class="stat-strip">
      <span><strong>Peak day:</strong> ${escapeHtml(peakLabel)}</span>
      <span class="stat-sep">|</span>
      <span><strong>Average per day:</strong> ${escapeHtml(formatHours(avgPerDay))}</span>
      <span class="stat-sep">|</span>
      <span><strong>Days with sessions:</strong> ${daysWithOrders} of ${totalDays}</span>
    </div>`;
}

function renderTrendSection(agg: EmployeeReportAggregation, fontFamily: string): string {
  const { trend, trendMode } = agg;
  if (trendMode === "table") {
    const rows = trend
      .map(
        (p) =>
          `<tr><td>${escapeHtml(p.label)}</td><td style="text-align:right">${p.count}</td><td style="text-align:right">${formatHours(p.value)}</td></tr>`
      )
      .join("");
    return `
      <table class="data-table compact">
        <thead><tr><th>Date</th><th>Sessions</th><th>Hours</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  const weeklyNote =
    trendMode === "weekly"
      ? `<div class="chart-caption">Weekly worked hours</div>`
      : "";

  return `
    <div class="chart-block">
      ${trendMode === "daily" ? renderDailyValueChart(agg, fontFamily) : renderWeeklyBars(agg, fontFamily)}
      ${weeklyNote}
    </div>`;
}

function renderWeeklyBars(agg: EmployeeReportAggregation, fontFamily: string): string {
  const points = agg.trend;
  const w = 700;
  const h = 220;
  const padL = 48;
  const padR = 12;
  const padT = 28;
  const padB = 36;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = niceAxisMax(Math.max(...points.map((p) => p.value), 0));
  const peak: TrendPoint = points.reduce(
    (best, p) => (p.value > best.value ? p : best),
    points[0] || { value: 0, dateKey: "", label: "—", count: 0 }
  );
  const n = Math.max(points.length, 1);
  const slot = chartW / n;
  const barW = Math.min(36, slot * 0.6);

  const bars = points
    .map((p, i) => {
      const cx = padL + slot * i + slot / 2;
      const barH = maxVal > 0 ? (p.value / maxVal) * chartH : 0;
      const y = padT + chartH - barH;
      const fill = p.dateKey === peak.dateKey && p.value > 0 ? PRIMARY : PRIMARY_LIGHT;
      return `${p.value > 0 ? `<rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${barH}" fill="${fill}" rx="2"/>` : ""}
        <text x="${cx}" y="${h - 10}" text-anchor="middle" font-size="8" fill="#4B5563" font-family="${fontFamily}">${escapeHtml(p.label)}</text>`;
    })
    .join("");

  return `<svg width="100%" viewBox="0 0 ${w} ${h}" style="display:block;">${bars}</svg>`;
}

function ordersListTheadHtml(): string {
  return `<thead>
        <tr>
          <th style="width:28%">Employee</th>
          <th style="width:22%">Role</th>
          <th style="width:14%">Sessions</th>
          <th style="width:14%">Hours</th>
          <th style="width:16%">Status</th>
        </tr>
      </thead>`;
}

function orderListRowHtml(r: EmployeeReportAggregation["listRows"][number]): string {
  return `<tr class="order-row"><td class="col-customer">${escapeHtml(r.name)}</td><td>${escapeHtml(r.role)}</td><td>${r.sessions}</td><td>${formatHours(r.hours)}</td><td class="nowrap">${escapeHtml(r.status)}</td></tr>`;
}

/** One table — Puppeteer repeats &lt;thead&gt; on each printed page (no per-chunk duplicate headers). */
function renderOrdersListSection(
  rows: EmployeeReportAggregation["listRows"],
  orderCount: number
): string {
  const body = rows.length
    ? rows.map((r) => orderListRowHtml(r)).join("")
    : `<tr><td colspan="5" class="muted">No attendance in this period</td></tr>`;

  return `
    <div class="section orders-list-section">
      <div class="section-title orders-list-title">Team attendance (${orderCount} on roster)</div>
      <div class="table-panel table-panel--flow">
        <table class="data-table orders-list data-table--panel">
          ${ordersListTheadHtml()}
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>`;
}

const ICON_BAR_CHART = `<svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true"><path d="M3 13h4v8H3v-8zm7-10h4v18h-4V3zm7 6h4v12h-4V9z"/></svg>`;
const ICON_CALENDAR = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;

function kpiDeltaBadgeClass(current: number, previous: number, deltaText: string): string {
  if (deltaText === "n/a" || previous === 0) return "kpi-badge--neutral";
  if (current > previous) return "kpi-badge--up";
  if (current < previous) return "kpi-badge--down";
  return "kpi-badge--neutral";
}

function renderKpiIcon(svgInner: string, bg: string, stroke: string): string {
  return `<div class="kpi-card-icon" style="background:${bg};color:${stroke}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${svgInner}</svg></div>`;
}

function renderKpiCards(agg: EmployeeReportAggregation, comparisonLabel: string): string {
  const prev = agg.previous;
  const items = [
    {
      label: "Team roster",
      value: String(agg.rosterCount),
      current: agg.rosterCount,
      previous: prev.rosterCount,
      icon: renderKpiIcon(
        '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>',
        "#FDF4F6",
        PRIMARY
      ),
    },
    {
      label: "Total hours",
      value: formatHours(agg.totalHours),
      current: agg.totalHours,
      previous: prev.totalHours,
      icon: renderKpiIcon(
        '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        "#EFF6FF",
        "#2563EB"
      ),
    },
    {
      label: "Avg hours / day",
      value: formatHours(agg.avgHoursPerDay),
      current: agg.avgHoursPerDay,
      previous: prev.avgHoursPerDay,
      icon: renderKpiIcon(
        '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h8M8 14h4"/>',
        "#FFF7ED",
        "#EA580C"
      ),
    },
    {
      label: "Clock sessions",
      value: String(agg.sessionsCount),
      current: agg.sessionsCount,
      previous: prev.sessionsCount,
      icon: renderKpiIcon('<path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/>', "#ECFDF5", "#059669"),
    },
    {
      label: "Active now",
      value: `${agg.activeNowCount} (${agg.pendingApprovalCount} pending)`,
      current: agg.activeNowCount,
      previous: prev.sessionsCount,
      icon: renderKpiIcon(
        '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z"/>',
        "#F3E8FF",
        "#7C3AED"
      ),
    },
  ];

  return `<div class="kpi-grid">${items
    .map((it) => {
      const delta = pctChangeLabel(it.current, it.previous, comparisonLabel);
      const badgeCls = kpiDeltaBadgeClass(it.current, it.previous, delta);
      return `<div class="kpi-card">
        <div class="kpi-card-top">
          <div class="kpi-label">${escapeHtml(it.label)}</div>
          ${it.icon}
        </div>
        <div class="kpi-card-value">${escapeHtml(it.value)}</div>
        <span class="kpi-badge ${badgeCls}">${escapeHtml(delta)}</span>
      </div>`;
    })
    .join("")}</div>`;
}

function renderReportTopSection(
  _agg: EmployeeReportAggregation,
  opts: {
    periodLabel: string;
    generatedAt: string;
    comparisonLabel: string;
    startDate: string;
    endDate: string;
    primary: string;
  }
): string {
  const days = periodDayCount(opts.startDate, opts.endDate);
  const daysLabel = days === 1 ? "1 Day" : `${days} Days`;

  return `
  <div class="report-hero">
    <div class="report-hero-left">
      <div class="report-icon" style="background:${opts.primary}">${ICON_BAR_CHART}</div>
      <div class="report-hero-text">
        <h1 class="report-hero-title">Employees Report</h1>
        <div class="report-hero-meta">Generated on ${escapeHtml(opts.generatedAt)} (Europe/London)</div>
      </div>
    </div>
    <div class="report-period-pill">
      ${ICON_CALENDAR}
      <span>${escapeHtml(opts.periodLabel)}</span>
      <span class="period-days-badge" style="background:#FEE2E2;color:${opts.primary}">${escapeHtml(daysLabel)}</span>
    </div>
  </div>

  <div class="summary-panel">
    <div class="summary-panel-title summary-panel-title--block">Summary overview</div>
    ${renderKpiCards(_agg, opts.comparisonLabel)}
  </div>`;
}

export function generateEmployeeReportHTML(
  agg: EmployeeReportAggregation,
  opts: {
    periodLabel: string;
    generatedAt: string;
    comparisonLabel: string;
    startDate: string;
    endDate: string;
    template?: Partial<PdfTemplate>;
  }
): string {
  const fontFamily = opts.template?.fontFamily || '"Inter", Arial, sans-serif';
  const primary = opts.template?.primaryColor || PRIMARY;
  const empty = agg.sessionsCount === 0;
  const maxHours = Math.max(...agg.listRows.map((r) => r.hours), 0);
  const topPerformers = agg.listRows
    .filter((r) => r.hours > 0)
    .slice(0, 5)
    .map((r) => {
      const pct = maxHours > 0 ? Math.round((r.hours / maxHours) * 100) : 0;
      const bar = `<div class="inline-bar-track"><div class="inline-bar-fill" style="width:${pct}%"></div></div>`;
      return `<tr><td class="col-customer">${escapeHtml(r.name)}</td><td>${r.sessions}</td><td>${formatHours(r.hours)}</td><td class="pct-cell">${pct}% ${bar}</td></tr>`;
    })
    .join("");
  const topPerformersBody =
    topPerformers || `<tr><td colspan="4" class="muted">No completed sessions in this period</td></tr>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    /* Do not set @page margin: 0 — it overrides Puppeteer header/footer margins and draws under the red bands. */
    @page { size: A4 portrait; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0 42px 6mm;
      font-family: ${fontFamily};
      font-size: 10px;
      color: #111827;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
    }
    .report-hero {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .report-hero-left { display: flex; gap: 10px; align-items: center; min-width: 0; flex: 1; }
    .report-hero-text { min-width: 0; }
    .report-icon {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .report-hero-title {
      margin: 0 0 3px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #111827;
      line-height: 1.2;
    }
    .report-hero-meta { font-size: 8px; color: #6B7280; line-height: 1.35; }
    .report-period-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      border: 1px solid #E5E7EB;
      border-radius: 999px;
      padding: 5px 9px;
      background: #ffffff;
      font-size: 8px;
      color: #374151;
      font-weight: 600;
      flex-shrink: 0;
      max-width: 48%;
      line-height: 1.3;
    }
    .period-days-badge {
      font-size: 7px;
      font-weight: 700;
      padding: 2px 5px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .summary-panel {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 10px 10px 8px;
      margin-bottom: 14px;
      background: #FAFAFA;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .summary-panel-title {
      font-size: 8px;
      font-weight: 700;
      color: #9CA3AF;
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }
    .summary-panel-title--block { margin-bottom: 8px; }
    .table-panel {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      overflow: hidden;
      background: #ffffff;
      box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04);
    }
    /* Multi-page order list: avoid overflow clip / seam lines at page breaks. */
    .table-panel--flow { overflow: visible; box-shadow: none; border-radius: 0; border: none; }
    .table-panel--flow table.data-table--panel { border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden; }
    .table-panel .data-table--panel tbody tr:last-child td { border-bottom: none; }
    .kpi-grid { display: flex; gap: 6px; align-items: stretch; }
    .kpi-card {
      flex: 1;
      min-width: 0;
      background: #ffffff;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 7px 6px 8px;
      box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04);
    }
    .kpi-card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 4px;
      margin-bottom: 4px;
    }
    .kpi-card-icon {
      width: 20px;
      height: 20px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .kpi-card-value {
      font-size: 12px;
      font-weight: 800;
      color: #111827;
      margin-bottom: 6px;
      line-height: 1.15;
      word-break: break-word;
    }
    .kpi-badge {
      display: inline-block;
      font-size: 6.5px;
      font-weight: 600;
      padding: 2px 5px;
      border-radius: 999px;
      line-height: 1.35;
      max-width: 100%;
    }
    .kpi-badge--up { background: #DCFCE7; color: #15803D; }
    .kpi-badge--down { background: #FEE2E2; color: #B91C1C; }
    .kpi-badge--neutral { background: #F3F4F6; color: #4B5563; }
    .section { margin-bottom: 16px; }
    .section-title {
      font-size: 11px;
      font-weight: 800;
      color: ${PRIMARY};
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin: 0 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #E5E7EB;
      break-after: avoid;
      page-break-after: avoid;
    }
    .kpi-label {
      font-size: 6.5px;
      color: #9CA3AF;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-weight: 700;
      line-height: 1.25;
      min-width: 0;
    }
    .callout {
      margin-top: 8px;
      padding: 6px 10px;
      background: #F9FAFB;
      border-left: 3px solid ${PRIMARY};
      font-size: 9px;
      font-weight: 600;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
    }
    table.data-table thead { display: table-header-group; }
    table.data-table th {
      background: ${PRIMARY};
      color: #fff;
      font-weight: 700;
      text-align: left;
      padding: 6px 8px;
    }
    table.data-table td {
      padding: 5px 8px;
      border-bottom: 1px solid #E5E7EB;
      vertical-align: top;
    }
    table.data-table.compact td:nth-child(n+2),
    table.data-table.compact th:nth-child(n+2) { text-align: right; }
    table.orders-list { table-layout: fixed; width: 100%; }
    table.orders-list thead { display: table-header-group; }
    table.orders-list thead tr { break-inside: avoid; page-break-inside: avoid; }
    table.orders-list tbody td { padding-top: 7px; padding-bottom: 7px; }
    table.orders-list .col-customer { word-wrap: break-word; overflow-wrap: anywhere; }
    table.orders-list .nowrap { white-space: nowrap; }
    .orders-list-section {
      margin-top: 4mm;
      padding-top: 0;
    }
    .orders-list-title {
      break-after: avoid;
      page-break-after: avoid;
      margin-bottom: 10px;
    }
    .muted { color: #6B7280; text-align: center; padding: 12px; }
    .empty-banner {
      padding: 12px;
      text-align: center;
      color: #4B5563;
      border: 1px dashed #D1D5DB;
      margin-bottom: 16px;
    }
    .chart-block { break-inside: avoid; page-break-inside: avoid; margin-top: 4px; }
    .chart-caption { font-size: 8px; color: #6B7280; margin-top: 4px; }
    .stat-strip { font-size: 8.5px; color: #374151; margin: 8px 0 12px; }
    .stat-sep { color: #D1D5DB; margin: 0 6px; }
    .inline-bar-track { height: 4px; background: #E5E7EB; border-radius: 2px; margin-top: 3px; max-width: 80px; }
    .inline-bar-fill { height: 100%; background: ${PRIMARY}; border-radius: 2px; }
    .pct-cell { min-width: 72px; }
  </style>
</head>
<body>
  ${renderReportTopSection(agg, {
    periodLabel: opts.periodLabel,
    generatedAt: opts.generatedAt,
    comparisonLabel: opts.comparisonLabel,
    startDate: opts.startDate,
    endDate: opts.endDate,
    primary,
  })}

  ${empty ? `<div class="empty-banner">No attendance in this period</div>` : ""}

  <div class="section">
    <div class="section-title">Hours trend</div>
    ${empty ? `<p class="muted">—</p>` : renderTrendSection(agg, fontFamily)}
  </div>

  <div class="section">
    <div class="section-title">Top performers (hours)</div>
    <div class="table-panel">
      <table class="data-table compact data-table--panel">
        <thead><tr><th>Employee</th><th>Sessions</th><th>Total hours</th><th>% of peak</th></tr></thead>
        <tbody>${topPerformersBody}</tbody>
      </table>
    </div>
    ${agg.newHiresCount > 0 ? `<div class="callout">${agg.newHiresCount} new hire(s) joined during this period</div>` : ""}
  </div>

  ${renderOrdersListSection(agg.listRows, agg.rosterCount)}
</body>
</html>`;
}
