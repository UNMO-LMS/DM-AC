import { formatRevisionString } from "../../pdf/siPdfChrome";
import type { DimensionalReportSheetModel } from "./dimensionalReportPdfTypes";

export type { DimensionalReportSheetModel } from "./dimensionalReportPdfTypes";

const PRIMARY = "#BF0B1B";

const escapeHtml = (text: string): string =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function renderHeaderFields(model: DimensionalReportSheetModel["header"]): string {
  const fields = [
    { label: "Customer", value: model.customer },
    { label: "Part Number", value: model.partNumber },
    { label: "Part Description", value: model.partDescription },
    { label: "Job Number", value: model.jobNumber },
    { label: "Sales Order", value: model.salesOrderNumber },
    { label: "Drawing Number", value: model.drawingNumber },
    { label: "Drawing Revision", value: model.drawingRevision },
    { label: "Quantity", value: String(model.quantity) },
    { label: "Units", value: model.units },
    { label: "Material", value: model.material },
    { label: "Inspection Date", value: model.inspectionDate },
    { label: "Report Ref", value: model.reportRef },
  ].filter((f) => f.value && f.value !== "—" && f.value !== "-");

  return fields
    .map(
      (f) => `
      <div class="hdr-cell">
        <div class="hdr-label">${escapeHtml(f.label)}</div>
        <div class="hdr-value">${escapeHtml(f.value)}</div>
      </div>`
    )
    .join("");
}

function renderSerialHead(serialFrom: number, serialTo: number): string {
  const cols: string[] = [];
  for (let i = serialFrom; i <= serialTo; i++) {
    cols.push(`<th class="col-serial">S/N ${i}</th>`);
  }
  return cols.join("");
}

function renderSerialCells(serialFrom: number, serialTo: number): string {
  const cols: string[] = [];
  for (let i = serialFrom; i <= serialTo; i++) {
    cols.push(`<td class="col-serial">&nbsp;</td>`);
  }
  return cols.join("");
}

function renderSheet(sheet: DimensionalReportSheetModel): string {
  const serialFrom = sheet.serialColFrom;
  const serialTo = sheet.serialColTo;

  const body = sheet.rows
    .map(
      (r) => `
    <tr>
      <td class="col-ref">${r.ref}</td>
      <td class="col-dim">${escapeHtml(r.dimensions)}</td>
      <td class="col-min">${escapeHtml(r.toleranceMin)}</td>
      <td class="col-max">${escapeHtml(r.toleranceMax)}</td>
      ${renderSerialCells(serialFrom, serialTo)}
    </tr>`
    )
    .join("");

  const repeatHeader = `
    <div class="sheet-mini-head">
      <div class="sheet-title">Dimensional Inspection Report</div>
      <div class="sheet-form">${escapeHtml(sheet.header.formCode)} · ${escapeHtml(sheet.header.reportRef)}</div>
    </div>
    <div class="hdr-grid">${renderHeaderFields(sheet.header)}</div>`;

  return `
    <section class="report-sheet">
      ${sheet.showFullHeader ? repeatHeader : `<div class="sheet-mini-head compact">${repeatHeader}</div>`}
      <table class="dim-table">
        <thead>
          <tr>
            <th class="col-ref">Ref</th>
            <th class="col-dim">Dimensions</th>
            <th class="col-min">Tolerance Min</th>
            <th class="col-max">Tolerance Max</th>
            ${renderSerialHead(serialFrom, serialTo)}
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
      ${
        sheet.sheetNote
          ? `<div class="sheet-note">${escapeHtml(sheet.sheetNote)}</div>`
          : ""
      }
    </section>`;
}

export function buildDimensionalInspectionReportHtml(
  sheets: DimensionalReportSheetModel[],
  revisionNo: string | number
): string {
  const rev = formatRevisionString(revisionNo);
  const sheetHtml = sheets.map((s) => renderSheet(s)).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Dimensional Inspection Report</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Inter", Arial, Helvetica, sans-serif;
      font-size: 9px;
      color: #1c1c1e;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-body { padding: 4px 36px 12px 36px; }
    .doc-title-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-bottom: 8px;
      border-bottom: 2px solid ${PRIMARY};
      padding-bottom: 6px;
    }
    .doc-title-main {
      font-size: 16px;
      font-weight: 800;
      color: ${PRIMARY};
      letter-spacing: 0.02em;
    }
    .doc-title-code {
      font-size: 10px;
      font-weight: 800;
      text-align: right;
      color: #374151;
    }
    .hdr-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px 10px;
      margin: 8px 0 10px;
      padding: 8px 10px;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #fafafa;
    }
    .hdr-label {
      font-size: 7px;
      font-weight: 700;
      text-transform: uppercase;
      color: #6b7280;
      letter-spacing: 0.04em;
    }
    .hdr-value {
      font-size: 9px;
      font-weight: 600;
      color: #111827;
      margin-top: 1px;
      word-break: break-word;
    }
    .report-sheet {
      page-break-after: always;
    }
    .report-sheet:last-child {
      page-break-after: auto;
    }
    .sheet-mini-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 6px 0 4px;
    }
    .sheet-mini-head.compact .hdr-grid { display: none; }
    .sheet-title {
      font-size: 11px;
      font-weight: 800;
      color: ${PRIMARY};
    }
    .sheet-form { font-size: 8px; font-weight: 700; color: #6b7280; }
    .dim-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #d1d5db;
      padding: 3px 4px;
      vertical-align: middle;
      line-height: 1.25;
    }
    th {
      background: #f3f4f6;
      font-size: 7.5px;
      font-weight: 800;
      text-transform: uppercase;
      color: #374151;
    }
    .col-ref { width: 28px; text-align: center; font-weight: 700; }
    .col-dim { width: 28%; text-align: left; word-wrap: break-word; }
    .col-min, .col-max { width: 52px; text-align: center; font-variant-numeric: tabular-nums; }
    .col-serial { width: 36px; min-width: 32px; text-align: center; font-size: 7px; }
    .sheet-note {
      margin-top: 6px;
      font-size: 7px;
      color: #6b7280;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="doc-body">
    <div class="doc-title-row">
      <div class="doc-title-main">Dimensional Inspection Report</div>
      <div class="doc-title-code">SI-QC-043<br/>REV. ${escapeHtml(rev)}</div>
    </div>
    ${sheetHtml}
  </div>
</body>
</html>`;
}
