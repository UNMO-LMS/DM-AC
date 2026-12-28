import React, { useMemo } from "react";
import siWordmarkLogo from "../../../assets/si-wordmark-logo.png";
import type { JobNcrFormData } from "../../../types/ncr.types";

interface Props {
  data: JobNcrFormData;
  /** When true, adds subtle page-break visual gap & page badge for the live preview. */
  previewMode?: boolean;
}

const ROSE_BG = "#F4DFDF";
const RED_BANNER = "#C00000";
const BORDER = "1.5px solid #000000";

const PAGE_WIDTH_PX = 794;
const PAGE_HEIGHT_PX = 1123;
const PAD_TOP = 36;
const PAD_SIDE = 52;
const PAD_BOTTOM = 32;
const FOOTER_HEIGHT = 36;
const USABLE_PAGE_HEIGHT = PAGE_HEIGHT_PX - PAD_TOP - PAD_BOTTOM - FOOTER_HEIGHT; // ~1019px

const verticalSectionCellStyle: React.CSSProperties = {
  width: "28px",
  minWidth: "28px",
  backgroundColor: ROSE_BG,
  borderRight: BORDER,
  verticalAlign: "middle",
  textAlign: "center",
  padding: "4px 2px",
};

const VerticalSectionLabel: React.FC<{ label: string }> = ({ label }) => (
  <svg
    width="18"
    height="66"
    viewBox="0 0 18 66"
    style={{ display: "block", margin: "0 auto" }}
    aria-label={label}
  >
    <text
      x="9"
      y="33"
      transform="rotate(-90 9 33)"
      textAnchor="middle"
      dominantBaseline="central"
      fill="#000000"
      fontFamily="Arial, Helvetica, sans-serif"
      fontSize="10.5"
      fontWeight="700"
      letterSpacing="0.3"
    >
      {label}
    </text>
  </svg>
);

const s1LabelCellStyle: React.CSSProperties = {
  backgroundColor: ROSE_BG,
  fontWeight: 700,
  fontStyle: "italic",
  fontSize: "10.5px",
  color: "#000000",
  padding: "5px 8px",
  borderRight: BORDER,
  borderBottom: BORDER,
  textAlign: "left",
  verticalAlign: "middle",
  width: "18%",
};

const s1ValueCellStyle: React.CSSProperties = {
  backgroundColor: "#FFFFFF",
  fontWeight: 400,
  fontSize: "10.5px",
  color: "#000000",
  padding: "4px 8px",
  borderRight: BORDER,
  borderBottom: BORDER,
  textAlign: "center",
  verticalAlign: "middle",
  whiteSpace: "pre-line",
  lineHeight: 1.35,
  width: "32%",
};

const sectionHeaderCellStyle: React.CSSProperties = {
  backgroundColor: ROSE_BG,
  fontWeight: 700,
  fontStyle: "italic",
  fontSize: "10.5px",
  color: "#000000",
  padding: "5px 8px",
  borderBottom: BORDER,
  textAlign: "center",
  verticalAlign: "middle",
};

const sectionBodyCellStyle: React.CSSProperties = {
  backgroundColor: "#FFFFFF",
  fontWeight: 400,
  fontSize: "10.5px",
  color: "#000000",
  padding: "6px 8px",
  textAlign: "left",
  verticalAlign: "top",
  whiteSpace: "pre-wrap",
  lineHeight: "15px",
};

/** Wrap raw text into visual lines matching ~640px inner box width at 10.5px Arial. */
function wrapTextToLines(text: string, maxCharsPerLine = 108): string[] {
  if (!text) return [];
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push("");
      continue;
    }
    let remaining = para;
    while (remaining.length > maxCharsPerLine) {
      let breakIdx = remaining.lastIndexOf(" ", maxCharsPerLine);
      if (breakIdx <= 0) breakIdx = maxCharsPerLine;
      lines.push(remaining.slice(0, breakIdx));
      remaining = remaining.slice(breakIdx).trimStart();
    }
    lines.push(remaining);
  }
  return lines;
}

type PageBlock =
  | { kind: "header-section1" }
  | {
      kind: "narrative";
      sectionLabel: string;
      title: string;
      text: string;
      minBodyHeight: number;
      isContinuation?: boolean;
    }
  | { kind: "section6" };

