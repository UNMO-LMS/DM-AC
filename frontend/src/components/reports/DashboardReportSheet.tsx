import React from "react";
import headerBg from "../../assets/reports/header-bg.png";
import bodyBg from "../../assets/reports/body-bg.png";
import siLogo from "../../assets/si-logo.png";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportRow,
  ProductionReportData,
  ProductionOutputRow,
  ProductionScrapRow,
  ProductionToolingRow,
  ProductionExceptionRow,
} from "../../lib/dashboardReports/types";

/** Same family as the design sheet: geometric sans, already loaded by the app. */
const FONT = '"Poppins", "Inter", "Segoe UI", sans-serif';

const PAGE_WIDTH = 794;
/** Standard A4 page height at 96dpi. */
const PAGE_HEIGHT = 1116;
const HEADER_HEIGHT = 188;
const FOOTER_HEIGHT = 40;
const LINE_HEIGHT = 24;
const CARD_CHROME = 58;
const ROW_GAP = 8;

type Props = {
  report: DashboardReport;
  siLogoSrc?: string;
  siLogoWidth?: number;
  siLogoHeight?: number;
  /** Same mark as the AmpraCore AI launcher, already cropped to the target. */
  ampracoreMarkSrc?: string;
  ampracoreMarkWidth?: number;
  ampracoreMarkHeight?: number;
};

/** Room left for card rows after the header, glance, chart, section heading, and footer. */
function pageBudget(report: DashboardReport, first: boolean) {
  const glance = first ? (report.glance?.length ? 148 : 0) : 0;
  const chartHeight = first && report.chart ? 197 : 0;
  const middleSectionHeight = first && (report.customerMiddleSection || report.vendorMiddleSection || report.quotationMiddleSection || report.salesOrderMiddleSection || report.rfqMiddleSection || report.purchaseOrderMiddleSection || report.goodsReceiptMiddleSection) ? 175 : 0;
  const section = first ? (report.framedSection ? 100 : 54) : report.framedSection ? 36 : 8;
  const padding = 36;
  return PAGE_HEIGHT - HEADER_HEIGHT - FOOTER_HEIGHT - glance - chartHeight - middleSectionHeight - section - padding;
}

function linesThatFit(room: number) {
  const available = room - CARD_CHROME - ROW_GAP;
  if (available < LINE_HEIGHT) return 0;
  return Math.floor(available / LINE_HEIGHT);
}

function cardHeight(c: DashboardReportCard): number {
  if (c.matrixRows && c.matrixRows.length > 0) {
    return CARD_CHROME + c.matrixRows.length * 36;
  }
  if (c.kind === "grid3") {
    return CARD_CHROME + Math.ceil(c.rows.length / 3) * LINE_HEIGHT;
  }
  if (c.kind === "grid2" || (c.kind === "progressBar" && c.span && c.span >= 2)) {
    return CARD_CHROME + Math.ceil(c.rows.length / 2) * LINE_HEIGHT;
  }
  return CARD_CHROME + Math.max(c.rows.length, 1) * LINE_HEIGHT;
}

function bandHeight(b: DashboardReportCard[]): number {
  return Math.max(...b.map(cardHeight), CARD_CHROME) + ROW_GAP;
}

/**
 * Fill each page with whole bands when they fit, flowing onto subsequent pages naturally.
 * If a single band has rows that exceed a fresh page, its rows are sliced across pages.
 */
function packCardRows(report: DashboardReport): DashboardReportCard[][][] {
  const columns = report.columns ?? 3;
  const bands: DashboardReportCard[][] = [];
  let currentBand: DashboardReportCard[] = [];
  let currentCols = 0;

  for (const card of report.cards) {
    const cardSpan = Math.min(columns, Math.max(1, card.span || 1));
    if (currentCols + cardSpan > columns) {
      if (currentBand.length > 0) bands.push(currentBand);
      currentBand = [];
      currentCols = 0;
    }
    currentBand.push(card);
    currentCols += cardSpan;
    if (currentCols >= columns) {
      bands.push(currentBand);
      currentBand = [];
      currentCols = 0;
    }
  }
  if (currentBand.length > 0) {
    bands.push(currentBand);
  }
  if (!report.breakRows) return [bands];

  const pages: DashboardReportCard[][][] = [];
  let page: DashboardReportCard[][] = [];
  let used = 0;

  const roomLeft = () => pageBudget(report, pages.length === 0) - used;

  for (const band of bands) {
    const bHeight = bandHeight(band);
    if (bHeight <= roomLeft()) {
      page.push(band);
      used += bHeight;
      continue;
    }

    if (page.length > 0) {
      pages.push(page);
      page = [];
      used = 0;
    }

    if (bHeight <= roomLeft() || band.every((c) => c.rows.length === 0)) {
      page.push(band);
      used += bHeight;
      continue;
    }

    const pending = band.map((card) => card.rows.slice());
    while (pending.some((rows) => rows.length > 0)) {
      let take = linesThatFit(roomLeft());
      if (take < 1) {
        if (page.length === 0) {
          take = 1;
        } else {
          pages.push(page);
          page = [];
          used = 0;
          continue;
        }
      }
      const slice: DashboardReportCard[] = [];
      let placed = 0;
      band.forEach((card, column) => {
        const rows = pending[column].slice(0, take);
        pending[column] = pending[column].slice(rows.length);
        placed = Math.max(placed, rows.length);
        slice.push({ ...card, rows });
      });
      if (placed < 1) break;
      page.push(slice);
      used += CARD_CHROME + placed * LINE_HEIGHT + ROW_GAP;
    }
  }
  if (page.length > 0 || pages.length === 0) pages.push(page);
  return pages;
}

