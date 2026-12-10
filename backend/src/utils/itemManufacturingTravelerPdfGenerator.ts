import fs from "fs";
import path from "path";
import { readPdfAssetDataUri } from "../pdf/siPdfChrome";
import { registerPdfBrowserShutdownHooks, withPdfPage } from "../pdf/pdfBrowserPool";
import type { ItemManufacturingTravelerPdfData } from "../services/itemManufacturingTravelerService";

registerPdfBrowserShutdownHooks();

const SI_PRIMARY = "#A00000";
const SI_NAVY = "#0F172A";
const FOOTER_ADDRESS =
  "83 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB";
const COMPANY_WEBSITE = "www.strategic-innovations.co.uk";
const FOOTER_PHONE = "+44 1234 5687 890";

const escapeHtml = (value: string): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const catalogItLabel = (comp: { id?: number; itemId?: string | null }): string => {
  if (comp.id != null && Number.isFinite(Number(comp.id))) {
    return `IT#${String(comp.id).padStart(4, "0")}`;
  }
  return String(comp.itemId || "").trim();
};

const formatMinutesShort = (mins: number): string => `${Math.round(Number(mins) || 0)}m`;
const formatRuntimeMinutes = (mins: number): string => `${Number(mins || 0).toFixed(2)}m`;

const statusIsActive = (status: string): boolean => {
  const s = String(status || "").trim().toLowerCase();
  return s === "active" || s === "published" || s === "approved";
};

const includeCostCell = (
  compItem: { inventory_category?: string | null; itemCategory?: string | null },
  includeCostInBom: boolean
): string => {
  const isRaw =
    compItem.inventory_category === "Raw Material" || compItem.itemCategory === "Raw Material";
  if (isRaw) return `<span class="pill pill-muted">Auto</span>`;
  if (includeCostInBom === false) return `<span class="pill pill-muted">No</span>`;
  return `<span class="pill pill-yes">✓ Yes</span>`;
};

export const renderItemTravelerHeaderTemplate = (timestamp: string, reportLabel: string): string => {
  const headerLogo = readPdfAssetDataUri("si-item-header.png");
  return `
  <style>
    #header, #footer, html, body { margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact; }
    .bar {
      width: 100%;
      height: 17mm;
      background: ${SI_PRIMARY};
      box-sizing: border-box;
      padding: 2mm 8mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: "Inter", Arial, sans-serif;
    }
    .bar img.logo { height: 9mm; width: auto; max-width: 55%; object-fit: contain; object-position: left center; }
    .meta { display: flex; flex-direction: column; align-items: flex-end; gap: 1.2mm; }
    .pill {
      background: rgba(0,0,0,0.22);
      border-radius: 1.2mm;
      padding: 1mm 2.5mm;
      font-size: 7px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #fff;
      white-space: nowrap;
    }
  </style>
  <div class="bar">
    <img class="logo" src="${headerLogo}" alt="Strategic Innovations" />
    <div class="meta">
      <div class="pill">Timestamp: ${escapeHtml(timestamp)}</div>
      <div class="pill">${escapeHtml(reportLabel)}</div>
    </div>
  </div>`;
};

const readFooterIconDataUri = (): string => {
  const fileNames = ["si-item-watermark.png", "si-logo-icon-only.png"];
  const roots = [
    path.resolve(__dirname, "../../public/assets/pdf"),
    path.resolve(__dirname, "../../../public/assets/pdf"),
    path.resolve(process.cwd(), "public/assets/pdf"),
    path.resolve(process.cwd(), "backend/public/assets/pdf"),
  ];
  for (const root of roots) {
    for (const fileName of fileNames) {
      try {
        const abs = path.join(root, fileName);
        if (!fs.existsSync(abs)) continue;
        const buf = fs.readFileSync(abs);
        return `data:image/png;base64,${buf.toString("base64")}`;
      } catch {
        /* try next path */
      }
    }
  }
  return readPdfAssetDataUri("si-logo-icon-only.png");
};