function estimateSection1Height(data: JobNcrFormData): number {
  const partLines = Math.max(
    1,
    (data.partDrgNo || "").split(/\r?\n/).length,
    (data.partDescription || "").split(/\r?\n/).length
  );
  const jobLines = Math.max(1, (data.jobNo || "").split(/\r?\n/).length);
  const qtyLines = Math.max(
    1,
    (data.quantityAffected || "").split(/\r?\n/).length,
    (data.quantityInBatch || "").split(/\r?\n/).length
  );
  const extraLines = Math.max(0, partLines - 1) + Math.max(0, jobLines - 1) + Math.max(0, qtyLines - 1);
  // Header (56) + Banner (58) + Section 1 base (210) + gap (16)
  return 340 + extraLines * 15;
}

function paginateNcrBlocks(data: JobNcrFormData): PageBlock[][] {
  const pages: PageBlock[][] = [[]];
  let usedPx = 0;

  const pushNewPage = () => {
    pages.push([]);
    usedPx = 0;
  };

  // 1. Header + Section 1 always starts on Page 1
  pages[0].push({ kind: "header-section1" });
  usedPx += estimateSection1Height(data);

  // 2. Narrative Sections 2–5: fill remaining space on current page, then spill remainder to next page(s)
  const narrativeSections = [
    { sectionLabel: "SECTION 2", title: "Detailed description of non conformity", text: data.detailedDescription || "" },
    { sectionLabel: "SECTION 3", title: "Containment Action(s)", text: data.containmentActions || "" },
    { sectionLabel: "SECTION 4", title: "Root Cause(s)", text: data.rootCauses || "" },
    { sectionLabel: "SECTION 5", title: "Corrective Action(s)", text: data.correctiveActions || "" },
  ];

  const LINE_H = 15;
  const HEADER_AND_PADDING = 28 + 12 + 16; // header row (28) + body v-pad (12) + marginBottom (16)
  const MIN_BODY_H = 90; // ~6 lines minimum when empty/short

  for (const sec of narrativeSections) {
    const wrapped = wrapTextToLines(sec.text);
    const totalLines = wrapped.length;

    if (totalLines === 0) {
      const boxH = HEADER_AND_PADDING + MIN_BODY_H;
      if (usedPx > 0 && usedPx + boxH > USABLE_PAGE_HEIGHT) {
        pushNewPage();
      }
      pages[pages.length - 1].push({
        kind: "narrative",
        sectionLabel: sec.sectionLabel,
        title: sec.title,
        text: "",
        minBodyHeight: MIN_BODY_H,
      });
      usedPx += boxH;
      continue;
    }

    let lineCursor = 0;
    let isContinuation = false;

    while (lineCursor < totalLines) {
      const remainingPx = USABLE_PAGE_HEIGHT - usedPx;
      // Need at least header + padding + 2 lines (~85px) to start/continue on this page
      const minFitPx = HEADER_AND_PADDING + LINE_H * 2;
      if (usedPx > 0 && remainingPx < minFitPx) {
        pushNewPage();
        continue;
      }

      const maxLinesHere = Math.max(
        2,
        Math.floor((USABLE_PAGE_HEIGHT - usedPx - HEADER_AND_PADDING) / LINE_H)
      );
      const slice = wrapped.slice(lineCursor, lineCursor + maxLinesHere);
      const bodyH = Math.max(isContinuation ? 40 : MIN_BODY_H, slice.length * LINE_H);

      pages[pages.length - 1].push({
        kind: "narrative",
        sectionLabel: sec.sectionLabel,
        title: isContinuation ? `${sec.title} (cont.)` : sec.title,
        text: slice.join("\n"),
        minBodyHeight: bodyH,
        isContinuation,
      });

      usedPx += HEADER_AND_PADDING + bodyH;
      lineCursor += slice.length;
      if (lineCursor < totalLines) {
        isContinuation = true;
        pushNewPage();
      }
    }
  }

  // 3. Section 6 (~66px)
  const SEC6_H = 72;
  if (usedPx > 0 && usedPx + SEC6_H > USABLE_PAGE_HEIGHT) {
    pushNewPage();
  }
  pages[pages.length - 1].push({ kind: "section6" });

  return pages;
}

/**
 * Exact paginated replica of SI-QC-012-01 Non Conformity Report (NCR 26017.pdf).
 * Renders discrete A4 portrait pages so Live Preview and Downloaded PDF match 1:1.
 */