const ReportHeader: React.FC<Props> = ({
  report,
  siLogoSrc = siLogo,
  siLogoWidth = 120,
  siLogoHeight = 26,
}) => {
  const headerHeight = HEADER_HEIGHT;
  const pad = "26px 40px 22px";
  const titleSize = 30;

  return (
    <header style={{ position: "relative", height: headerHeight, overflow: "hidden", flexShrink: 0 }}>
      <img
        src={headerBg}
        alt=""
        width={PAGE_WIDTH}
        height={headerHeight}
        style={{ position: "absolute", left: 0, top: 0, width: PAGE_WIDTH, height: headerHeight, objectFit: "cover" }}
      />
      <div style={{ position: "relative", height: "100%", display: "flex", gap: 16, padding: pad, boxSizing: "border-box" }}>
        <div style={{ width: 5, alignSelf: "stretch", background: "#fff", borderRadius: 1, flexShrink: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
          <img
            src={siLogoSrc}
            alt="Strategic Innovations"
            width={siLogoWidth}
            height={siLogoHeight}
            style={{
              height: siLogoHeight,
              width: siLogoWidth,
              maxWidth: siLogoWidth,
              display: "block",
              objectFit: "contain",
            }}
          />
          <h1
            style={{
              margin: "12px 0 0",
              color: "#fff",
              fontFamily: FONT,
              fontSize: titleSize,
              lineHeight: 1.1,
              fontWeight: 700,
              letterSpacing: "0.01em",
            }}
          >
            {report.title}
          </h1>
          <p style={{ margin: "4px 0 0", color: "rgba(255,255,255,0.92)", fontFamily: FONT, fontSize: 12, fontWeight: 400, lineHeight: 1.2 }}>
            {report.subtitle}
          </p>
          <p style={{ margin: "6px 0 0", color: "#fff", fontFamily: FONT, fontSize: 11, lineHeight: 1.2 }}>
            <span style={{ fontWeight: 500, letterSpacing: "0.04em" }}>REPORT PERIOD</span>
            <span style={{ fontWeight: 700, marginLeft: 8 }}>{report.periodLabel}</span>
          </p>
        </div>
      </div>
    </header>
  );
};

const ReportFooter: React.FC<{
  markSrc?: string;
  markWidth: number;
  markHeight: number;
  page: number;
  pages: number;
  reportType?: string;
}> = ({
  markSrc,
  markWidth,
  markHeight,
  page,
  pages,
  reportType,
}) => (
  <footer
    style={{
      marginTop: "auto",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "6px 28px 8px",
      borderTop: "1px solid #e6e8ee",
      flexShrink: 0,
      minHeight: FOOTER_HEIGHT,
      boxSizing: "border-box",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {markSrc ? (
        <img
          src={markSrc}
          alt=""
          width={markWidth}
          height={markHeight}
          style={{ height: markHeight, width: markWidth, display: "block", objectFit: "contain" }}
        />
      ) : null}
      <span style={{ fontFamily: FONT, fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", color: "#111827" }}>
        AMPRACORE {reportType || "JOBS ANALYTICS"}
      </span>
    </div>
    <span style={{ fontFamily: FONT, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.08em", color: "#6b7280" }}>
      CONFIDENTIAL {page}/{pages}
    </span>
  </footer>
);

function CardRowLine({
  row,
  isCustomer,
  isCalendar,
  compact,
}: {
  row: DashboardReportRow;
  isCustomer?: boolean;
  isCalendar?: boolean;
  compact?: boolean;
}) {
  if (isCalendar) {
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: compact ? "85px 1fr auto" : "115px 1fr auto",
          alignItems: "center",
          gap: compact ? 4 : 8,
          padding: compact ? "1.5px 0" : "3.5px 0",
          fontFamily: FONT,
          fontSize: compact ? 9.5 : 11,
          lineHeight: compact ? 1.2 : 1.45,
        }}
      >
        <span style={{ color: "#111827", fontWeight: 700, whiteSpace: "nowrap" }}>{row.label}</span>
        <span style={{ color: "#374151", fontWeight: 500, whiteSpace: "nowrap" }}>{row.value || ""}</span>
        <span style={{ color: "#6b7280", fontWeight: 400, textAlign: "right", whiteSpace: "nowrap" }}>{row.detail || ""}</span>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
        padding: compact ? "1.5px 0" : (isCustomer ? "4.5px 0" : "3.5px 0"),
        fontFamily: FONT,
        fontSize: compact ? 10 : 11.5,
        lineHeight: compact ? 1.25 : 1.45,
      }}
    >
      <span style={{ color: "#1f2937", fontWeight: 500, minWidth: 0 }}>{row.label}</span>
      {row.value ? (
        <span
          style={{
            color: isCustomer ? "#6b7280" : "#374151",
            fontWeight: isCustomer ? 400 : 600,
            whiteSpace: "nowrap",
            fontSize: compact ? 9.5 : (isCustomer ? 11 : 11.5),
          }}
        >
          {row.value}
        </span>
      ) : null}
      {row.detail ? (
        <span style={{ color: "#6b7280", fontWeight: 400, whiteSpace: "nowrap" }}>{row.detail}</span>
      ) : null}
    </div>
  );
}

function AttendanceRowLine({ row }: { row: DashboardReportRow }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.4fr 1.2fr 0.8fr 0.8fr",
        alignItems: "center",
        gap: 6,
        padding: "3.5px 0",
        fontFamily: FONT,
        fontSize: 11,
        lineHeight: 1.45,
        boxSizing: "border-box",
      }}
    >
      <span style={{ color: "#111827", fontWeight: 600, whiteSpace: "nowrap" }}>
        {row.label}
      </span>
      <span style={{ color: "#4b5563", fontWeight: 500, whiteSpace: "nowrap" }}>
        {row.extra || "9am- 5pm"}
      </span>
      <span style={{ color: "#4b5563", fontWeight: 500, whiteSpace: "nowrap" }}>
        {row.value}
      </span>
      <span style={{ color: "#4b5563", fontWeight: 600, textAlign: "right", whiteSpace: "nowrap" }}>
        {row.detail}
      </span>
    </div>
  );
}

function Grid2CardView({ card, isStyledSoft }: { card: DashboardReportCard; isStyledSoft?: boolean }) {
  const half = Math.ceil(card.rows.length / 2);
  const col1 = card.rows.slice(0, half);
  const col2 = card.rows.slice(half);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.1fr 1fr",
        gap: "0 24px",
        fontFamily: FONT,
        fontSize: 10.5,
        lineHeight: 1.45,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 3.5 }}>
        {col1.map((row, idx) => (
          <div key={`${row.label}-${idx}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
            <span style={{ color: "#111827", fontWeight: 500, lineHeight: 1.3 }}>{row.label}</span>
            <span style={{ color: isStyledSoft ? "#6b7280" : "#4b5563", fontWeight: isStyledSoft ? 400 : 600, whiteSpace: "nowrap" }}>{row.value}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3.5 }}>
        {col2.map((row, idx) => (
          <div key={`${row.label}-${idx}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
            <span style={{ color: "#111827", fontWeight: 500, lineHeight: 1.3 }}>{row.label}</span>
            <span style={{ color: isStyledSoft ? "#6b7280" : "#4b5563", fontWeight: isStyledSoft ? 400 : 600, whiteSpace: "nowrap" }}>{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Grid3CardView({ card, isStyledSoft }: { card: DashboardReportCard; isStyledSoft?: boolean }) {
  const colSize = Math.ceil(card.rows.length / 3);
  const col1 = card.rows.slice(0, colSize);
  const col2 = card.rows.slice(colSize, colSize * 2);
  const col3 = card.rows.slice(colSize * 2);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: "0 28px",
        fontFamily: FONT,
        fontSize: 10.5,
        lineHeight: 1.45,
      }}
    >
      {[col1, col2, col3].map((col, cIdx) => (
        <div key={cIdx} style={{ display: "flex", flexDirection: "column", gap: 3.5 }}>
          {col.map((row, idx) => (
            <div key={`${row.label}-${idx}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <span style={{ color: "#111827", fontWeight: 700, lineHeight: 1.3 }}>{row.label}</span>
              <span style={{ color: isStyledSoft ? "#6b7280" : "#4b5563", fontWeight: isStyledSoft ? 400 : 600, whiteSpace: "nowrap" }}>{row.value}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function WeekMatrixCardView({ card }: { card: DashboardReportCard }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0, fontFamily: FONT, fontSize: 10.5, lineHeight: 1.45 }}>
      {card.matrixRows?.map((row) => {
        const topRow = row.items.slice(0, 3);
        const btmRow = row.items.slice(3, 6);
        return (
          <div key={row.period} style={{ display: "flex", alignItems: "center", gap: 10, padding: "3.5px 0" }}>
            <span style={{ width: 66, fontWeight: 700, color: "#111827", flexShrink: 0, whiteSpace: "nowrap" }}>{row.period}</span>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0 8px" }}>
                {topRow.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                    <span style={{ color: "#4b5563", whiteSpace: "nowrap" }}>{it.name}</span>
                    <span style={{ fontWeight: 600, color: "#111827", whiteSpace: "nowrap" }}>{it.value}</span>
                  </div>
                ))}
              </div>
              {btmRow.length > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0 8px" }}>
                  {btmRow.map((it, idx) => (
                    <div key={`${it.name}-${idx}`} style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                      <span style={{ color: "#4b5563", whiteSpace: "nowrap" }}>{it.name}</span>
                      <span style={{ fontWeight: 600, color: "#111827", whiteSpace: "nowrap" }}>{it.value}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProgressBarRowLine({ row, noWrapLabel, compact }: { row: DashboardReportRow; noWrapLabel?: boolean; compact?: boolean }) {
  const pct = Math.max(0, Math.min(100, Number(row.extra ?? 50)));
  const barColor = row.detail || "#10B981";

  let labelEl: React.ReactNode = row.label;
  if (!noWrapLabel) {
    if (row.label.includes("\n")) {
      const parts = row.label.split("\n");
      labelEl = (
        <>
          {parts[0]}
          <br />
          {parts.slice(1).join(" ")}
        </>
      );
    } else if (row.label === "New Vendors added") {
      labelEl = (
        <>
          New Vendors
          <br />
          added
        </>
      );
    } else if (row.label === "Vendors Updated") {
      labelEl = (
        <>
          Vendors
          <br />
          Updated
        </>
      );
    } else {
      const words = row.label.split(" ");
      if (words.length > 1) {
        labelEl = (
          <>
            {words[0]}
            <br />
            {words.slice(1).join(" ")}
          </>
        );
      }
    }
  }

  const isMultiLine = typeof labelEl !== "string";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: compact ? 6 : 12,
        padding: compact ? "1.5px 0" : (isMultiLine ? "4px 0" : "6px 0"),
      }}
    >
      <span
        style={{
          minWidth: noWrapLabel ? (compact ? 52 : 68) : (compact ? 56 : 72),
          fontFamily: FONT,
          fontSize: compact ? 9.5 : 11,
          fontWeight: 600,
          color: "#1f2937",
          lineHeight: 1.15,
          whiteSpace: noWrapLabel ? "nowrap" : "normal",
        }}
      >
        {labelEl}
      </span>
      <div style={{ flex: 1, height: compact ? 5 : 7, background: "#E5E7EB", borderRadius: 9999, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: barColor, borderRadius: 9999 }} />
      </div>
      <span style={{ minWidth: 20, textAlign: "right", fontFamily: FONT, fontSize: compact ? 9.5 : 11.5, fontWeight: 700, color: "#1f2937" }}>
        {row.value}
      </span>
    </div>
  );
}

function ProgressBarGrid2CardView({ card }: { card: DashboardReportCard }) {
  const mid = Math.ceil(card.rows.length / 2);
  const col1 = card.rows.slice(0, mid);
  const col2 = card.rows.slice(mid);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 28, rowGap: 0 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {col1.map((row, idx) => (
          <ProgressBarRowLine key={`${card.title}-c1-${row.label}-${idx}`} row={row} noWrapLabel />
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {col2.map((row, idx) => (
          <ProgressBarRowLine key={`${card.title}-c2-${row.label}-${idx}`} row={row} noWrapLabel />
        ))}
      </div>
    </div>
  );
}

function ReportCardView({
  card,
  isCustomer,
  isVendor,
  isQuotation,
  isSalesOrder,
  isRfq,
  isClockIn,
  isPurchaseOrder,
  isJobs,
  isContract,
  isInvoice,
  isGoodsReceipt,
  isCalendar,
  compact,
}: {
  card: DashboardReportCard;
  isEmployee?: boolean;
  isCustomer?: boolean;
  isVendor?: boolean;
  isQuotation?: boolean;
  isSalesOrder?: boolean;
  isRfq?: boolean;
  isClockIn?: boolean;
  isPurchaseOrder?: boolean;
  isJobs?: boolean;
  isContract?: boolean;
  isInvoice?: boolean;
  isGoodsReceipt?: boolean;
  isCalendar?: boolean;
  compact?: boolean;
}) {
  const isStyledSoft = isCustomer || isVendor || isQuotation || isSalesOrder || isRfq || isClockIn || isPurchaseOrder || isJobs || isContract || isInvoice || isGoodsReceipt || isCalendar;
  const pad = compact ? "5px 7px 4px" : (isStyledSoft ? "14px 16px 12px" : "12px 14px 10px");
  const bg = isStyledSoft ? "#F8FAFC" : "#fff";
  const shadow = isStyledSoft ? "none" : "0 1px 2px rgba(15, 23, 42, 0.06)";
  const titleSize = compact ? 11 : 13.5;
  const titleMb = compact ? 3 : (isStyledSoft ? 12 : 8);

  return (
    <section
      style={{
        background: bg,
        borderRadius: 8,
        borderLeft: `4px solid ${card.accent}`,
        boxShadow: shadow,
        padding: pad,
        minWidth: 0,
        boxSizing: "border-box",
        gridColumn: card.span ? `span ${card.span}` : undefined,
      }}
    >
      <h3 style={{ margin: `0 0 ${titleMb}px`, fontFamily: FONT, fontSize: titleSize, fontWeight: 700, color: "#111827" }}>
        {card.title}
      </h3>
      {card.kind === "progressBar" ? (
        card.span && card.span >= 2 ? (
          <ProgressBarGrid2CardView card={card} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {card.rows.map((row, idx) => (
              <ProgressBarRowLine key={`${card.title}-${row.label}-${idx}`} row={row} noWrapLabel={isRfq || isClockIn || isPurchaseOrder || isJobs || card.span === 1} compact={compact} />
            ))}
          </div>
        )
      ) : card.kind === "attendance" ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {card.rows.map((row, idx) => (
            <AttendanceRowLine key={`${card.title}-${row.label}-${idx}`} row={row} />
          ))}
        </div>
      ) : card.kind === "grid3" ? (
        <Grid3CardView card={card} isStyledSoft={isStyledSoft} />
      ) : card.kind === "grid2" ? (
        <Grid2CardView card={card} isStyledSoft={isStyledSoft} />
      ) : card.kind === "weekMatrix" ? (
        <WeekMatrixCardView card={card} />
      ) : (
        card.rows.map((row, idx) => (
          <CardRowLine
            key={`${card.title}-${row.label}-${row.detail || row.value}-${idx}`}
            row={row}
            isCustomer={isStyledSoft}
            isCalendar={isCalendar}
            compact={compact}
          />
        ))
      )}
    </section>
  );
}

function CustomerMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["customerMiddleSection"]>; compact?: boolean }) {
  const { growth, mix } = middle;

  const chartW = 410;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 26 : 36;
  const padR = 20;
  const padT = compact ? 12 : 24;
  const padB = compact ? 14 : 20;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = growth.maxVal || 20;
  const yTicks = [0, 5, 10, 15, 20].map((t) => Math.round((t / 20) * yMax));
  const points = growth.points;
  const numPts = Math.max(1, points.length);

  // Inset points from plot boundary so labels never collide with y-axis numbers
  const xInset = 34;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const newCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.newCount) }));
  const retCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.returningCount) }));

  // Smooth cubic bezier curve for New
  let newPathD = "";
  if (newCoords.length === 3) {
    const cp1X = (newCoords[0].x + newCoords[1].x) / 2;
    const cp2X = (newCoords[1].x + newCoords[2].x) / 2;
    newPathD = `M ${newCoords[0].x} ${newCoords[0].y} C ${cp1X} ${newCoords[0].y}, ${cp1X} ${newCoords[1].y}, ${newCoords[1].x} ${newCoords[1].y} C ${cp2X} ${newCoords[1].y}, ${cp2X} ${newCoords[2].y}, ${newCoords[2].x} ${newCoords[2].y}`;
  } else {
    newPathD = newCoords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = newCoords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  }

  // Smooth cubic bezier curve for Returning
  let retPathD = "";
  if (retCoords.length === 3) {
    const cp1X = (retCoords[0].x + retCoords[1].x) / 2;
    const cp2X = (retCoords[1].x + retCoords[2].x) / 2;
    retPathD = `M ${retCoords[0].x} ${retCoords[0].y} C ${cp1X} ${retCoords[0].y}, ${cp1X} ${retCoords[1].y}, ${retCoords[1].x} ${retCoords[1].y} C ${cp2X} ${retCoords[1].y}, ${cp2X} ${retCoords[2].y}, ${retCoords[2].x} ${retCoords[2].y}`;
  } else {
    retPathD = retCoords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = retCoords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: Customer Growth */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {growth.title}
            </h2>
            <p style={{ margin: "1px 0 0", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {growth.subtitle}
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#0066FF", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>New</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Returning</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Returning line */}
            <path d={retPathD} fill="none" stroke="#DC2626" strokeWidth={2} />

            {/* New line */}
            <path d={newPathD} fill="none" stroke="#0066FF" strokeWidth={2.5} />

            {/* Returning Dots */}
            {retCoords.map((c, i) => (
              <circle key={`r-${i}`} cx={c.x} cy={c.y} r={3} fill="#DC2626" />
            ))}

            {/* New Dots */}
            {newCoords.map((c, i) => (
              <circle key={`n-${i}`} cx={c.x} cy={c.y} r={3.5} fill="#0066FF" />
            ))}

            {/* Intelligent non-colliding Annotation Labels */}
            {points.map((pt, i) => {
              const nCoord = newCoords[i];
              const rCoord = retCoords[i];
              const diffY = Math.abs(nCoord.y - rCoord.y);
              const isClose = diffY < 18;

              if (isClose) {
                // When dots are close or at same level, stack cleanly above the highest dot
                const topY = Math.min(nCoord.y, rCoord.y);
                const retIsHigher = pt.returningCount > pt.newCount;
                const line1Text = retIsHigher ? `R: ${pt.returningCount}` : `N: ${pt.newCount}`;
                const line1Color = retIsHigher ? "#DC2626" : "#0066FF";
                const line2Text = retIsHigher ? `N: ${pt.newCount}` : `R: ${pt.returningCount}`;
                const line2Color = retIsHigher ? "#0066FF" : "#DC2626";

                return (
                  <g key={`lbl-${i}`}>
                    <text
                      x={nCoord.x}
                      y={topY - 14.5}
                      fill={line1Color}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="middle"
                    >
                      {line1Text}
                    </text>
                    <text
                      x={nCoord.x}
                      y={topY - 6}
                      fill={line2Color}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="middle"
                    >
                      {line2Text}
                    </text>
                  </g>
                );
              }

              // When dots are well separated, place each label directly above its own dot
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={nCoord.x}
                    y={nCoord.y - 6}
                    fill="#0066FF"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    N: {pt.newCount}
                  </text>
                  <text
                    x={rCoord.x}
                    y={rCoord.y - 6}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    R: {pt.returningCount}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: Customer Mix */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {mix.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {mix.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 12, flex: 1, justifyContent: "center" }}>
          {mix.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "4px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.percentage}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function VendorMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["vendorMiddleSection"]>; compact?: boolean }) {
  const { growth, mix } = middle;

  const chartW = 410;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 26 : 36;
  const padR = 20;
  const padT = compact ? 12 : 24;
  const padB = compact ? 14 : 20;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = growth.maxVal || 20;
  const yTicks = [0, 5, 10, 15, 20].map((t) => Math.round((t / 20) * yMax));
  const points = growth.points;
  const numPts = Math.max(1, points.length);

  // Inset points from plot boundary so labels never collide with y-axis numbers
  const xInset = 34;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const coords = points.map((p, i) => ({ x: getX(i), y: getY(p.count) }));

  // Smooth cubic bezier curve for Vendors added
  let pathD = "";
  if (coords.length === 3) {
    const cp1X = (coords[0].x + coords[1].x) / 2;
    const cp2X = (coords[1].x + coords[2].x) / 2;
    pathD = `M ${coords[0].x} ${coords[0].y} C ${cp1X} ${coords[0].y}, ${cp1X} ${coords[1].y}, ${coords[1].x} ${coords[1].y} C ${cp2X} ${coords[1].y}, ${cp2X} ${coords[2].y}, ${coords[2].x} ${coords[2].y}`;
  } else {
    pathD = coords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: Vendors Growth */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {growth.title}
            </h2>
            <p style={{ margin: "1px 0 0", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {growth.subtitle}
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Vendors added</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Growth curve */}
            <path d={pathD} fill="none" stroke="#A00000" strokeWidth={2} />

            {/* Dots */}
            {coords.map((c, i) => (
              <circle key={`pt-${i}`} cx={c.x} cy={c.y} r={3} fill="#A00000" />
            ))}

            {/* Annotation labels: V: {pt.count} */}
            {points.map((pt, i) => {
              const c = coords[i];
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={c.x}
                    y={c.y - 7}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    V: {pt.count}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: Vendor Mix */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {mix.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {mix.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 12, flex: 1, justifyContent: "center" }}>
          {mix.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "4px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.percentage}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuotationMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["quotationMiddleSection"]>; compact?: boolean }) {
  const { trend, funnel } = middle;

  const chartW = 410;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 26 : 36;
  const padR = 20;
  const padT = compact ? 12 : 24;
  const padB = compact ? 14 : 20;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = trend.maxVal || 100;
  const yTicks = [0, 25, 50, 75, 100].map((t) => Math.round((t / 100) * yMax));
  const points = trend.points;
  const numPts = Math.max(1, points.length);

  // Inset points from plot boundary so labels never collide with y-axis numbers
  const xInset = 30;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const createdCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.created) }));
  const approvedCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.approved) }));
  const wonCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.won) }));

  const buildPathD = (coords: { x: number; y: number }[]) => {
    if (coords.length === 3) {
      const cp1X = (coords[0].x + coords[1].x) / 2;
      const cp2X = (coords[1].x + coords[2].x) / 2;
      return `M ${coords[0].x} ${coords[0].y} C ${cp1X} ${coords[0].y}, ${cp1X} ${coords[1].y}, ${coords[1].x} ${coords[1].y} C ${cp2X} ${coords[1].y}, ${cp2X} ${coords[2].y}, ${coords[2].x} ${coords[2].y}`;
    }
    return coords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  };

  const createdPathD = buildPathD(createdCoords);
  const approvedPathD = buildPathD(approvedCoords);
  const wonPathD = buildPathD(wonCoords);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: Quotation Trend */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {trend.title}
            </h2>
            <p style={{ margin: "1px 0 2px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {trend.subtitle}
            </p>
            <div style={{ width: 44, height: 2.5, background: "#A00000", borderRadius: 2 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Created</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16A34A", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Approved</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#2563EB", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Won</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Curves */}
            <path d={createdPathD} fill="none" stroke="#DC2626" strokeWidth={2} />
            <path d={approvedPathD} fill="none" stroke="#16A34A" strokeWidth={2} />
            <path d={wonPathD} fill="none" stroke="#2563EB" strokeWidth={2} />

            {/* Dots */}
            {points.map((_, i) => (
              <g key={`dots-${i}`}>
                <circle cx={createdCoords[i].x} cy={createdCoords[i].y} r={3} fill="#DC2626" />
                <circle cx={approvedCoords[i].x} cy={approvedCoords[i].y} r={3} fill="#16A34A" />
                <circle cx={wonCoords[i].x} cy={wonCoords[i].y} r={3} fill="#2563EB" />
              </g>
            ))}

            {/* Annotation labels */}
            {points.map((pt, i) => {
              const isLast = i === points.length - 1;
              if (isLast) {
                const x = createdCoords[i].x;
                const cY = createdCoords[i].y;
                const aY = approvedCoords[i].y;
                const wY = wonCoords[i].y;
                return (
                  <g key={`lbl-${i}`}>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 4, cY - 2)}
                      fill="#DC2626"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      C: {pt.created}
                    </text>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 12, Math.max(cY + 8, aY - 4))}
                      fill="#16A34A"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      A: {pt.approved}
                    </text>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 20, Math.max(cY + 16, Math.max(aY + 6, wY + 4)))}
                      fill="#2563EB"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      W: {pt.won}
                    </text>
                  </g>
                );
              }

              const x = createdCoords[i].x;
              const minY = Math.min(createdCoords[i].y, approvedCoords[i].y, wonCoords[i].y);
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={x}
                    y={minY - 22}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    C: {pt.created}
                  </text>
                  <text
                    x={x}
                    y={minY - 13}
                    fill="#16A34A"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    A: {pt.approved}
                  </text>
                  <text
                    x={x}
                    y={minY - 4}
                    fill="#2563EB"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    W: {pt.won}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: Conversion Funnel */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {funnel.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {funnel.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 12, flex: 1, justifyContent: "center" }}>
          {funnel.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "4px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SalesOrderMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["salesOrderMiddleSection"]>; compact?: boolean }) {
  const { trend, funnel } = middle;

  const chartW = 410;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 26 : 36;
  const padR = 26;
  const padT = compact ? 12 : 24;
  const padB = compact ? 14 : 20;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = trend.maxVal || 200;
  const yTicks = [0, 50, 100, 150, 200].map((t) => Math.round((t / 200) * yMax));
  const points = trend.points;
  const numPts = Math.max(1, points.length);

  // Inset points from plot boundary so labels never collide with y-axis numbers
  const xInset = 30;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const createdCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.created) }));
  const completedCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.completed) }));
  const inProgressCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.inProgress) }));

  const buildPathD = (coords: { x: number; y: number }[]) => {
    if (coords.length === 3) {
      const cp1X = (coords[0].x + coords[1].x) / 2;
      const cp2X = (coords[1].x + coords[2].x) / 2;
      return `M ${coords[0].x} ${coords[0].y} C ${cp1X} ${coords[0].y}, ${cp1X} ${coords[1].y}, ${coords[1].x} ${coords[1].y} C ${cp2X} ${coords[1].y}, ${cp2X} ${coords[2].y}, ${coords[2].x} ${coords[2].y}`;
    }
    return coords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  };

  const createdPathD = buildPathD(createdCoords);
  const completedPathD = buildPathD(completedCoords);
  const inProgressPathD = buildPathD(inProgressCoords);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: Sales Order Trend */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {trend.title}
            </h2>
            <p style={{ margin: "1px 0 2px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {trend.subtitle}
            </p>
            <div style={{ width: 44, height: 2.5, background: "#A00000", borderRadius: 2 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Created</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Completed</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#F59E0B", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>In Progress</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Curves */}
            <path d={createdPathD} fill="none" stroke="#DC2626" strokeWidth={2} />
            <path d={completedPathD} fill="none" stroke="#10B981" strokeWidth={2} />
            <path d={inProgressPathD} fill="none" stroke="#F59E0B" strokeWidth={2} />

            {/* Dots */}
            {points.map((_, i) => (
              <g key={`dots-${i}`}>
                <circle cx={createdCoords[i].x} cy={createdCoords[i].y} r={3} fill="#DC2626" />
                <circle cx={completedCoords[i].x} cy={completedCoords[i].y} r={3} fill="#10B981" />
                <circle cx={inProgressCoords[i].x} cy={inProgressCoords[i].y} r={3} fill="#F59E0B" />
              </g>
            ))}

            {/* Annotation labels */}
            {points.map((pt, i) => {
              const isLast = i === points.length - 1;
              if (isLast) {
                const x = createdCoords[i].x;
                const cY = createdCoords[i].y;
                const compY = completedCoords[i].y;
                const pY = inProgressCoords[i].y;
                return (
                  <g key={`lbl-${i}`}>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 4, cY - 2)}
                      fill="#DC2626"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      C: {pt.created}
                    </text>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 12, Math.max(cY + 8, compY - 4))}
                      fill="#10B981"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      C: {pt.completed}
                    </text>
                    <text
                      x={x + 6}
                      y={Math.max(padT + 20, Math.max(cY + 16, Math.max(compY + 6, pY + 4)))}
                      fill="#F59E0B"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      fontSize={7.5}
                      fontWeight={700}
                      fontFamily={FONT}
                      textAnchor="start"
                    >
                      P: {pt.inProgress}
                    </text>
                  </g>
                );
              }

              const x = createdCoords[i].x;
              const minY = Math.min(createdCoords[i].y, completedCoords[i].y, inProgressCoords[i].y);
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={x}
                    y={minY - 22}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    C: {pt.created}
                  </text>
                  <text
                    x={x}
                    y={minY - 13}
                    fill="#10B981"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    C: {pt.completed}
                  </text>
                  <text
                    x={x}
                    y={minY - 4}
                    fill="#F59E0B"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    P: {pt.inProgress}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: Fulfillment Funnel */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {funnel.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {funnel.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 10, flex: 1, justifyContent: "center" }}>
          {funnel.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "3.5px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.pct}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RfqMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["rfqMiddleSection"]>; compact?: boolean }) {
  const { trend, pipeline } = middle;
  const points = trend.points;
  const numPts = points.length;

  const chartW = 398;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 22 : 26;
  const padR = 20;
  const padT = compact ? 12 : 20;
  const padB = compact ? 14 : 22;

  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = trend.maxVal || 20;
  const yTicks = [0, 5, 10, 15, 20];
  if (yMax > 20) {
    const step = Math.ceil(yMax / 4);
    yTicks.splice(0, yTicks.length, 0, step, step * 2, step * 3, step * 4);
  }

  const xInset = 34;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const createdCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.created) }));
  const sentCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.sent) }));
  const answeredCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.answered) }));

  const buildPath = (coords: Array<{ x: number; y: number }>) => {
    if (coords.length === 3) {
      const cp1X = (coords[0].x + coords[1].x) / 2;
      const cp2X = (coords[1].x + coords[2].x) / 2;
      return `M ${coords[0].x} ${coords[0].y} C ${cp1X} ${coords[0].y}, ${cp1X} ${coords[1].y}, ${coords[1].x} ${coords[1].y} C ${cp2X} ${coords[1].y}, ${cp2X} ${coords[2].y}, ${coords[2].x} ${coords[2].y}`;
    }
    return coords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  };

  const createdPathD = buildPath(createdCoords);
  const sentPathD = buildPath(sentCoords);
  const answeredPathD = buildPath(answeredCoords);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: RFQ Trend */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {trend.title}
            </h2>
            <p style={{ margin: "1px 0 2px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {trend.subtitle}
            </p>
            <div style={{ width: 44, height: 2.5, background: "#A00000", borderRadius: 2 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16A34A", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Answered</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#2563EB", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Sent</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Created</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Curves */}
            <path d={answeredPathD} fill="none" stroke="#16A34A" strokeWidth={2} />
            <path d={sentPathD} fill="none" stroke="#2563EB" strokeWidth={2} />
            <path d={createdPathD} fill="none" stroke="#DC2626" strokeWidth={2} />

            {/* Dots */}
            {points.map((_, i) => (
              <g key={`dots-${i}`}>
                <circle cx={answeredCoords[i].x} cy={answeredCoords[i].y} r={3} fill="#16A34A" />
                <circle cx={sentCoords[i].x} cy={sentCoords[i].y} r={3} fill="#2563EB" />
                <circle cx={createdCoords[i].x} cy={createdCoords[i].y} r={3} fill="#DC2626" />
              </g>
            ))}

            {/* Annotation labels: S: val, C: val, A: val */}
            {points.map((pt, i) => {
              const x = getX(i);
              const minY = Math.min(answeredCoords[i].y, sentCoords[i].y, createdCoords[i].y);
              const topY = Math.max(padT + 22, minY);
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={x}
                    y={topY - 20}
                    fill="#2563EB"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    S: {pt.sent}
                  </text>
                  <text
                    x={x}
                    y={topY - 11}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    C: {pt.created}
                  </text>
                  <text
                    x={x}
                    y={topY - 2}
                    fill="#16A34A"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    A: {pt.answered}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: RFQ Pipeline */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {pipeline.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {pipeline.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 8, flex: 1, justifyContent: "center" }}>
          {pipeline.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "4px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.pct}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PurchaseOrderMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["purchaseOrderMiddleSection"]>; compact?: boolean }) {
  const { trend, funnel } = middle;
  const points = trend.points;
  const numPts = points.length;

  const chartW = 398;
  const chartH = compact ? 85 : 156;
  const padL = compact ? 26 : 26;
  const padR = 20;
  const padT = compact ? 12 : 20;
  const padB = compact ? 14 : 22;

  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yMax = trend.maxVal || 100;
  const yTicks = [0, 25, 50, 75, 100];
  if (yMax !== 100) {
    const step = Math.ceil(yMax / 4);
    yTicks.splice(0, yTicks.length, 0, step, step * 2, step * 3, step * 4);
  }

  const xInset = 34;
  const usableW = plotW - 2 * xInset;
  const getX = (idx: number) => padL + xInset + (idx / Math.max(1, numPts - 1)) * usableW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const createdCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.created) }));
  const receivedCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.received) }));
  const orderedCoords = points.map((p, i) => ({ x: getX(i), y: getY(p.ordered) }));

  const buildPath = (coords: Array<{ x: number; y: number }>) => {
    if (coords.length === 3) {
      const cp1X = (coords[0].x + coords[1].x) / 2;
      const cp2X = (coords[1].x + coords[2].x) / 2;
      return `M ${coords[0].x} ${coords[0].y} C ${cp1X} ${coords[0].y}, ${cp1X} ${coords[1].y}, ${coords[1].x} ${coords[1].y} C ${cp2X} ${coords[1].y}, ${cp2X} ${coords[2].y}, ${coords[2].x} ${coords[2].y}`;
    }
    return coords.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[idx - 1];
      const cpX = (prev.x + p.x) / 2;
      return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  };

  const createdPathD = buildPath(createdCoords);
  const receivedPathD = buildPath(receivedCoords);
  const orderedPathD = buildPath(orderedCoords);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.52fr 1fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Left Card: Purchase Order Trend */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: compact ? 2 : 6 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
              {trend.title}
            </h2>
            <p style={{ margin: "1px 0 2px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
              {trend.subtitle}
            </p>
            <div style={{ width: 44, height: 2.5, background: "#A00000", borderRadius: 2 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Created</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16A34A", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Received</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#F59E0B", display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>Ordered</span>
            </div>
          </div>
        </div>

        {/* Inner chart plot box */}
        <div
          style={{
            background: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #EAEFF5",
            padding: "4px 6px 4px",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={chartW} height={chartH} style={{ overflow: "visible" }}>
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth={0.8} />
                  <text x={padL - 6} y={y + 3.5} fill="#9CA3AF" fontSize={8.5} fontFamily={FONT} textAnchor="end">
                    {tick}
                  </text>
                </g>
              );
            })}

            {points.map((pt, i) => {
              const x = getX(i);
              return (
                <text key={pt.month} x={x} y={chartH - 4} fill="#6B7280" fontSize={9.5} fontFamily={FONT} textAnchor="middle">
                  {pt.month}
                </text>
              );
            })}

            {/* Curves */}
            <path d={orderedPathD} fill="none" stroke="#F59E0B" strokeWidth={2} />
            <path d={receivedPathD} fill="none" stroke="#16A34A" strokeWidth={2} />
            <path d={createdPathD} fill="none" stroke="#DC2626" strokeWidth={2} />

            {/* Dots */}
            {points.map((_, i) => (
              <g key={`dots-${i}`}>
                <circle cx={orderedCoords[i].x} cy={orderedCoords[i].y} r={3} fill="#F59E0B" />
                <circle cx={receivedCoords[i].x} cy={receivedCoords[i].y} r={3} fill="#16A34A" />
                <circle cx={createdCoords[i].x} cy={createdCoords[i].y} r={3} fill="#DC2626" />
              </g>
            ))}

            {/* Annotation labels: C: val, R: val, O: val */}
            {points.map((pt, i) => {
              const x = getX(i);
              const minY = Math.min(orderedCoords[i].y, receivedCoords[i].y, createdCoords[i].y);
              const topY = Math.max(padT + 22, minY);
              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={x}
                    y={topY - 20}
                    fill="#DC2626"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    C: {pt.created}
                  </text>
                  <text
                    x={x}
                    y={topY - 11}
                    fill="#16A34A"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    R: {pt.received}
                  </text>
                  <text
                    x={x}
                    y={topY - 2}
                    fill="#D97706"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    paintOrder="stroke fill"
                    fontSize={7.5}
                    fontWeight={700}
                    fontFamily={FONT}
                    textAnchor="middle"
                  >
                    O: {pt.ordered}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right Card: Receiving Funnel */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "10px 14px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {funnel.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 8px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {funnel.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 8, flex: 1, justifyContent: "center" }}>
          {funnel.items.map((item) => (
            <div
              key={item.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: compact ? "1px 0" : "4px 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: item.color, display: "inline-block" }} />
                <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11.5, fontWeight: 600, color: "#1F2937" }}>
                  {item.name}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: compact ? 9 : 11, fontWeight: 500, color: "#6B7280" }}>
                {item.pct}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function GoodsReceiptMiddleSectionView({ middle, compact }: { middle: NonNullable<DashboardReport["goodsReceiptMiddleSection"]>; compact?: boolean }) {
  const { qualityBreakdown, vendorVolume } = middle;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1.5fr",
        gap: compact ? 8 : 12,
        marginBottom: compact ? 3 : 12,
        alignItems: "stretch",
      }}
    >
      {/* Quality Breakdown Card */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "12px 16px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {qualityBreakdown.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 10px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {qualityBreakdown.subtitle}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 1 : 2, flex: 1, justifyContent: "center" }}>
          {qualityBreakdown.rows.map((row, idx) => (
            <ProgressBarRowLine key={`${row.label}-${idx}`} row={row} noWrapLabel compact={compact} />
          ))}
        </div>
      </div>

      {/* Vendor Volume (top 5) Card */}
      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          borderTop: "3px solid #A00000",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: compact ? "5px 8px 5px" : "12px 16px 10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
          {vendorVolume.title}
        </h2>
        <p style={{ margin: compact ? "1px 0 2px" : "2px 0 10px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
          {vendorVolume.subtitle}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 1 : 2, flex: 1, justifyContent: "center" }}>
          {vendorVolume.rows.map((row, idx) => (
            <ProgressBarRowLine key={`${row.label}-${idx}`} row={row} noWrapLabel compact={compact} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ReportChartView({ chart, compact }: { chart: NonNullable<DashboardReport["chart"]>; compact?: boolean }) {
  const width = 712;
  const height = compact ? 85 : 156;
  const paddingLeft = 32;
  const paddingRight = 24;
  const paddingTop = compact ? 8 : 12;
  const paddingBottom = compact ? 14 : 18;

  const plotW = width - paddingLeft - paddingRight;
  const plotH = height - paddingTop - paddingBottom;

  const yMax = chart.yTicks[chart.yTicks.length - 1] || 200;
  const xStep = plotW / Math.max(1, chart.weeks.length - 1);

  const getX = (weekIndex: number) => paddingLeft + weekIndex * xStep;
  const getY = (val: number) => paddingTop + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 8,
        borderTop: "3px solid #A00000",
        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
        padding: compact ? "4px 8px 3px" : "8px 12px 6px",
        marginBottom: compact ? 3 : 8,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: compact ? 1 : 2 }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: FONT, fontSize: compact ? 11 : 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
            {chart.title}
          </h2>
          <p style={{ margin: compact ? "1px 0 2px" : "2px 0 4px", fontFamily: FONT, fontSize: compact ? 8 : 10, fontWeight: 400, color: "#6b7280" }}>
            {chart.subtitle}
          </p>
          <div style={{ width: 44, height: 2.5, background: "#A00000", borderRadius: 2 }} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "3px 10px", maxWidth: "68%" }}>
          {chart.series.map((s) => (
            <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.color, display: "inline-block" }} />
              <span style={{ fontFamily: FONT, fontSize: 9.5, fontWeight: 500, color: "#374151" }}>{s.name}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ position: "relative", width, height }}>
        <svg width={width} height={height} style={{ overflow: "visible" }}>
          {/* Y Axis text & guidelines */}
          {chart.yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <text x={paddingLeft - 6} y={y + 3} textAnchor="end" fill="#9ca3af" fontSize="8" fontFamily={FONT}>
                  {tick}
                </text>
                {tick === 0 ? (
                  <line x1={paddingLeft} y1={y} x2={width - paddingRight} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                ) : null}
              </g>
            );
          })}

          {/* Vertical guidelines & X labels */}
          {chart.weeks.map((week, idx) => {
            const x = getX(idx);
            return (
              <g key={week}>
                <line
                  x1={x}
                  y1={paddingTop}
                  x2={x}
                  y2={paddingTop + plotH}
                  stroke="#e5e7eb"
                  strokeWidth="1"
                  strokeDasharray="2,2"
                />
                <text x={x} y={height - 3} textAnchor="middle" fill="#6b7280" fontSize="9" fontWeight="500" fontFamily={FONT}>
                  {week}
                </text>
              </g>
            );
          })}

          {/* Series lines */}
          {chart.series.map((s) => {
            const points = s.hours.map((val, idx) => ({ x: getX(idx), y: getY(val) }));
            const d = points.reduce((acc, p, idx) => {
              if (idx === 0) return `M ${p.x} ${p.y}`;
              const prev = points[idx - 1];
              const cpX = (prev.x + p.x) / 2;
              return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
            }, "");

            return (
              <g key={s.name}>
                <path d={d} fill="none" stroke={s.color} strokeWidth="1.6" strokeLinecap="round" />
                {points.map((p, idx) => (
                  <circle key={idx} cx={p.x} cy={p.y} r="2.8" fill={s.color} stroke="#ffffff" strokeWidth="1.2" />
                ))}
              </g>
            );
          })}

          {/* Tooltip on Week 1 - safely offset to the right of Week 1 points */}
          {chart.tooltip && chart.series.length > 0 ? (
            <g transform={`translate(${getX(0) + 12}, 10)`}>
              <rect
                x="0"
                y="0"
                width="38"
                height={chart.tooltip.items.length * 10 + 4}
                rx="3.5"
                fill="#ffffff"
                stroke="#e5e7eb"
                strokeWidth="1"
                filter="drop-shadow(0 1px 2px rgba(0,0,0,0.08))"
              />
              {chart.tooltip.items.map((it, idx) => (
                <text
                  key={idx}
                  x="5"
                  y={8.5 + idx * 10}
                  fill={it.color}
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily={FONT}
                >
                  {it.initial}: {it.value}
                </text>
              ))}
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}

function SectionHeading({ report, isEmployee }: { report: DashboardReport; isEmployee?: boolean }) {
  return (
    <>
      <h2
        style={{
          margin: 0,
          fontFamily: FONT,
          fontSize: isEmployee ? 13.5 : 15,
          fontWeight: 700,
          letterSpacing: "0.01em",
          lineHeight: 1.2,
          color: "#111827",
        }}
      >
        {report.sectionTitle}
      </h2>
      <p style={{ margin: "2px 0 0", fontFamily: FONT, fontSize: isEmployee ? 10 : 11, fontWeight: 400, color: "#9ca3af" }}>
        {report.sectionSubtitle}
      </p>
      {report.reportType ? (
        <p style={{ margin: "8px 0 0", fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", color: "#374151" }}>
          REPORT TYPE: <span style={{ fontWeight: 500 }}>{report.reportType}</span>
        </p>
      ) : null}
      {report.periodDetail ? (
        <p style={{ margin: "2px 0 0", fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", color: "#374151" }}>
          REPORT PERIOD: <span style={{ fontWeight: 500 }}>{report.periodDetail}</span>
        </p>
      ) : null}
    </>
  );
}

function MachineAddedCard({ data }: { data: ProductionReportData["machineAdded"] }) {
  const chartW = 440;
  const chartH = 138;
  const padL = 28;
  const padR = 16;
  const padT = 14;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yTicks = [30, 25, 20, 15, 10, 5, 0];
  const yMax = data.maxVal && data.maxVal > 30 ? Math.ceil(data.maxVal / 5) * 5 : 30;
  const days = data.days && data.days.length > 0 ? data.days : Array.from({ length: 31 }, (_, i) => i + 1);
  const numDays = days.length;

  const getX = (day: number) => padL + ((day - 1) / Math.max(1, numDays - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const points = data.points && data.points.length > 0 ? data.points : [];
  const coords = points.map((p) => ({ x: getX(p.day), y: getY(p.count), ...p }));

  let pathD = "";
  if (coords.length > 1) {
    pathD = coords.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = coords[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    }, "");
  }

  const shouldShowLabel = (day: number) => {
    if (numDays <= 15) return true;
    return day === 1 || day % 5 === 0 || day === numDays;
  };

  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 10,
        border: "1px solid #E5E7EB",
        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
        padding: "12px 16px 8px",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        height: 204,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: FONT, fontSize: 16, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
            Machine Added
          </h2>
          <div style={{ marginTop: 4, display: "inline-block", borderBottom: "3px solid #B91C1C", paddingBottom: 2 }}>
            <span style={{ fontFamily: FONT, fontSize: 11, fontWeight: 500, color: "#111827" }}>
              {data.monthName || "October"}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#1D4ED8", display: "inline-block" }} />
          <span style={{ fontFamily: FONT, fontSize: 11, fontWeight: 500, color: "#111827" }}>
            {data.monthName || "October"}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, position: "relative" }}>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: "100%", height: "100%", overflow: "visible" }}>
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={`y-${tick}`}>
                <text x={padL - 8} y={y + 3} textAnchor="end" fontFamily={FONT} fontSize={8.5} fill="#9CA3AF">
                  {tick}
                </text>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#F3F4F6" strokeWidth={1} />
              </g>
            );
          })}

          {days.map((day) => {
            const x = getX(day);
            const show = shouldShowLabel(day);
            return (
              <g key={`x-${day}`}>
                <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#F3F4F6" strokeWidth={1} />
                {show ? (
                  <text x={x} y={padT + plotH + 13} textAnchor="middle" fontFamily={FONT} fontSize={8.5} fill="#9CA3AF">
                    {day}
                  </text>
                ) : null}
              </g>
            );
          })}

          {pathD ? <path d={pathD} fill="none" stroke="#1D4ED8" strokeWidth={2.5} strokeLinecap="round" /> : null}

          {coords.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={3.5} fill="#1D4ED8" stroke="#fff" strokeWidth={1.5} />
          ))}
        </svg>
      </div>
    </div>
  );
}

function MachineStatusCard({ data }: { data: ProductionReportData["machineStatus"] }) {
  const cx = 50;
  const cy = 50;
  const r = 36;
  const strokeWidth = 14;
  const circ = 2 * Math.PI * r;

  const totalJobs = data.totalJobs || 0;
  const items =
    data.items && data.items.length > 0
      ? data.items
      : [
          { label: "Completed", percentage: 0, color: "#F59E0B" },
          { label: "In progress", percentage: 0, color: "#2563EB" },
          { label: "Pending", percentage: 100, color: "#9CA3AF" },
        ];

  let cumulativeOffset = 0;
  const slices = items.map((item) => {
    const strokeDasharray = `${(item.percentage / 100) * circ} ${circ}`;
    const strokeDashoffset = -cumulativeOffset;
    cumulativeOffset += (item.percentage / 100) * circ;
    return {
      ...item,
      strokeDasharray,
      strokeDashoffset,
    };
  });

  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 10,
        border: "1px solid #E5E7EB",
        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
        padding: "12px 14px 8px",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        height: 204,
      }}
    >
      <h2 style={{ margin: 0, fontFamily: FONT, fontSize: 16, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>
        Machine Status
      </h2>
      <p style={{ margin: "2px 0 0", fontFamily: FONT, fontSize: 10, fontWeight: 400, color: "#6B7280" }}>
        Live utilization
      </p>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
        <div style={{ position: "relative", width: 94, height: 94, flexShrink: 0 }}>
          <svg viewBox="0 0 100 100" style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}>
            {slices.map((slice, i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill="transparent"
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={slice.strokeDasharray}
                strokeDashoffset={slice.strokeDashoffset}
                strokeLinecap="butt"
              />
            ))}
          </svg>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <span style={{ fontFamily: FONT, fontSize: 16, fontWeight: 800, color: "#111827", lineHeight: 1 }}>
              {totalJobs}
            </span>
            <span style={{ fontFamily: FONT, fontSize: 8.5, fontWeight: 700, color: "#111827", letterSpacing: "0.06em", marginTop: 2 }}>
              JOBS
            </span>
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, justifyContent: "center" }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: item.color, flexShrink: 0 }} />
                <span style={{ fontFamily: FONT, fontSize: 10, fontWeight: 500, color: "#374151", lineHeight: 1.4, whiteSpace: "nowrap" }}>
                  {item.label}
                </span>
              </div>
              <span style={{ fontFamily: FONT, fontSize: 10, fontWeight: 600, color: "#111827", lineHeight: 1.4, flexShrink: 0 }}>
                {item.percentage}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProductionSection1Table({ rows }: { rows: ProductionOutputRow[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <h3 style={{ margin: "0 0 6px", fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
        1. Machine Status & Production Output
      </h3>
      <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #E5E7EB", boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontFamily: FONT, fontSize: 9.5 }}>
          <thead>
            <tr style={{ background: "#8B0000", color: "#FFFFFF" }}>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "13%" }}>Machine</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "13%" }}>Operational state</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "18%" }}>Job</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "11%" }}>Operator ID</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "8%" }}>Target</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "9%" }}>Good parts</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "10%" }}>Actual cycle</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 700, width: "10%" }}>Planned cycle</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "12%" }}>Target attainment</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const state = String(row.operationalState || "").toLowerCase();
              const stateColor = state.includes("active") ? "#16A34A" : state.includes("progress") ? "#D97706" : "#2563EB";
              return (
                <tr
                  key={idx}
                  style={{
                    borderTop: "1px solid #E5E7EB",
                    background: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                    height: 23,
                  }}
                >
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827", fontWeight: 500 }}>{row.machine}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: stateColor, fontWeight: 600 }}>{row.operationalState}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#374151" }}>{row.job}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#374151" }}>{row.operatorId}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#111827" }}>{row.target}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#111827" }}>{row.goodParts}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#374151" }}>{row.actualCycle}</td>
                  <td style={{ padding: "4px 6px", textAlign: "center", color: "#374151" }}>{row.plannedCycle}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827", fontWeight: 500 }}>{row.targetAttainment}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductionSection2Table({ rows }: { rows: ProductionScrapRow[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <h3 style={{ margin: "0 0 6px", fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
        2. Scrap & Quality Yield
      </h3>
      <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #E5E7EB", boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontFamily: FONT, fontSize: 9.5 }}>
          <thead>
            <tr style={{ background: "#000000", color: "#FFFFFF" }}>
              <th style={{ padding: "6px 10px", textAlign: "center", fontWeight: 700, width: "22%" }}>Job</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "15%" }}>Total Produced</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "15%" }}>Good Parts</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "15%" }}>Scrap Quantity</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "18%" }}>Scrap Reason Code</th>
              <th style={{ padding: "6px 10px", textAlign: "center", fontWeight: 700, width: "15%" }}>Net Yield</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={idx}
                style={{
                  borderTop: "1px solid #E5E7EB",
                  background: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                  height: 23,
                }}
              >
                <td style={{ padding: "4px 10px", textAlign: "center", color: "#111827", fontWeight: 500 }}>{row.job}</td>
                <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827" }}>{row.totalProduced}</td>
                <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827" }}>{row.goodParts}</td>
                <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827" }}>{row.scrapQuantity}</td>
                <td style={{ padding: "4px 8px", textAlign: "center", color: "#374151" }}>{row.scrapReasonCode}</td>
                <td style={{ padding: "4px 10px", textAlign: "center", color: "#111827", fontWeight: 500 }}>{row.netYield}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductionSection3Table({ rows }: { rows: ProductionToolingRow[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <h3 style={{ margin: "0 0 6px", fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
        3. Tooling Usage & Serial Tracking
      </h3>
      <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #E5E7EB", boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontFamily: FONT, fontSize: 9.5 }}>
          <thead>
            <tr style={{ background: "#8B0000", color: "#FFFFFF" }}>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "12%" }}>Job</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "17%" }}>BOM Tool Required</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "17%" }}>Tool Assigned</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "13%" }}>Barcode ID</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "15%" }}>Cycles Used</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "12%" }}>Tool Status</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "14%" }}>Return</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const status = String(row.toolStatus || "").toLowerCase();
              const statusColor = status.includes("broken") ? "#DC2626" : "#2563EB";
              return (
                <tr
                  key={idx}
                  style={{
                    borderTop: "1px solid #E5E7EB",
                    background: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                    height: 24,
                  }}
                >
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827", fontWeight: 500 }}>{row.job}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#374151" }}>{row.bomToolRequired}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#374151" }}>{row.toolAssigned}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#374151" }}>{row.barcodeId}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827" }}>{row.cyclesUsed}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: statusColor, fontWeight: 600 }}>{row.toolStatus}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center", color: "#111827" }}>{row.returnStatus}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductionSection4Table({ rows }: { rows: ProductionExceptionRow[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <h3 style={{ margin: "0 0 6px", fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
        4. Exceptions & Follow-up
      </h3>
      <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #E5E7EB", boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontFamily: FONT, fontSize: 9.5 }}>
          <thead>
            <tr style={{ background: "#000000", color: "#FFFFFF" }}>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "10%" }}>Priority</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "11%" }}>Machine</th>
              <th style={{ padding: "6px 10px", textAlign: "left", fontWeight: 700, width: "35%" }}>Exception</th>
              <th style={{ padding: "6px 10px", textAlign: "left", fontWeight: 700, width: "28%" }}>Recommended follow-up</th>
              <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, width: "16%" }}>Owner</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={idx}
                style={{
                  borderTop: "1px solid #E5E7EB",
                  background: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                }}
              >
                <td style={{ padding: "6px 8px", textAlign: "center", color: "#111827", fontWeight: 600 }}>{row.priority}</td>
                <td style={{ padding: "6px 8px", textAlign: "center", color: "#111827" }}>{row.machine}</td>
                <td style={{ padding: "6px 10px", textAlign: "left", color: "#374151", lineHeight: 1.35 }}>{row.exception}</td>
                <td style={{ padding: "6px 10px", textAlign: "left", color: "#374151", lineHeight: 1.35 }}>{row.recommendedFollowUp}</td>
                <td style={{ padding: "6px 8px", textAlign: "center", color: "#374151" }}>{row.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductionReportSheet(props: Props) {
  const { report, ampracoreMarkSrc, ampracoreMarkWidth = 27, ampracoreMarkHeight = 22 } = props;
  const prod = report.productionData!;

  return (
    <div data-dashboard-report>
      {/* PAGE 1 */}
      <div
        data-dashboard-report-page
        style={{
          width: PAGE_WIDTH,
          height: PAGE_HEIGHT,
          maxHeight: PAGE_HEIGHT,
          boxSizing: "border-box",
          position: "relative",
          background: "#fff",
          color: "#111827",
          fontFamily: FONT,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <img
          src={bodyBg}
          alt=""
          width={PAGE_WIDTH}
          height={PAGE_HEIGHT}
          style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        />
        <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", flex: 1, height: "100%", boxSizing: "border-box" }}>
          <ReportHeader {...props} />
          <main style={{ padding: "14px 28px 8px", flex: 1, display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1.75fr 1fr", gap: 12, alignItems: "stretch" }}>
              <MachineAddedCard data={prod.machineAdded} />
              <MachineStatusCard data={prod.machineStatus} />
            </div>

            <ProductionSection1Table rows={prod.outputTable.rows} />
            <ProductionSection2Table rows={prod.scrapTable.rows} />
          </main>
          <ReportFooter
            markSrc={ampracoreMarkSrc}
            markWidth={ampracoreMarkWidth}
            markHeight={ampracoreMarkHeight}
            page={1}
            pages={2}
            reportType="PRODUCTION REPORT"
          />
        </div>
      </div>

      {/* PAGE 2 */}
      <div
        data-dashboard-report-page
        style={{
          width: PAGE_WIDTH,
          height: PAGE_HEIGHT,
          maxHeight: PAGE_HEIGHT,
          boxSizing: "border-box",
          position: "relative",
          background: "#fff",
          color: "#111827",
          fontFamily: FONT,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <img
          src={bodyBg}
          alt=""
          width={PAGE_WIDTH}
          height={PAGE_HEIGHT}
          style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        />
        <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", flex: 1, height: "100%", boxSizing: "border-box" }}>
          <ReportHeader {...props} />
          <main style={{ padding: "18px 28px 8px", flex: 1, display: "flex", flexDirection: "column", gap: 16, boxSizing: "border-box" }}>
            <ProductionSection3Table rows={prod.toolingTable.rows} />
            <ProductionSection4Table rows={prod.exceptionsTable.rows} />
          </main>
          <ReportFooter
            markSrc={ampracoreMarkSrc}
            markWidth={ampracoreMarkWidth}
            markHeight={ampracoreMarkHeight}
            page={2}
            pages={2}
            reportType="PRODUCTION REPORT"
          />
        </div>
      </div>
    </div>
  );
}

function getSectionDisplayTitle(section: DashboardReport): string {
  const map: Record<string, string> = {
    customer: "Customer Analytics",
    quotation: "Quotations Analytics",
    "sales-order": "Sales Order Analytics",
    vendor: "Vendor Analytics",
    "purchase-order": "Purchase Order Analytics",
    rfq: "RFQ Analytics",
    "goods-receipt": "Goods Received Analytics",
    "goods-received": "Goods Received Analytics",
    contract: "Contract Analytics",
    jobs: "Jobs Analytics",
    job: "Jobs Analytics",
    calendar: "Calendar Analytics",
    machine: "Machine Analytics",
    scheduling: "Machine Analytics",
    employee: "Employee Analytics",
    "clock-in": "Clock in Analytics",
    invoice: "Invoice Management Analytics",
  };
  return map[section.id] || section.title;
}

function estimateCardHeight(card: DashboardReportCard): number {
  const base = 56; // card padding (14 + 12 = 26) + title (20) + title margin (10)
  if (card.kind === "progressBar") {
    return base + Math.max(1, card.rows.length) * 25;
  }
  if (card.kind === "attendance") {
    return base + Math.max(1, card.rows.length) * 26;
  }
  if (card.kind === "grid2" || card.kind === "grid3") {
    const numRows = Math.ceil(card.rows.length / (card.kind === "grid3" ? 3 : 2));
    return base + Math.max(3, numRows) * 22;
  }
  if (card.kind === "weekMatrix") {
    const numMatrixRows = card.matrixRows ? card.matrixRows.length : Math.max(card.rows.length, 3);
    return base + numMatrixRows * 40;
  }
  return base + Math.max(1, card.rows.length) * 24;
}

function estimateCardRowHeight(row: DashboardReportCard[]): number {
  let maxH = 100;
  for (const card of row) {
    const h = estimateCardHeight(card);
    if (h > maxH) maxH = h;
  }
  return maxH + 12;
}

function estimateSectionTopHeight(section: DashboardReport): number {
  let h = 28; // Section title + margins
  h += 26; // Container padding & border

  if (section.glance && section.glance.length > 0) {
    h += 66 + 10; // Glance card height + gap
  }

  if (
    section.customerMiddleSection ||
    section.vendorMiddleSection ||
    section.quotationMiddleSection ||
    section.salesOrderMiddleSection ||
    section.rfqMiddleSection ||
    section.purchaseOrderMiddleSection ||
    section.goodsReceiptMiddleSection
  ) {
    h += 225 + 10;
  } else if (section.chart) {
    h += 205 + 10;
  }

  return h;
}

export interface PageSectionPart {
  section: DashboardReport;
  includeTop: boolean;
  cardRows: DashboardReportCard[][];
  isContinued: boolean;
}

function splitSectionCardRows(section: DashboardReport): DashboardReportCard[][] {
  const columns = section.columns ?? 3;
  const cardRows: DashboardReportCard[][] = [];
  let currentRow: DashboardReportCard[] = [];
  let currentCols = 0;

  for (const card of section.cards) {
    const cardSpan = Math.min(columns, Math.max(1, card.span || 1));
    if (currentCols + cardSpan > columns) {
      if (currentRow.length > 0) cardRows.push(currentRow);
      currentRow = [];
      currentCols = 0;
    }
    currentRow.push(card);
    currentCols += cardSpan;
    if (currentCols >= columns) {
      cardRows.push(currentRow);
      currentRow = [];
      currentCols = 0;
    }
  }
  if (currentRow.length > 0) {
    cardRows.push(currentRow);
  }
  return cardRows;
}

function packMasterPages(sections: DashboardReport[]): PageSectionPart[][] {
  const pages: PageSectionPart[][] = [];
  let currentPageParts: PageSectionPart[] = [];
  let currentUsedHeight = 0;

  // Realistic budgets: Page 1 has 872px available, Page 2+ has 1040px available
  const PAGE_1_BUDGET = 830;
  const PAGE_N_BUDGET = 950;

  for (const section of sections) {
    const isEmployee = section.id === "employee";

    // Start employee on a fresh page if current page already has content
    if (isEmployee && currentPageParts.length > 0) {
      pages.push(currentPageParts);
      currentPageParts = [];
      currentUsedHeight = 0;
    }

    const allCardRows = splitSectionCardRows(section);
    const topH = estimateSectionTopHeight(section);
    const firstRowH = allCardRows.length > 0 ? estimateCardRowHeight(allCardRows[0]) : 0;
    let isFirstPage = pages.length === 0 && currentPageParts.length === 0;
    let budget = isFirstPage ? PAGE_1_BUDGET : PAGE_N_BUDGET;

    const totalSectionH = topH + allCardRows.reduce((sum, r) => sum + estimateCardRowHeight(r), 0);
    const remainingSpace = budget - currentUsedHeight;

    // A section should start on a fresh page if:
    // 1. Not even its top AND first card row can fit, OR
    // 2. The section does not fit completely and the remaining space is too cramped (< 380px)
    //    which would cause it to be cut after only a tiny glance/row instead of a balanced display.
    const shouldStartOnFreshPage =
      currentPageParts.length > 0 &&
      (currentUsedHeight + topH + firstRowH > budget ||
        (totalSectionH > remainingSpace && remainingSpace < 380));

    if (shouldStartOnFreshPage) {
      pages.push(currentPageParts);
      currentPageParts = [];
      currentUsedHeight = 0;
      isFirstPage = false;
      budget = PAGE_N_BUDGET;
    }

    let remainingCardRows = [...allCardRows];
    let cardRowsForThisPage: DashboardReportCard[][] = [];

    currentUsedHeight += topH;

    // Pack as many card rows as possible into this page
    while (remainingCardRows.length > 0) {
      const nextRow = remainingCardRows[0];
      const nextRowH = estimateCardRowHeight(nextRow);

      if (currentUsedHeight + nextRowH <= budget) {
        cardRowsForThisPage.push(nextRow);
        currentUsedHeight += nextRowH;
        remainingCardRows.shift();
      } else {
        break;
      }
    }

    currentPageParts.push({
      section,
      includeTop: true,
      cardRows: cardRowsForThisPage,
      isContinued: false,
    });

    // If any card rows remain that couldn't fit, flow them onto subsequent pages
    while (remainingCardRows.length > 0) {
      pages.push(currentPageParts);
      currentPageParts = [];
      currentUsedHeight = 0;
      isFirstPage = false;
      budget = PAGE_N_BUDGET;

      const continuedOverhead = 28 + 26; // title + container padding
      currentUsedHeight += continuedOverhead;

      const continuedRowsForPage: DashboardReportCard[][] = [];
      while (remainingCardRows.length > 0) {
        const nextRow = remainingCardRows[0];
        const nextRowH = estimateCardRowHeight(nextRow);

        if (currentUsedHeight + nextRowH <= budget || continuedRowsForPage.length === 0) {
          continuedRowsForPage.push(nextRow);
          currentUsedHeight += nextRowH;
          remainingCardRows.shift();
        } else {
          break;
        }
      }

      currentPageParts.push({
        section,
        includeTop: false,
        cardRows: continuedRowsForPage,
        isContinued: true,
      });
    }
  }

  if (currentPageParts.length > 0) {
    pages.push(currentPageParts);
  }

  return pages;
}

const MasterSectionPartView: React.FC<{ part: PageSectionPart }> = ({ part }) => {
  const { section, includeTop, cardRows, isContinued } = part;
  const isEmployee = section.id === "employee";
  const isCustomer = section.id === "customer";
  const isVendor = section.id === "vendor";
  const isQuotation = section.id === "quotation";
  const isSalesOrder = section.id === "sales-order";
  const isRfq = section.id === "rfq";
  const isClockIn = section.id === "clock-in";
  const isPurchaseOrder = section.id === "purchase-order";
  const isJobs = section.id === "jobs" || section.id === "job";
  const isContract = section.id === "contract";
  const isInvoice = section.id === "invoice";
  const isGoodsReceipt = section.id === "goods-receipt" || section.id === "goods-received";
  const isCalendar = section.id === "calendar";

  const columns = section.columns ?? 3;
  const glanceColumns = Math.max(section.glance.length, 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div
        style={{
          fontFamily: FONT,
          fontSize: 16,
          fontWeight: 800,
          color: "#111827",
          letterSpacing: "-0.01em",
          margin: "4px 0 2px 0",
          display: "flex",
          alignItems: "baseline",
          gap: 6,
        }}
      >
        <span>{getSectionDisplayTitle(section)}</span>
        {isContinued ? (
          <span style={{ fontSize: 11.5, fontWeight: 500, color: "#6B7280" }}>(Continued)</span>
        ) : null}
      </div>

      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          border: "1px solid #E5E7EB",
          borderTop: "3.5px solid #DC2626",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
          padding: "12px 14px 10px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {includeTop ? (
          <>
            {section.glance && section.glance.length > 0 ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${glanceColumns}, 1fr)`,
                  gap: 10,
                }}
              >
                {section.glance.map((card) => (
                  <div
                    key={card.label}
                    style={{
                      background: card.tint,
                      borderTop: `3px solid ${card.accent}`,
                      borderRadius: 6,
                      padding: "8px 10px 6px",
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      style={{
                        fontFamily: FONT,
                        fontSize: glanceColumns > 4 ? 16 : 19,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: "#111827",
                      }}
                    >
                      {card.value}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: FONT,
                        fontSize: 9.5,
                        fontWeight: 700,
                        lineHeight: 1.15,
                        color: "#111827",
                      }}
                    >
                      {card.label}
                    </div>
                    {card.hint ? (
                      <div style={{ marginTop: 2, fontFamily: FONT, fontSize: 8.5, fontWeight: 400, color: "#6b7280" }}>
                        {card.hint}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {section.chart ? <ReportChartView chart={section.chart} /> : null}
            {section.customerMiddleSection ? <CustomerMiddleSectionView middle={section.customerMiddleSection} /> : null}
            {section.vendorMiddleSection ? <VendorMiddleSectionView middle={section.vendorMiddleSection} /> : null}
            {section.quotationMiddleSection ? <QuotationMiddleSectionView middle={section.quotationMiddleSection} /> : null}
            {section.salesOrderMiddleSection ? <SalesOrderMiddleSectionView middle={section.salesOrderMiddleSection} /> : null}
            {section.rfqMiddleSection ? <RfqMiddleSectionView middle={section.rfqMiddleSection} /> : null}
            {section.purchaseOrderMiddleSection ? <PurchaseOrderMiddleSectionView middle={section.purchaseOrderMiddleSection} /> : null}
            {section.goodsReceiptMiddleSection ? <GoodsReceiptMiddleSectionView middle={section.goodsReceiptMiddleSection} /> : null}
          </>
        ) : null}

        {cardRows.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {cardRows.map((row, rIdx) => (
              <div
                key={rIdx}
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${columns}, 1fr)`,
                  gap: 10,
                  alignItems: "stretch",
                }}
              >
                {row.map((card, cIdx) =>
                  card.rows.length === 0 && !card.matrixRows ? (
                    <div key={cIdx} />
                  ) : (
                    <ReportCardView
                      key={cIdx}
                      card={card}
                      isEmployee={isEmployee}
                      isCustomer={isCustomer}
                      isVendor={isVendor}
                      isQuotation={isQuotation}
                      isSalesOrder={isSalesOrder}
                      isRfq={isRfq}
                      isClockIn={isClockIn}
                      isPurchaseOrder={isPurchaseOrder}
                      isJobs={isJobs}
                      isContract={isContract}
                      isInvoice={isInvoice}
                      isGoodsReceipt={isGoodsReceipt}
                      isCalendar={isCalendar}
                    />
                  )
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const DashboardReportSheet: React.FC<Props> = (props) => {
  const { report, ampracoreMarkSrc, ampracoreMarkWidth = 27, ampracoreMarkHeight = 22 } = props;
  if (report.sections && report.sections.length > 0) {
    const sectionPages = packMasterPages(report.sections);
    return (
      <div data-dashboard-report>
        {sectionPages.map((pageParts, pageIndex) => {
          const isFirstPage = pageIndex === 0;
          return (
            <div
              key={`master-page-${pageIndex}`}
              data-dashboard-report-page
              style={{
                width: PAGE_WIDTH,
                height: PAGE_HEIGHT,
                maxHeight: PAGE_HEIGHT,
                boxSizing: "border-box",
                position: "relative",
                background: "#fff",
                color: "#111827",
                fontFamily: FONT,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              <img
                src={bodyBg}
                alt=""
                width={PAGE_WIDTH}
                height={PAGE_HEIGHT}
                style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}
              />
              <div
                style={{
                  position: "relative",
                  zIndex: 1,
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  height: "100%",
                  boxSizing: "border-box",
                }}
              >
                {isFirstPage ? (
                  <ReportHeader {...props} report={report} />
                ) : (
                  <div style={{ height: 24, flexShrink: 0 }} />
                )}
                <main
                  style={{
                    padding: isFirstPage ? "8px 24px 8px" : "4px 24px 8px",
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    gap: 12,
                  }}
                >
                  {pageParts.map((part, pIdx) => (
                    <MasterSectionPartView key={`${part.section.id}-${part.isContinued ? "cont" : "top"}-${pIdx}`} part={part} />
                  ))}
                </main>
                <ReportFooter
                  markSrc={ampracoreMarkSrc}
                  markWidth={ampracoreMarkWidth}
                  markHeight={ampracoreMarkHeight}
                  page={pageIndex + 1}
                  pages={sectionPages.length}
                  reportType={report.reportType || "STRATEGIC INNOVATIONS REPORT"}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (report.productionData) {
    return <ProductionReportSheet {...props} />;
  }
  const columns = report.columns ?? 3;
  const pages = packCardRows(report);
  const glanceColumns = Math.max(report.glance.length, 1);
  const isEmployee = report.id === "employee";
  const isCustomer = report.id === "customer";
  const isVendor = report.id === "vendor";
  const isQuotation = report.id === "quotation";
  const isSalesOrder = report.id === "sales-order";
  const isRfq = report.id === "rfq";
  const isClockIn = report.id === "clock-in";
  const isPurchaseOrder = report.id === "purchase-order";
  const isJobs = report.id === "jobs" || report.id === "job";
  const isContract = report.id === "contract";
  const isInvoice = report.id === "invoice";
  const isGoodsReceipt = report.id === "goods-receipt" || report.id === "goods-received";
  const isCalendar = report.id === "calendar";

  return (
    <div data-dashboard-report>
      {pages.map((cardRows, pageIndex) => {
        const first = pageIndex === 0;
        const content = (
          <>
            {first ? (
              <>
                <p
                  style={{
                    margin: "0 0 10px",
                    fontFamily: FONT,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.1em",
                    color: "#6b7280",
                  }}
                >
                  AT A GLANCE
                </p>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${glanceColumns}, 1fr)`,
                    gap: 12,
                    marginBottom: 16,
                  }}
                >
                  {report.glance.map((card) => (
                    <div
                      key={card.label}
                      style={{
                        background: card.tint,
                        borderTop: `4px solid ${card.accent}`,
                        borderRadius: 8,
                        padding: "14px 14px 12px",
                        boxSizing: "border-box",
                      }}
                    >
                      <div
                        style={{
                          fontFamily: FONT,
                          fontSize: glanceColumns > 4 ? (String(card.value).length > 6 ? 18 : 22) : 28,
                          fontWeight: 700,
                          lineHeight: 1,
                          color: "#111827",
                        }}
                      >
                        {card.value}
                      </div>
                      <div
                        style={{
                          marginTop: 8,
                          fontFamily: FONT,
                          fontSize: 11,
                          fontWeight: 700,
                          lineHeight: 1.25,
                          color: "#111827",
                        }}
                      >
                        {card.label}
                      </div>
                      {card.hint ? (
                        <div style={{ marginTop: 3, fontFamily: FONT, fontSize: 10, fontWeight: 400, lineHeight: 1.3, color: "#6b7280" }}>
                          {card.hint}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {first && report.chart ? <ReportChartView chart={report.chart} /> : null}

            {first && report.customerMiddleSection ? (
              <CustomerMiddleSectionView middle={report.customerMiddleSection} />
            ) : null}

            {first && report.vendorMiddleSection ? (
              <VendorMiddleSectionView middle={report.vendorMiddleSection} />
            ) : null}

            {first && report.quotationMiddleSection ? (
              <QuotationMiddleSectionView middle={report.quotationMiddleSection} />
            ) : null}

            {first && report.salesOrderMiddleSection ? (
              <SalesOrderMiddleSectionView middle={report.salesOrderMiddleSection} />
            ) : null}

            {first && report.rfqMiddleSection ? (
              <RfqMiddleSectionView middle={report.rfqMiddleSection} />
            ) : null}

            {first && report.purchaseOrderMiddleSection ? (
              <PurchaseOrderMiddleSectionView middle={report.purchaseOrderMiddleSection} />
            ) : null}

            {first && report.goodsReceiptMiddleSection ? (
              <GoodsReceiptMiddleSectionView middle={report.goodsReceiptMiddleSection} />
            ) : null}

            {report.framedSection ? (
              <div
                style={{
                  background: "#fff",
                  borderRadius: 10,
                  borderTop: "3.5px solid #A00000",
                  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)",
                  padding: "16px 16px 14px",
                  boxSizing: "border-box",
                }}
              >
                {first ? <SectionHeading report={report} isEmployee={isEmployee} /> : null}
                <div style={{ marginTop: first ? 12 : 0, display: "flex", flexDirection: "column", gap: ROW_GAP }}>
                  {cardRows.map((row, rowIndex) => (
                    <div
                      key={`${pageIndex}-${rowIndex}`}
                      style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 12, alignItems: "stretch" }}
                    >
                      {row.map((card, column) =>
                        card.rows.length === 0 && !card.matrixRows ? (
                          <div key={`${pageIndex}-${rowIndex}-${column}`} />
                        ) : (
                          <ReportCardView
                            key={`${pageIndex}-${rowIndex}-${card.title}`}
                            card={card}
                            isEmployee={isEmployee}
                            isCustomer={isCustomer}
                            isVendor={isVendor}
                            isQuotation={isQuotation}
                            isSalesOrder={isSalesOrder}
                            isRfq={isRfq}
                            isClockIn={isClockIn}
                            isPurchaseOrder={isPurchaseOrder}
                            isJobs={isJobs}
                            isContract={isContract}
                            isInvoice={isInvoice}
                            isGoodsReceipt={isGoodsReceipt}
                            isCalendar={isCalendar}
                          />
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {first ? (
                  <div style={{ marginBottom: 12 }}>
                    <SectionHeading report={report} isEmployee={isEmployee} />
                  </div>
                ) : null}
                <div style={{ display: "flex", flexDirection: "column", gap: ROW_GAP }}>
                  {cardRows.map((row, rowIndex) => (
                    <div
                      key={`${pageIndex}-${rowIndex}`}
                      style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 12, alignItems: "stretch" }}
                    >
                      {row.map((card, column) =>
                        card.rows.length === 0 && !card.matrixRows ? (
                          <div key={`${pageIndex}-${rowIndex}-${column}`} />
                        ) : (
                          <ReportCardView
                            key={`${pageIndex}-${rowIndex}-${card.title}`}
                            card={card}
                            isEmployee={isEmployee}
                            isCustomer={isCustomer}
                            isVendor={isVendor}
                            isQuotation={isQuotation}
                            isSalesOrder={isSalesOrder}
                            isRfq={isRfq}
                            isClockIn={isClockIn}
                            isPurchaseOrder={isPurchaseOrder}
                            isJobs={isJobs}
                            isContract={isContract}
                            isInvoice={isInvoice}
                            isGoodsReceipt={isGoodsReceipt}
                            isCalendar={isCalendar}
                          />
                        )
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        );

        return (
          <div
            key={pageIndex}
            data-dashboard-report-page
            style={{
              width: PAGE_WIDTH,
              height: PAGE_HEIGHT,
              maxHeight: PAGE_HEIGHT,
              boxSizing: "border-box",
              position: "relative",
              background: "#fff",
              color: "#111827",
              fontFamily: FONT,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <img
              src={bodyBg}
              alt=""
              width={PAGE_WIDTH}
              height={PAGE_HEIGHT}
              style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            />
            <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", flex: 1, height: "100%", boxSizing: "border-box" }}>
              <ReportHeader {...props} />
              <main style={{ padding: "18px 28px 8px", flex: 1, display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
                {content}
              </main>
              <ReportFooter
                markSrc={ampracoreMarkSrc}
                markWidth={ampracoreMarkWidth}
                markHeight={ampracoreMarkHeight}
                page={pageIndex + 1}
                pages={pages.length}
                reportType={report.reportType || (report.id === "customer" ? "CUSTOMER ANALYTICS" : report.id === "vendor" ? "VENDOR ANALYTICS" : report.id === "quotation" ? "QUOTATIONS ANALYTICS" : report.id === "sales-order" ? "SALES ORDER ANALYTICS" : report.id === "rfq" ? "RFQ ANALYTICS" : report.id === "purchase-order" ? "PURCHASE ORDER ANALYTICS" : report.id === "jobs" || report.id === "job" ? "JOBS ANALYTICS" : report.id === "employee" ? "EMPLOYEE ANALYTICS" : report.id === "clock-in" ? "CLOCK-IN / OUT ANALYTICS" : report.id === "contract" ? "CONTRACT REVIEW ANALYTICS" : report.id === "invoice" ? "INVOICE MANAGEMENT ANALYTICS" : report.id === "goods-receipt" || report.id === "goods-received" ? "GOOD RECEIPT ANALYTICS" : report.id === "calendar" ? "CALENDAR ANALYTICS" : report.id === "machine" || report.id === "scheduling" ? "MACHINE ANALYTICS" : "JOBS ANALYTICS")}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
