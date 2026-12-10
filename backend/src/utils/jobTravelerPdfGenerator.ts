import QRCode from "qrcode";
import {
  stripTravelerNoteTimestamp,
  type JobTravelerData,
  type JobTravelerMaterial,
} from "../services/jobTravelerService";
import {
  renderItemTravelerFooterTemplate,
  renderItemTravelerHeaderTemplate,
} from "./itemManufacturingTravelerPdfGenerator";
import { registerPdfBrowserShutdownHooks, withPdfPage } from "../pdf/pdfBrowserPool";

registerPdfBrowserShutdownHooks();

const SI_PRIMARY = "#A00000";
const SI_NAVY = "#0F172A";

const escapeHtml = (text: string | null | undefined): string => {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

const formatTravelerTimestamp = (iso?: string): string => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

const formatTravelerFooterDate = (iso?: string): string => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

const formatPriority = (priority: string | number | null | undefined): string => {
  const n = Number(priority);
  if (!Number.isNaN(n) && String(priority ?? "").trim() !== "") {
    if (n >= 3) return "HIGH";
    if (n === 2) return "MODERATE";
    if (n <= 1) return "LOW";
  }
  return String(priority || "—")
    .replace(/_/g, " ")
    .toUpperCase();
};

const formatOpTime = (hms: string | null | undefined): string => {
  const s = String(hms || "").trim();
  if (!s || s === "—") return "00:00:00";
  return s;
};

const materialBadgeClass = (tag: string | null | undefined): string => {
  const t = (tag || "").toLowerCase();
  if (t === "buy") return "jt-badge jt-badge-buy";
  if (t === "make") return "jt-badge jt-badge-make";
  if (t === "tool") return "jt-badge jt-badge-tool";
  if (t === "other") return "jt-badge jt-badge-other";
  return "jt-badge jt-badge-default";
};

const travelerJobTitle = (data: JobTravelerData): string => {
  const soPart = data.salesOrderNumber
    ? `Sales Order ${data.salesOrderNumber}`
    : data.salesOrderId
      ? `Sales Order ${data.salesOrderId}`
      : "";
  return `Job ${data.jobNumber}${soPart ? ` | ${soPart}` : ""}`;
};

const travelerMaterialsList = (data: JobTravelerData): JobTravelerMaterial[] => {
  if (Array.isArray(data.materials) && data.materials.length) return data.materials;
  return data.material ? [data.material] : [];
};

const renderMaterialsHtml = (materials: JobTravelerMaterial[]): string => {
  if (!materials || !materials.length) {
    return `<div class="table-card"><p class="jt-empty">No materials specified.</p></div>`;
  }
  return `<div class="table-card jt-materials-card">${materials
    .map((m) => {
      const tag = m.tag || "MATERIAL";
      const title = m.title || m.itemCode || "—";
      const desc = (m.description || "").trim();
      const showDesc = desc && desc.toLowerCase() !== String(title).toLowerCase();
      const invStatus = m.inventoryStatus || "—";
      const totalQtyStr = m.totalQty || "0.00";
      const perUnitStr = m.perUnitQty || "";

      return `<div class="jt-material-entry">
        <div class="jt-mat-badge-cell">
          <div class="${materialBadgeClass(tag)}">${escapeHtml(tag)}</div>
        </div>
        <div class="jt-mat-body">
          <div class="jt-line-title">${escapeHtml(title)}</div>
          ${showDesc ? `<div class="jt-line-desc">${escapeHtml(desc)}</div>` : ""}
          <div class="jt-mat-inv">
            <span class="jt-inv-lbl">INVENTORY:</span> ${escapeHtml(invStatus)}
          </div>
        </div>
        <div class="jt-qty-col">
          <div class="jt-qty-inline">${escapeHtml(totalQtyStr)} <span>${escapeHtml(perUnitStr)}</span></div>
        </div>
      </div>`;
    })
    .join("")}</div>`;
};

const firstOffCell = (required: boolean): string =>
  required
    ? `<span class="pill pill-yes">First Off</span>`
    : `<span class="pill pill-muted">—</span>`;

const renderOperationsHtml = (operations: JobTravelerData["operations"]): string => {
  if (!operations || !operations.length) {
    return `<div class="table-card"><p class="jt-empty">No operations defined.</p></div>`;
  }

  const rows = operations
    .map((op, idx) => {
      const notes = (op.notes || "").trim();
      const detail = op.detail || "—";

      return `<tr>
        <td class="col-seq"><span class="seq-badge">${escapeHtml(String(idx + 1))}</span></td>
        <td class="col-op-name">
          <div class="cell-primary">${escapeHtml(op.name || "—")}</div>
          <div class="cell-secondary">${escapeHtml(detail)}</div>
          ${notes ? `<div class="jt-op-note-italic">${escapeHtml(notes)}</div>` : ""}
        </td>
        <td class="col-time num"><span class="jt-op-time-val">${escapeHtml(formatOpTime(op.setupTimeHms))}</span></td>
        <td class="col-time num"><span class="jt-op-time-val">${escapeHtml(formatOpTime(op.laborTimeHms))}</span></td>
        <td class="col-first-off">${firstOffCell(Boolean(op.firstOffRequired))}</td>
      </tr>`;
    })
    .join("");

  return `<div class="table-card">
    <table class="data-table jt-ops-table">
      <colgroup>
        <col class="col-seq" /><col class="col-op-name" /><col class="col-time" /><col class="col-time" /><col class="col-first-off" />
      </colgroup>
      <thead>
        <tr>
          <th>Seq</th>
          <th>Operation</th>
          <th class="num">Setup</th>
          <th class="num">Labor</th>
          <th>First Off</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
};

const printCss = (): string => `
  html, body {
    margin: 0;
    padding: 0;
    font-family: "Inter", system-ui, sans-serif;
    font-size: 11px;
    color: ${SI_NAVY};
    background: rgba(248, 250, 252, 0.6);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet { padding: 4mm 10mm 2mm; max-width: 210mm; margin: 0 auto; }
  .hero { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 8px; }
  .hero-badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .badge {
    display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 4px;
    border: 1px solid transparent; line-height: 15px; text-transform: uppercase;
  }
  .badge-traveler {
    font-family: "Poppins", sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 1px;
    color: ${SI_PRIMARY}; background: #FDF2F2; border-color: rgba(160,0,0,0.2);
  }
  .badge-priority {
    font-size: 10px; font-weight: 600; letter-spacing: 0.5px; color: #334155;
    background: #F1F5F9; border-color: #E2E8F0;
  }
  .hero-title { font-family: "Poppins", sans-serif; font-size: 22px; font-weight: 700; margin: 0 0 4px; line-height: 1.15; }
  .hero-subtitle { margin: 0; color: #64748B; font-size: 12px; }
  .qr-block { text-align: center; flex-shrink: 0; }
  .qr-block img {
    width: 96px; height: 96px; border: 1px solid #E2E8F0; border-radius: 8px;
    padding: 4px; background: #fff;
  }
  .qr-caption { margin-top: 6px; font-size: 8px; font-weight: 600; letter-spacing: 0.08em; color: #94A3B8; text-transform: uppercase; }
  .section-rule { height: 2px; background: ${SI_PRIMARY}; margin: 8px 0 12px; }
  .info-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
  .info-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px; border-left: 4px solid #94A3B8; }
  .info-card.accent { border-left-color: ${SI_PRIMARY}; }
  .info-card .label { display: block; font-size: 8px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #64748B; margin-bottom: 4px; }
  .info-card .value { font-family: "Poppins", sans-serif; font-size: 11px; font-weight: 600; word-break: break-word; }
  .section-block { margin-top: 12px; break-inside: avoid-page; page-break-inside: avoid; }
  .section-red-line { height: 2px; background: ${SI_PRIMARY}; margin-bottom: 0; }
  .section-title {
    height: 37px; margin: 0; padding: 0 2px; display: flex; align-items: center;
    font-family: "Poppins", sans-serif; font-size: 13px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.02em; border-bottom: 1px solid #E2E8F0; background: transparent;
  }
  .table-card {
    background: #fff; border: 1px solid #E2E8F0; border-radius: 8px;
    box-shadow: 0 1px 2px rgba(0,0,0,0.05); overflow: hidden;
  }
  .jt-empty { margin: 0; padding: 12px 14px; color: #64748B; }
  .data-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .data-table thead { display: table-header-group; }
  .data-table th {
    text-align: left; font-size: 10px; font-weight: 600; letter-spacing: 0.55px; text-transform: uppercase;
    color: #334155; padding: 10px 12px; border-bottom: 1px solid #E2E8F0; background: #fff;
  }
  .data-table td { padding: 10px 12px; border-bottom: 1px solid #F1F5F9; vertical-align: top; word-wrap: break-word; background: #fff; }
  .data-table th.num, .data-table td.num { text-align: right; white-space: nowrap; }
  .jt-ops-table col.col-seq { width: 8%; }
  .jt-ops-table col.col-op-name { width: 40%; }
  .jt-ops-table col.col-time { width: 14%; }
  .jt-ops-table col.col-first-off { width: 14%; }
  .cell-primary { font-family: "Poppins", sans-serif; font-weight: 600; font-size: 11px; }
  .cell-secondary { font-size: 9px; color: #64748B; margin-top: 2px; line-height: 1.35; }
  .seq-badge {
    display: inline-flex; align-items: center; justify-content: center;
    width: 26px; height: 26px; border-radius: 50%; background: #E0F2FE; color: #0369A1;
    font-weight: 700; font-size: 11px;
  }
  .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 9px; font-weight: 600; }
  .pill-yes { background: #DCFCE7; color: #15803D; }
  .pill-muted { background: #F1F5F9; color: #64748B; }
  .jt-op-note-italic { font-size: 9px; color: #374151; font-style: italic; margin-top: 3px; line-height: 1.35; }
  .jt-op-time-val { font-size: 10px; font-weight: 700; font-family: "Courier New", monospace; }
  .jt-item-panel {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
    padding: 14px; background: #fff; border: 1px solid #E2E8F0; border-radius: 8px;
    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
  }
  .jt-line-title { font-family: "Poppins", sans-serif; font-size: 12px; font-weight: 600; line-height: 1.45; }
  .jt-line-desc { font-size: 11px; color: #64748B; margin-top: 3px; line-height: 1.4; }
  .jt-line-note { font-size: 10px; color: #374151; margin-top: 4px; line-height: 1.4; }
  .jt-line-note strong { font-weight: 700; color: #64748B; }
  .jt-qty-col { text-align: right; flex-shrink: 0; }
  .jt-qty-main { font-family: "Poppins", sans-serif; font-size: 16px; font-weight: 700; line-height: 1.2; }
  .jt-qty-sub { font-size: 10px; color: #64748B; font-weight: 600; margin-top: 2px; }
  .jt-material-entry {
    display: flex; align-items: center; gap: 10px; padding: 10px 12px;
    border-bottom: 1px solid #F1F5F9;
  }
  .jt-material-entry:last-child { border-bottom: none; }
  .jt-mat-badge-cell { width: 42px; flex-shrink: 0; display: flex; justify-content: center; }
  .jt-badge {
    display: flex; align-items: center; justify-content: center; width: 36px; min-width: 36px; height: 20px;
    border-radius: 3px; font-size: 7px; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase;
    border: 1px solid; line-height: 1; box-sizing: border-box;
  }
  .jt-badge-buy { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
  .jt-badge-make { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .jt-badge-tool { background: #faf5ff; color: #7e22ce; border-color: #e9d5ff; }
  .jt-badge-other { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
  .jt-badge-default { background: #f3f4f6; color: #374151; border-color: #d1d5db; }
  .jt-mat-body { flex: 1; min-width: 0; }
  .jt-mat-inv { margin-top: 4px; font-size: 9px; font-weight: 600; color: #64748B; text-transform: uppercase; }
  .jt-mat-inv .jt-inv-lbl { color: #94A3B8; }
  .jt-qty-inline { font-size: 10px; font-weight: 700; text-align: right; line-height: 1.3; }
  .jt-qty-inline span { font-size: 9px; font-weight: 600; color: #64748B; display: block; margin-top: 1px; }
`;

const renderJobTravelerHtml = async (data: JobTravelerData): Promise<string> => {
  const qrDataUri = await QRCode.toDataURL(data.qrUrl || " ", {
    width: 96,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const title = data.itemTitle || "—";
  const desc = (data.itemDescription || "").trim();
  const note = stripTravelerNoteTimestamp(data.itemNote || "");
  const showDesc = desc && desc.toLowerCase() !== String(title).toLowerCase();
  const materials = travelerMaterialsList(data);
  const jobHeading = travelerJobTitle(data);
  const priorityLabel = formatPriority(data.priority);
  const customerLine = [data.customerName || "—", data.customerPo !== "—" ? `PO ${data.customerPo}` : ""]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(jobHeading)}</title>
  <style>${printCss()}</style>
</head>
<body>
  <div class="sheet">
    <div class="hero">
      <div>
        <div class="hero-badges">
          <span class="badge badge-traveler">Job Traveler</span>
          <span class="badge badge-priority">Priority · ${escapeHtml(priorityLabel)}</span>
        </div>
        <h1 class="hero-title">${escapeHtml(jobHeading)}</h1>
        <p class="hero-subtitle">${escapeHtml(customerLine)}</p>
      </div>
      <div class="qr-block">
        <img src="${qrDataUri}" alt="QR code" />
        <div class="qr-caption">Scan to open job</div>
      </div>
    </div>

    <div class="section-rule"></div>

    <div class="info-cards">
      <div class="info-card accent">
        <span class="label">Production Due</span>
        <span class="value">${escapeHtml(data.productionDueDate || "—")}</span>
      </div>
      <div class="info-card">
        <span class="label">Quantity</span>
        <span class="value">${escapeHtml(`${Math.round(Number(data.quantity || 0))} ${data.quantityUom || "Pieces"}`)}</span>
      </div>
      <div class="info-card">
        <span class="label">Item Code</span>
        <span class="value">${escapeHtml(data.itemCode || "—")}</span>
      </div>
      <div class="info-card">
        <span class="label">Linked POs</span>
        <span class="value">${escapeHtml(data.linkedPurchaseOrders || "—")}</span>
      </div>
    </div>

    <section class="section-block">
      <div class="section-red-line"></div>
      <h2 class="section-title">Item to make</h2>
      <div class="jt-item-panel">
        <div>
          <div class="jt-line-title">${escapeHtml(title)}</div>
          ${showDesc ? `<div class="jt-line-desc">${escapeHtml(desc)}</div>` : ""}
          ${note ? `<div class="jt-line-note"><strong>Note:</strong> ${escapeHtml(note)}</div>` : ""}
        </div>
        <div class="jt-qty-col">
          <div class="jt-qty-main">${Math.round(Number(data.quantity || 0))}</div>
          <div class="jt-qty-sub">${escapeHtml(data.quantityUom || "Pieces")}</div>
        </div>
      </div>
    </section>

    <section class="section-block">
      <div class="section-red-line"></div>
      <h2 class="section-title">Material</h2>
      ${renderMaterialsHtml(materials)}
    </section>

    <section class="section-block">
      <div class="section-red-line"></div>
      <h2 class="section-title">Operations</h2>
      ${renderOperationsHtml(data.operations || [])}
    </section>
  </div>
</body>
</html>`;
};

export const renderJobTravelerHtmlForTest = renderJobTravelerHtml;

export const generateJobTravelerPdf = async (data: JobTravelerData): Promise<Buffer> => {
  const html = await renderJobTravelerHtml(data);
  const timestamp = formatTravelerTimestamp(data.generatedAt);
  const footerDate = formatTravelerFooterDate(data.generatedAt);

  return withPdfPage(async (page) => {
    const a4Px = { width: Math.round((210 * 96) / 25.4), height: Math.round((297 * 96) / 25.4) };
    await page.setViewport(a4Px as any);
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderItemTravelerHeaderTemplate(
        timestamp,
        `Job Traveler · ${data.jobNumber}`
      ),
      footerTemplate: renderItemTravelerFooterTemplate(footerDate),
      margin: { top: "18mm", right: "0mm", bottom: "17mm", left: "0mm" },
    });
    return Buffer.from(pdfBuffer);
  });
};