export const NcrPdfDocument: React.FC<Props> = ({ data, previewMode = false }) => {
  const pages = useMemo(() => paginateNcrBlocks(data), [data]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: previewMode ? "20px" : "0px" }}>
      {pages.map((blocks, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        return (
          <div key={pageIdx} style={{ position: "relative" }}>
            {previewMode && pages.length > 1 && (
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#64748B",
                  marginBottom: "6px",
                  textAlign: "right",
                }}
              >
                Page {pageIdx + 1} of {pages.length}
              </div>
            )}
            <div
              data-ncr-page={pageIdx + 1}
              style={{
                width: `${PAGE_WIDTH_PX}px`,
                height: `${PAGE_HEIGHT_PX}px`,
                backgroundColor: "#FFFFFF",
                color: "#000000",
                fontFamily: "Arial, Helvetica, sans-serif",
                padding: `${PAD_TOP}px ${PAD_SIDE}px ${PAD_BOTTOM}px ${PAD_SIDE}px`,
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                overflow: "hidden",
                boxShadow: previewMode ? "0 2px 10px rgba(0,0,0,0.08)" : undefined,
              }}
            >
              <div>
                {blocks.map((block, bIdx) => {
                  if (block.kind === "header-section1") {
                    return (
                      <div key={`h1-${bIdx}`}>
                        {/* Top Header: Logo + Doc Ref */}
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            marginBottom: "22px",
                          }}
                        >
                          <img
                            src={siWordmarkLogo}
                            alt="Strategic Innovations"
                            style={{ height: "34px", width: "auto", objectFit: "contain" }}
                          />
                          <div style={{ fontSize: "9px", color: "#111111", paddingTop: "2px" }}>
                            SI-QC-012-01 Non Conformity Report
                          </div>
                        </div>

                        {/* Title Banner + NCR No. */}
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            marginBottom: "18px",
                          }}
                        >
                          <div
                            style={{
                              backgroundColor: RED_BANNER,
                              color: "#FFFFFF",
                              fontWeight: 700,
                              fontSize: "19px",
                              padding: "9px 14px",
                              width: "52%",
                              boxSizing: "border-box",
                              lineHeight: 1.2,
                            }}
                          >
                            Non Conformity Report
                          </div>
                          <div
                            style={{
                              width: "48%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "24px",
                              fontSize: "12px",
                            }}
                          >
                            <span style={{ fontWeight: 700, fontStyle: "italic" }}>NCR No.</span>
                            <span style={{ fontWeight: 400 }}>{data.ncrNo || "—"}</span>
                          </div>
                        </div>

                        {/* SECTION 1 */}
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            border: BORDER,
                            marginBottom: "16px",
                            tableLayout: "fixed",
                          }}
                        >
                          <tbody>
                            <tr>
                              <td rowSpan={7} style={verticalSectionCellStyle}>
                                <VerticalSectionLabel label="SECTION 1" />
                              </td>
                              <td style={s1LabelCellStyle}>NCR Type</td>
                              <td style={s1ValueCellStyle}>{data.ncrType || ""}</td>
                              <td style={s1LabelCellStyle}>RMA / SDR No.</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.rmaSdrNo || "N/A"}</td>
                            </tr>
                            <tr>
                              <td style={s1LabelCellStyle}>Raised by</td>
                              <td style={s1ValueCellStyle}>{data.raisedBy || ""}</td>
                              <td style={s1LabelCellStyle}>Raised Date</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.raisedDate || ""}</td>
                            </tr>
                            <tr>
                              <td style={s1LabelCellStyle}>Customer NCR No.</td>
                              <td style={s1ValueCellStyle}>{data.customerNcrNo || ""}</td>
                              <td style={s1LabelCellStyle}>Job No.</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.jobNo || ""}</td>
                            </tr>
                            <tr>
                              <td style={s1LabelCellStyle}>Part / Drg No.</td>
                              <td style={s1ValueCellStyle}>{data.partDrgNo || ""}</td>
                              <td style={s1LabelCellStyle}>Part Description</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.partDescription || ""}</td>
                            </tr>
                            <tr>
                              <td style={s1LabelCellStyle}>Customer</td>
                              <td style={s1ValueCellStyle}>{data.customer || ""}</td>
                              <td style={s1LabelCellStyle}>Customer PO</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.customerPo || ""}</td>
                            </tr>
                            <tr>
                              <td style={s1LabelCellStyle}>Customer contact</td>
                              <td style={s1ValueCellStyle}>{data.customerContact || ""}</td>
                              <td style={s1LabelCellStyle}>Quantity affected</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none" }}>{data.quantityAffected || ""}</td>
                            </tr>
                            <tr>
                              <td style={{ ...s1LabelCellStyle, borderBottom: "none" }}>NC Class</td>
                              <td style={{ ...s1ValueCellStyle, borderBottom: "none" }}>{data.ncClass || ""}</td>
                              <td style={{ ...s1LabelCellStyle, borderBottom: "none" }}>Quantity in batch</td>
                              <td style={{ ...s1ValueCellStyle, borderRight: "none", borderBottom: "none" }}>
                                {data.quantityInBatch || ""}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  if (block.kind === "narrative") {
                    return (
                      <div key={`nar-${bIdx}`} style={{ marginBottom: "16px" }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            border: BORDER,
                            tableLayout: "fixed",
                          }}
                        >
                          <tbody>
                            <tr>
                              <td rowSpan={2} style={verticalSectionCellStyle}>
                                <VerticalSectionLabel label={block.sectionLabel} />
                              </td>
                              <td style={sectionHeaderCellStyle}>{block.title}</td>
                            </tr>
                            <tr>
                              <td
                                style={{
                                  ...sectionBodyCellStyle,
                                  height: `${block.minBodyHeight}px`,
                                }}
                              >
                                {block.text}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  return (
                    <div key={`s6-${bIdx}`}>
                      <table
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                          border: BORDER,
                          tableLayout: "fixed",
                        }}
                      >
                        <tbody>
                          <tr>
                            <td rowSpan={2} style={verticalSectionCellStyle}>
                              <VerticalSectionLabel label="SECTION 6" />
                            </td>
                            <td
                              rowSpan={2}
                              style={{
                                backgroundColor: ROSE_BG,
                                fontWeight: 700,
                                fontStyle: "italic",
                                fontSize: "10.5px",
                                color: "#000000",
                                padding: "6px 10px",
                                borderRight: BORDER,
                                textAlign: "center",
                                verticalAlign: "middle",
                                width: "48%",
                              }}
                            >
                              Verification of Corrective Action(s) - Close Off
                            </td>
                            <td
                              style={{
                                backgroundColor: ROSE_BG,
                                fontWeight: 700,
                                fontStyle: "italic",
                                fontSize: "10.5px",
                                color: "#000000",
                                padding: "6px 8px",
                                borderRight: BORDER,
                                borderBottom: BORDER,
                                textAlign: "left",
                                verticalAlign: "middle",
                                width: "22%",
                              }}
                            >
                              Name
                            </td>
                            <td
                              style={{
                                backgroundColor: "#FFFFFF",
                                fontSize: "10.5px",
                                color: "#000000",
                                padding: "6px 8px",
                                borderBottom: BORDER,
                                textAlign: "left",
                                verticalAlign: "middle",
                              }}
                            >
                              {data.verificationName || ""}
                            </td>
                          </tr>
                          <tr>
                            <td
                              style={{
                                backgroundColor: ROSE_BG,
                                fontWeight: 700,
                                fontStyle: "italic",
                                fontSize: "10.5px",
                                color: "#000000",
                                padding: "6px 8px",
                                borderRight: BORDER,
                                textAlign: "left",
                                verticalAlign: "middle",
                              }}
                            >
                              Date (DD/MM/YY)
                            </td>
                            <td
                              style={{
                                backgroundColor: "#FFFFFF",
                                fontSize: "10.5px",
                                color: "#000000",
                                padding: "6px 8px",
                                textAlign: "left",
                                verticalAlign: "middle",
                              }}
                            >
                              {data.verificationDate || ""}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>

              {/* Footer Revision Info on final page */}
              {isLastPage ? (
                <div style={{ fontSize: "8.5px", color: "#111111", lineHeight: 1.5, marginTop: "12px" }}>
                  <div>Revision No. 01</div>
                  <div>Rev Date: 18/03/26</div>
                </div>
              ) : (
                <div style={{ fontSize: "8.5px", color: "#666666", textAlign: "right", marginTop: "12px" }}>
                  Continued on next page…
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