const readFooterSvgDataUri = (fileName: string): string => {
  const roots = [
    path.resolve(__dirname, "../../public/assets/pdf"),
    path.resolve(__dirname, "../../../public/assets/pdf"),
    path.resolve(process.cwd(), "public/assets/pdf"),
    path.resolve(process.cwd(), "backend/public/assets/pdf"),
  ];
  for (const root of roots) {
    try {
      const abs = path.join(root, fileName);
      if (!fs.existsSync(abs)) continue;
      const svg = fs.readFileSync(abs, "utf8");
      return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    } catch {
      /* try next path */
    }
  }
  return "";
};

const footerContactIconFallback = (kind: "location" | "website" | "phone"): string => {
  if (kind === "location") {
    return `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" fill="#FCA5A5"/></svg>`;
  }
  if (kind === "phone") {
    return `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" fill="#FCA5A5"/></svg>`;
  }
  return `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" fill="#FCA5A5"/></svg>`;
};

const footerContactIconHtml = (kind: "location" | "website" | "phone", fileName: string): string => {
  const dataUri = readFooterSvgDataUri(fileName);
  if (dataUri) {
    return `<img class="contact-ico" src="${dataUri}" width="10" height="10" alt="" />`;
  }
  return footerContactIconFallback(kind);
};

export const renderItemTravelerFooterTemplate = (footerDate: string): string => {
  const watermark = readFooterIconDataUri();
  const locationIcon = footerContactIconHtml("location", "si-footer-location.svg");
  const websiteIcon = footerContactIconHtml("website", "si-footer-website.svg");
  const phoneIcon = footerContactIconHtml("phone", "si-footer-phone.svg");
  return `
  <style>
    #header, #footer, html, body { margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .bar {
      width: 100%;
      height: 18mm;
      min-height: 18mm;
      background: ${SI_PRIMARY};
      box-sizing: border-box;
      padding: 1.5mm 8mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 3mm;
      font-family: "Inter", Arial, sans-serif;
      font-size: 7px;
      font-weight: 600;
      color: #fff;
    }
    .left { display: flex; align-items: center; flex: 1; min-width: 0; }
    .left img.icon {
      height: 22px;
      width: 18px;
      min-width: 18px;
      flex-shrink: 0;
      object-fit: contain;
      display: block;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .contact-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .contact { display: flex; flex-direction: column; gap: 1px; line-height: 1.35; opacity: 0.95; min-width: 0; }
    .contact-line { display: flex; align-items: center; gap: 4px; }
    .contact-ico { width: 10px; height: 10px; min-width: 10px; flex-shrink: 0; display: block; object-fit: contain; }
    .contact-line span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .right { text-align: right; flex-shrink: 0; text-transform: uppercase; letter-spacing: 0.04em; line-height: 1.35; }
    .page-pill {
      display: inline-block;
      margin-top: 1mm;
      background: rgba(0,0,0,0.28);
      border: 1px solid rgba(255,255,255,0.15);
      padding: 0.8mm 2mm;
      border-radius: 1mm;
      font-weight: 700;
      font-size: 6.5px;
    }
  </style>
  <div class="bar">
    <div class="left">
      <div class="contact-wrap">
        <img class="icon" src="${watermark}" width="35" height="42" alt="" />
        <div class="contact">
          <div class="contact-line">${locationIcon}<span>${escapeHtml(FOOTER_ADDRESS)}</span></div>
          <div class="contact-line">${websiteIcon}<span>${escapeHtml(COMPANY_WEBSITE)}</span></div>
          <div class="contact-line">${phoneIcon}<span>${escapeHtml(FOOTER_PHONE)}</span></div>
        </div>
      </div>
    </div>
    <div class="right">
      <div>Revision No. 01</div>
      <div>${escapeHtml(footerDate)}</div>
      <div class="page-pill">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>
    </div>
  </div>`;
};

const renderBodyHtml = (data: ItemManufacturingTravelerPdfData): string => {
  const subtitleLine = [data.itemSubtitle, data.revision ? `Rev: ${data.revision}` : ""]
    .filter(Boolean)
    .join(" · ");
  const active = statusIsActive(data.itemStatus);
  const statusBadge = active
    ? `<span class="badge badge-active"><span class="dot dot-green"></span>Active</span>`
    : `<span class="badge badge-neutral">${escapeHtml(data.itemStatus)}</span>`;

  let bomSection = "";
  if (data.isMake && data.bomComponents.length > 0) {
    const totalBOMCost = data.bomComponents.reduce(
      (sum, c) => sum + (Number(c.componentCost) || 0),
      0
    );
    const rows = data.bomComponents
      .map((c) => {
        const comp = c.componentItem;
        const compName = comp.itemName || comp.itemTitle || "N/A";
        const idLabel = catalogItLabel(comp);
        const unitPrice =
          c.unitPrice != null ? `£${Number(c.unitPrice).toFixed(2)}` : "—";
        return `<tr>
          <td class="col-component">
            <div class="cell-primary">${escapeHtml(compName)}</div>
            ${idLabel ? `<div class="cell-secondary">ID: ${escapeHtml(idLabel)}</div>` : ""}
          </td>
          <td class="col-qty num">${escapeHtml(String(c.quantityPerUnit ?? "—"))}</td>
          <td class="col-uom">${escapeHtml(String(c.unitOfMeasure || "Pieces"))}</td>
          <td class="col-price num">${escapeHtml(unitPrice)}</td>
          <td class="col-include">${includeCostCell(comp, c.includeCostInBom)}</td>
          <td class="col-notes">${escapeHtml(String(c.notes || "—"))}</td>
        </tr>`;
      })
      .join("");
    bomSection = `
      <section class="section-block">
        <div class="section-red-line"></div>
        <h2 class="section-title">Bill of Materials (BOM)</h2>
        <div class="table-card">
          <table class="data-table bom-table">
            <thead><tr>
              <th>Component</th><th>Quantity</th><th>UOM</th><th>Unit Price</th><th>Include Cost</th><th>Notes</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="total-bar"><span>TOTAL BOM COST:</span><span>£${totalBOMCost.toFixed(2)}</span></div>
        </div>
      </section>`;
  }

  let routingSection = "";
  if (data.isMake && data.routingOperations.length > 0) {
    const totalSetupTime = data.routingOperations.reduce((s, o) => s + (o.setupTimeMinutes || 0), 0);
    const totalRuntime = data.routingOperations.reduce(
      (s, o) => s + Number(o.runtimePerUnitMinutes || 0),
      0
    );
    const totalMinutes = totalSetupTime + totalRuntime;
    const hours = Math.floor(totalMinutes / 60);
    const mins = Math.round(totalMinutes % 60);
    const totalTimeStr = totalMinutes >= 60 ? `${hours}h ${mins}m` : `${totalMinutes}m`;
    let totalCost = 0;
    data.routingOperations.forEach((op) => {
      if (!op.isSubcontracted && op.hourlyCostPerHour != null && op.hourlyCostPerHour > 0) {
        const opMinutes = (op.setupTimeMinutes || 0) + Number(op.runtimePerUnitMinutes || 0);
        totalCost += (opMinutes / 60) * op.hourlyCostPerHour;
      }
    });
    const denseClass = data.routingOperations.length > 6 ? " routing-table-dense" : "";
    const rows = data.routingOperations
      .map((op) => {
        let machineOrVendor = op.machineType || "—";
        if (op.isSubcontracted && op.vendorId) {
          const vendor = data.vendors.find((v) => v.id === op.vendorId);
          if (vendor) machineOrVendor = vendor.vendorName || machineOrVendor;
        }
        const setup = op.isSubcontracted ? "—" : formatMinutesShort(op.setupTimeMinutes || 0);
        const runtime = op.isSubcontracted ? "—" : formatRuntimeMinutes(op.runtimePerUnitMinutes || 0);
        return `<tr>
          <td class="col-seq"><span class="seq-badge">${escapeHtml(String(op.operationSequence ?? ""))}</span></td>
          <td class="col-op-name">${escapeHtml(op.operationName || "Operation")}</td>
          <td class="col-machine">${escapeHtml(String(machineOrVendor))}</td>
          <td class="col-time num">${escapeHtml(setup)}</td>
          <td class="col-time num">${escapeHtml(runtime)}</td>
          <td class="col-notes">${escapeHtml(String(op.notes || "—"))}</td>
        </tr>`;
      })
      .join("");

    routingSection = `
      <section class="section-block routing-section">
        <div class="section-red-line"></div>
        <h2 class="section-title">Routing Operations</h2>
        <div class="table-card">
          <table class="data-table routing-table${denseClass}">
            <colgroup>
              <col class="col-seq" /><col class="col-op-name" /><col class="col-machine" />
              <col class="col-time" /><col class="col-time" /><col class="col-notes" />
            </colgroup>
            <thead><tr>
              <th>Seq</th><th>Operation Name</th><th>Machine / Process / Vendor</th>
              <th>Setup Time</th><th>Runtime / Unit</th><th>Notes</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="summary-grid">
          <div class="summary-card"><span class="summary-label">Total Operations</span><span class="summary-value">${data.routingOperations.length}</span></div>
          <div class="summary-card"><span class="summary-label">Total Setup Time</span><span class="summary-value">${formatMinutesShort(totalSetupTime)}</span></div>
          <div class="summary-card"><span class="summary-label">Total Runtime (1 unit)</span><span class="summary-value">${formatRuntimeMinutes(totalRuntime)}</span></div>
          <div class="summary-card"><span class="summary-label">Total Time</span><span class="summary-value">${escapeHtml(totalTimeStr)}</span></div>
          <div class="summary-card summary-card-accent"><span class="summary-label">Est. Cost (1 unit)</span><span class="summary-value summary-value-cost">£${totalCost.toFixed(2)}</span></div>
        </div>
      </section>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Item Report · ${escapeHtml(data.itemCode)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      font-family: "Inter", system-ui, sans-serif;
      font-size: 11px; color: ${SI_NAVY};
      background: rgba(248, 250, 252, 0.6);
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .sheet { padding: 4mm 10mm 2mm; max-width: 210mm; margin: 0 auto; }
    .hero { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 8px; }
    .hero-badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 4px; border: 1px solid transparent; line-height: 15px; text-transform: uppercase; }
    .badge-traveler { font-family: "Poppins", sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 1px; color: ${SI_PRIMARY}; background: #FDF2F2; border-color: rgba(160,0,0,0.2); }
    .badge-active { font-family: "Inter", sans-serif; font-size: 10px; font-weight: 600; letter-spacing: 0.5px; color: #047857; background: #ECFDF5; border-color: #A7F3D0; }
    .badge-neutral { background: #F1F5F9; color: #64748B; }
    .dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
    .dot-green { background: #10B981; }
    .hero-title { font-family: "Poppins", sans-serif; font-size: 26px; font-weight: 700; margin: 0 0 4px; line-height: 1.15; }
    .hero-subtitle { margin: 0; color: #64748B; font-size: 13px; }
    .qr-block { text-align: center; flex-shrink: 0; }
    .qr-block img { width: 96px; height: 96px; border: 1px solid #E2E8F0; border-radius: 8px; padding: 4px; background: #fff; }
    .qr-caption { margin-top: 6px; font-size: 8px; font-weight: 600; letter-spacing: 0.08em; color: #94A3B8; text-transform: uppercase; }
    .section-rule { height: 2px; background: ${SI_PRIMARY}; margin: 8px 0 12px; }
    .info-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
    .info-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; border-left: 4px solid #94A3B8; }
    .info-card.cost { border-left-color: ${SI_PRIMARY}; }
    .info-card .label { display: block; font-size: 8px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #64748B; margin-bottom: 4px; }
    .info-card .value { font-family: "Poppins", sans-serif; font-size: 12px; font-weight: 600; }
    .type-dot { color: #2563EB; margin-right: 4px; }
    .section-block { margin-top: 12px; break-inside: avoid-page; page-break-inside: avoid; }
    .section-red-line { height: 2px; background: ${SI_PRIMARY}; margin-bottom: 0; }
    .section-title {
      height: 37px; margin: 0; padding: 0 2px;
      display: flex; align-items: center;
      font-family: "Poppins", sans-serif; font-size: 13px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.02em;
      border-bottom: 1px solid #E2E8F0;
      background: transparent;
    }
    .table-card { background: #fff; border: 1px solid #E2E8F0; border-radius: 8px; box-shadow: 0 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
    .data-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .data-table thead { display: table-header-group; }
    .data-table th { text-align: left; font-size: 11px; font-weight: 600; letter-spacing: 0.55px; text-transform: uppercase; color: #334155; padding: 10px 12px; border-bottom: 1px solid #E2E8F0; background: #fff; }
    .data-table td { padding: 10px 12px; border-bottom: 1px solid #F1F5F9; vertical-align: top; word-wrap: break-word; background: #fff; }
    .bom-table .col-component { width: 28%; }
    .total-bar { background: ${SI_PRIMARY}; color: #fff; display: flex; justify-content: space-between; padding: 10px 14px; font-family: "Poppins", sans-serif; font-weight: 700; font-size: 12px; }
    .routing-table col.col-seq { width: 8%; }
    .routing-table col.col-op-name { width: 22%; }
    .routing-table col.col-machine { width: 28%; }
    .routing-table col.col-time { width: 12%; }
    .routing-table col.col-notes { width: 18%; }
    .routing-table-dense td, .routing-table-dense th { padding-top: 7px; padding-bottom: 7px; font-size: 10px; }
    .cell-primary { font-family: "Poppins", sans-serif; font-weight: 600; font-size: 11px; }
    .cell-secondary { font-size: 9px; color: #64748B; margin-top: 2px; }
    .num { white-space: nowrap; }
    .seq-badge { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: #E0F2FE; color: #0369A1; font-weight: 700; font-size: 11px; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 9px; font-weight: 600; }
    .pill-yes { background: #DCFCE7; color: #15803D; }
    .pill-muted { background: #F1F5F9; color: #64748B; }
    .summary-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-top: 12px; break-inside: avoid; page-break-inside: avoid; }
    .summary-card { background: #fff; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px 10px; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
    .summary-card-accent { background: #FEF2F2; border-color: #FECACA; }
    .summary-card-accent .summary-label { color: ${SI_PRIMARY}; }
    .summary-label { display: block; font-size: 7px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #64748B; margin-bottom: 4px; }
    .summary-value { font-family: "Poppins", sans-serif; font-size: 13px; font-weight: 700; }
    .summary-value-cost { color: #059669; }
    .routing-section { break-inside: auto; page-break-inside: auto; }
    .routing-section .table-card { break-inside: auto; page-break-inside: auto; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="hero">
      <div>
        <div class="hero-badges">
          <span class="badge badge-traveler">Manufacturing Traveler</span>
          ${statusBadge}
        </div>
        <h1 class="hero-title">${escapeHtml(data.itemName || data.itemCode)}</h1>
        ${subtitleLine ? `<p class="hero-subtitle">${escapeHtml(subtitleLine)}</p>` : ""}
      </div>
      ${
        data.qrDataUrl
          ? `<div class="qr-block"><img src="${data.qrDataUrl}" alt="QR" /><div class="qr-caption">Scan to verify</div></div>`
          : ""
      }
    </div>
    <div class="section-rule"></div>
    <div class="info-cards">
      <div class="info-card"><span class="label">Item Code</span><span class="value">${escapeHtml(data.itemCode)}</span></div>
      <div class="info-card"><span class="label">Item Type</span><span class="value"><span class="type-dot">•</span>${escapeHtml(data.itemType)}</span></div>
      <div class="info-card"><span class="label">Inventory UOM</span><span class="value">${escapeHtml(data.itemUom)}</span></div>
      <div class="info-card cost"><span class="label">Unit Cost</span><span class="value">${escapeHtml(data.itemCost)}</span></div>
    </div>
    ${bomSection}
    ${routingSection}
  </div>
</body>
</html>`;
};

export const generateItemManufacturingTravelerPdf = async (
  data: ItemManufacturingTravelerPdfData
): Promise<Buffer> => {
  const html = renderBodyHtml(data);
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
        data.timestamp,
        `Item Report · ${data.itemCode}`
      ),
      footerTemplate: renderItemTravelerFooterTemplate(data.footerDate),
      margin: { top: "18mm", right: "0mm", bottom: "17mm", left: "0mm" },
    });
    return Buffer.from(pdfBuffer);
  });
};
