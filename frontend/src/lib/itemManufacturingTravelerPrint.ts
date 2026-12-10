import type { AxiosInstance } from "axios";
import type { CatalogItem } from "../types/item.types";
import { isMakeItem } from "./itemFilters";
import headerLogoPng from "../assets/Itemlabelpdf/siheader.png";
import footerWatermarkPng from "../assets/Itemlabelpdf/Siwatermark.png";
import locationIconSvg from "../assets/Itemlabelpdf/location.svg";
import websiteIconSvg from "../assets/Itemlabelpdf/website.svg";
import phoneIconSvg from "../assets/Itemlabelpdf/phone.svg";

const SI_PRIMARY = "#A00000";
const SI_NAVY = "#0F172A";
const FOOTER_ADDRESS =
  "83 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB";
const COMPANY_WEBSITE = "www.strategic-innovations.co.uk";
const FOOTER_PHONE = "+44 1234 5687 890";

const PRINT_HEADER_H = "68px";
const PRINT_FOOTER_H = "58px";
const PRINT_PAGE_MARGIN_X = "10mm";

export type ItemTravelerPrintContext = {
  bomComponents: any[];
  routingOperations: any[];
  vendors: any[];
};

export type ItemTravelerPrintBuildInput = {
  item: CatalogItem;
  itemCode: string;
  qrDataUrl: string;
  bomComponents: any[];
  routingOperations: any[];
  vendors: any[];
  /** @deprecated use headerLogoSrc */
  logoSrc?: string;
  headerLogoSrc?: string;
  footerIconSrc?: string;
  locationIconSrc?: string;
  websiteIconSrc?: string;
  phoneIconSrc?: string;
};

export type ItemTravelerPrintAssets = {
  headerLogoSrc: string;
  footerIconSrc: string;
  locationIconSrc: string;
  websiteIconSrc: string;
  phoneIconSrc: string;
};

export function getItemTravelerPrintAssets(origin?: string): ItemTravelerPrintAssets {
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return {
    headerLogoSrc: resolvePrintAssetUrl(headerLogoPng, base),
    footerIconSrc: resolvePrintAssetUrl(footerWatermarkPng, base),
    locationIconSrc: resolvePrintAssetUrl(locationIconSvg, base),
    websiteIconSrc: resolvePrintAssetUrl(websiteIconSvg, base),
    phoneIconSrc: resolvePrintAssetUrl(phoneIconSvg, base),
  };
}

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolvePrintAssetUrl(assetUrl: string, origin = ""): string {
  if (/^https?:\/\//i.test(assetUrl) || assetUrl.startsWith("data:")) return assetUrl;
  const base = origin || (typeof window !== "undefined" ? window.location.origin : "");
  if (!base) return assetUrl;
  try {
    return new URL(assetUrl, base.endsWith("/") ? base : `${base}/`).href;
  } catch {
    return assetUrl;
  }
}

function formatTimestamp(d = new Date()): string {
  return d.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatFooterDate(d = new Date()): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function catalogItLabel(comp: { id?: number | null; itemId?: string | null }): string {
  if (comp.id != null && Number.isFinite(Number(comp.id))) {
    return `IT#${String(comp.id).padStart(4, "0")}`;
  }
  const code = String(comp.itemId || "").trim();
  return code || "";
}

function formatMinutesShort(mins: number): string {
  const n = Number(mins) || 0;
  return `${Math.round(n)}m`;
}

function formatRuntimeMinutes(mins: number): string {
  const n = Number(mins) || 0;
  return `${n.toFixed(2)}m`;
}

function statusIsActive(status: string): boolean {
  const s = String(status || "").trim().toLowerCase();
  return s === "active" || s === "published" || s === "approved";
}

function includeCostCell(
  compItem: Record<string, unknown>,
  includeCostInBom: boolean | undefined
): string {
  const isRaw =
    compItem.inventory_category === "Raw Material" ||
    compItem.itemCategory === "Raw Material";
  if (isRaw) {
    return `<span class="pill pill-muted">Auto</span>`;
  }
  const yes = includeCostInBom !== false;
  if (!yes) {
    return `<span class="pill pill-muted">No</span>`;
  }
  return `<span class="pill pill-yes">✓ Yes</span>`;
}

export async function fetchItemTravelerPrintContext(
  item: CatalogItem,
  api: AxiosInstance
): Promise<ItemTravelerPrintContext> {
  let bomComponents: any[] = [];
  let routingOperations: any[] = [];
  let vendors: any[] = [];
  const isMake = isMakeItem(item);

  if (isMake) {
    try {
      const bomRes = await api.get(`/api/bom/item/${item.id}`);
      if (bomRes.data?.ok && bomRes.data?.bom) bomComponents = bomRes.data.bom;
    } catch {
      /* optional */
    }
    try {
      const routingRes = await api.get(`/api/routing/item/${item.id}?includeStatus=true`);
      if (routingRes.data?.ok && routingRes.data?.routing) routingOperations = routingRes.data.routing;
    } catch {
      /* optional */
    }
    try {
      const vendorsRes = await api.get("/api/vendors");
      if (vendorsRes.data?.ok && vendorsRes.data?.vendors) vendors = vendorsRes.data.vendors;
    } catch {
      /* optional */
    }
  }

  return { bomComponents, routingOperations, vendors };
}

export function buildItemManufacturingTravelerPrintHtml(input: ItemTravelerPrintBuildInput): string {
  const {
    item,
    itemCode,
    qrDataUrl,
    bomComponents,
    routingOperations,
    vendors,
  } = input;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const defaults = getItemTravelerPrintAssets(origin);
  const headerLogoSrc =
    input.headerLogoSrc ?? input.logoSrc ?? defaults.headerLogoSrc;
  const footerIconSrc = input.footerIconSrc ?? defaults.footerIconSrc;
  const locationIconSrc = input.locationIconSrc ?? defaults.locationIconSrc;
  const websiteIconSrc = input.websiteIconSrc ?? defaults.websiteIconSrc;
  const phoneIconSrc = input.phoneIconSrc ?? defaults.phoneIconSrc;

  const itemSubtitle = item.itemSubtitle || "";
  const revision = item.revision ? String(item.revision).trim() : "";
  const subtitleLine = [itemSubtitle, revision ? `Rev: ${revision}` : ""].filter(Boolean).join(" · ");
  const itemType = item.item_type || "—";
  const itemUOM = item.unit_of_measure || "—";
  const itemCost =
    item.perUnitPrice != null && Number.isFinite(Number(item.perUnitPrice))
      ? `£${Number(item.perUnitPrice).toFixed(2)}`
      : "£0.00";
  const itemStatus = item.status || "Draft";
  const active = statusIsActive(itemStatus);
  const now = new Date();
  const timestamp = formatTimestamp(now);
  const footerDate = formatFooterDate(now);
  const isMake = isMakeItem(item);

  let bomSection = "";
  if (isMake && bomComponents.length > 0) {
    const totalBOMCost = bomComponents.reduce(
      (sum: number, c: any) => sum + (Number(c.componentCost) || 0),
      0
    );
    const rows = bomComponents
      .map((c: any) => {
        const compItem = c.componentItem || {};
        const compName = compItem.itemName || compItem.itemTitle || "N/A";
        const idLabel = catalogItLabel(compItem);
        const qty = c.quantityPerUnit ?? "—";
        const uom = c.unitOfMeasure || "Pieces";
        const unitPrice = c.unitPrice ? `£${parseFloat(String(c.unitPrice)).toFixed(2)}` : "—";
        const notes = c.notes || "—";
        return `
          <tr>
            <td class="col-component">
              <div class="cell-primary">${escapeHtml(String(compName))}</div>
              ${idLabel ? `<div class="cell-secondary">ID: ${escapeHtml(idLabel)}</div>` : ""}
            </td>
            <td class="col-qty num">${escapeHtml(String(qty))}</td>
            <td class="col-uom">${escapeHtml(String(uom))}</td>
            <td class="col-price num">${escapeHtml(unitPrice)}</td>
            <td class="col-include">${includeCostCell(compItem, c.includeCostInBom)}</td>
            <td class="col-notes">${escapeHtml(String(notes))}</td>
          </tr>`;
      })
      .join("");

    bomSection = `
      <section class="report-section">
        <div class="table-card">
          <div class="section-heading-bar">Bill of Materials (BOM)</div>
          <table class="data-table bom-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Quantity</th>
                <th>UOM</th>
                <th>Unit Price</th>
                <th>Include Cost</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="total-bar">
            <span>TOTAL BOM COST:</span>
            <span>£${totalBOMCost.toFixed(2)}</span>
          </div>
        </div>
      </section>`;
  }

  let routingSection = "";
  if (isMake && routingOperations.length > 0) {
    const totalSetupTime = routingOperations.reduce(
      (sum: number, op: any) => sum + (op.setupTimeMinutes || 0),
      0
    );
    const totalRuntime = routingOperations.reduce(
      (sum: number, op: any) => sum + Number(op.runtimePerUnitMinutes || 0),
      0
    );
    const totalMinutes = totalSetupTime + totalRuntime;
    const hours = Math.floor(totalMinutes / 60);
    const mins = Math.round(totalMinutes % 60);
    const totalTimeStr = totalMinutes >= 60 ? `${hours}h ${mins}m` : `${totalMinutes}m`;

    let totalCost = 0;
    routingOperations.forEach((op: any) => {
      if (!op.isSubcontracted && op.hourlyCostPerHour != null && op.hourlyCostPerHour > 0) {
        const opMinutes = (op.setupTimeMinutes || 0) + Number(op.runtimePerUnitMinutes || 0);
        totalCost += (opMinutes / 60) * op.hourlyCostPerHour;
      }
    });

    const denseClass = routingOperations.length > 6 ? " routing-table-dense" : "";

    const rows = routingOperations
      .map((op: any) => {
        const seq = op.operationSequence ?? "";
        const name = op.operationName || "Operation";
        let machineOrVendor = op.machineType || "—";
        if (op.isSubcontracted && op.vendorId && vendors.length > 0) {
          const vendor = vendors.find((v: any) => v.id === op.vendorId);
          if (vendor) machineOrVendor = vendor.vendorName || machineOrVendor;
        }
        const setup = op.isSubcontracted ? "—" : formatMinutesShort(op.setupTimeMinutes || 0);
        const runtime = op.isSubcontracted
          ? "—"
          : formatRuntimeMinutes(op.runtimePerUnitMinutes || 0);
        const notes = op.notes || "—";
        return `
          <tr>
            <td class="col-seq"><span class="seq-badge">${escapeHtml(String(seq))}</span></td>
            <td class="col-op-name">${escapeHtml(String(name))}</td>
            <td class="col-machine">${escapeHtml(String(machineOrVendor))}</td>
            <td class="col-time num">${escapeHtml(setup)}</td>
            <td class="col-time num">${escapeHtml(runtime)}</td>
            <td class="col-notes">${escapeHtml(String(notes))}</td>
          </tr>`;
      })
      .join("");

    routingSection = `
      <section class="report-section routing-section">
        <div class="table-card routing-table-card">
          <div class="section-heading-bar">Routing Operations</div>
          <table class="data-table routing-table${denseClass}">
            <colgroup>
              <col class="col-seq" />
              <col class="col-op-name" />
              <col class="col-machine" />
              <col class="col-time" />
              <col class="col-time" />
              <col class="col-notes" />
            </colgroup>
            <thead>
              <tr>
                <th>Seq</th>
                <th>Operation Name</th>
                <th>Machine / Process / Vendor</th>
                <th>Setup Time</th>
                <th>Runtime / Unit</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="summary-grid" aria-label="Routing totals">
          <div class="summary-card">
            <span class="summary-label">Total Operations</span>
            <span class="summary-value">${routingOperations.length}</span>
          </div>
          <div class="summary-card">
            <span class="summary-label">Total Setup Time</span>
            <span class="summary-value">${formatMinutesShort(totalSetupTime)}</span>
          </div>
          <div class="summary-card">
            <span class="summary-label">Total Runtime (1 unit)</span>
            <span class="summary-value">${formatRuntimeMinutes(totalRuntime)}</span>
          </div>
          <div class="summary-card">
            <span class="summary-label">Total Time</span>
            <span class="summary-value">${escapeHtml(totalTimeStr)}</span>
          </div>
          <div class="summary-card summary-card-accent">
            <span class="summary-label">Est. Cost (1 unit)</span>
            <span class="summary-value summary-value-cost">£${totalCost.toFixed(2)}</span>
          </div>
        </div>
      </section>`;
  }

  const statusBadge = active
    ? `<span class="badge badge-active"><span class="dot dot-green"></span>Active</span>`
    : `<span class="badge badge-neutral">${escapeHtml(itemStatus)}</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Item Report · ${escapeHtml(itemCode)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :root {
      --print-header-h: ${PRINT_HEADER_H};
      --print-footer-h: ${PRINT_FOOTER_H};
    }
    html, body {
      margin: 0;
      padding: 0;
      color: ${SI_NAVY};
      font-family: "Inter", system-ui, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: rgba(248, 250, 252, 0.6);
    }
    .print-main {
      flex: 1;
      width: 100%;
      max-width: 210mm;
      margin: 0 auto;
    }
    .sheet-inner {
      padding: 0 20px 28px;
    }
    .print-header.top-header {
      width: 100%;
      background: ${SI_PRIMARY};
      border-radius: 0 0 12px 12px;
      padding: 12px 20px;
      min-height: var(--print-header-h);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .top-header img.logo {
      height: 40px;
      width: auto;
      max-width: 220px;
      flex-shrink: 0;
      object-fit: contain;
      object-position: left center;
      display: block;
    }
    .header-meta {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }
    .meta-pill {
      background: rgba(0,0,0,0.22);
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #fff;
      white-space: nowrap;
    }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding: 18px 0 8px;
    }
    .hero-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 10px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 4px;
      border: 1px solid transparent;
      line-height: 15px;
      text-transform: uppercase;
      vertical-align: middle;
    }
    .badge-traveler {
      font-family: "Poppins", sans-serif;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 1px;
      color: ${SI_PRIMARY};
      background: #FDF2F2;
      border-color: rgba(160, 0, 0, 0.2);
    }
    .badge-active {
      font-family: "Inter", sans-serif;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.5px;
      color: #047857;
      background: #ECFDF5;
      border-color: #A7F3D0;
    }
    .badge-neutral {
      background: #F1F5F9;
      color: #64748B;
    }
    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }
    .dot-green { background: #10B981; }
    .hero-title {
      font-family: "Poppins", sans-serif;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0 0 4px;
      line-height: 1.15;
      word-break: break-word;
    }
    .hero-subtitle {
      margin: 0;
      color: #64748B;
      font-size: 13px;
    }
    .qr-block {
      text-align: center;
      flex-shrink: 0;
    }
    .qr-block img {
      width: 96px;
      height: 96px;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 4px;
      background: #fff;
      display: block;
    }
    .qr-caption {
      margin-top: 6px;
      font-size: 8px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: #94A3B8;
      text-transform: uppercase;
    }
    .section-rule {
      height: 2px;
      background: ${SI_PRIMARY};
      margin: 4px 0 12px;
      border-radius: 1px;
    }
    .info-cards {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      padding: 0 0 16px;
    }
    .info-card {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 14px;
      border-left: 4px solid #94A3B8;
      min-width: 0;
    }
    .info-card.cost {
      border-left-color: ${SI_PRIMARY};
    }
    .info-card .label {
      display: block;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #64748B;
      margin-bottom: 4px;
    }
    .info-card .value {
      font-family: "Poppins", sans-serif;
      font-size: 12px;
      font-weight: 600;
      color: ${SI_NAVY};
      word-break: break-word;
    }
    .type-dot {
      color: #2563EB;
      margin-right: 4px;
    }
    .content {
      padding: 0 0 16px;
    }
    .report-section {
      margin-top: 12px;
    }
    .report-section:first-child {
      margin-top: 0;
    }
    .section-heading-bar {
      width: 100%;
      max-width: 792px;
      height: 37px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      padding: 0 14px;
      margin: 0;
      font-family: "Poppins", sans-serif;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: ${SI_NAVY};
      background: #fff;
      border-bottom: 1px solid #E2E8F0;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .data-table thead {
      display: table-header-group;
    }
    .table-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
      overflow: hidden;
    }
    .table-card .data-table th {
      background: #fff;
    }
    .data-table th {
      text-align: left;
      font-family: "Inter", sans-serif;
      font-size: 11px;
      font-weight: 600;
      line-height: 16px;
      letter-spacing: 0.55px;
      text-transform: uppercase;
      color: #334155;
      padding: 10px 12px;
      border-bottom: 1px solid #E2E8F0;
    }
    .data-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #F1F5F9;
      vertical-align: top;
      word-wrap: break-word;
      overflow-wrap: anywhere;
      background: #fff;
    }
    .routing-table tbody tr {
      break-inside: auto;
      page-break-inside: auto;
    }
    .routing-table-dense tbody tr {
      break-inside: auto;
      page-break-inside: auto;
    }
    .bom-table tbody tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .bom-table .col-component { width: 28%; }
    .bom-table .col-qty { width: 10%; }
    .bom-table .col-uom { width: 12%; }
    .bom-table .col-price { width: 14%; }
    .bom-table .col-include { width: 16%; }
    .bom-table .col-notes { width: 20%; }
    .routing-table col.col-seq { width: 8%; }
    .routing-table col.col-op-name { width: 22%; }
    .routing-table col.col-machine { width: 28%; }
    .routing-table col.col-time { width: 12%; }
    .routing-table col.col-notes { width: 18%; }
    .routing-table-dense td,
    .routing-table-dense th {
      padding-top: 7px;
      padding-bottom: 7px;
      font-size: 10px;
    }
    .routing-table-dense .seq-badge {
      width: 22px;
      height: 22px;
      font-size: 10px;
    }
    .cell-primary {
      font-family: "Poppins", sans-serif;
      font-weight: 600;
      font-size: 11px;
    }
    .cell-secondary {
      font-size: 9px;
      color: #64748B;
      margin-top: 2px;
    }
    .num { white-space: nowrap; }
    .seq-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #E0F2FE;
      color: #0369A1;
      font-weight: 700;
      font-size: 11px;
    }
    .col-op-name, .col-machine {
      font-family: "Poppins", sans-serif;
      font-weight: 500;
      font-size: 11px;
      line-height: 1.35;
    }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 600;
    }
    .pill-yes {
      background: #DCFCE7;
      color: #15803D;
    }
    .pill-muted {
      background: #F1F5F9;
      color: #64748B;
    }
    .total-bar {
      margin-top: 0;
      background: ${SI_PRIMARY};
      color: #fff;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      font-family: "Poppins", sans-serif;
      font-weight: 700;
      font-size: 12px;
      border-radius: 0;
    }
    .routing-section .summary-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 10px;
      margin: 12px 0 0;
      padding: 0;
      max-width: 792px;
      width: 100%;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .summary-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 12px 10px;
      text-align: center;
      min-width: 0;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .summary-card-accent {
      background: #FEF2F2;
      border-color: #FECACA;
    }
    .summary-card-accent .summary-label {
      color: ${SI_PRIMARY};
    }
    .summary-label {
      display: block;
      font-size: 7px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #64748B;
      margin-bottom: 4px;
      line-height: 1.25;
    }
    .summary-value {
      font-family: "Poppins", sans-serif;
      font-size: 13px;
      font-weight: 700;
    }
    .summary-value-cost {
      color: #059669;
    }
    .print-footer.bottom-footer {
      width: 100%;
      background: ${SI_PRIMARY};
      border-radius: 12px 12px 0 0;
      color: #fff;
      padding: 10px 20px;
      min-height: var(--print-footer-h);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      font-size: 8px;
      font-weight: 600;
      margin-top: auto;
      box-sizing: border-box;
    }
    .footer-brand img.footer-icon {
      width: 28px;
      height: 34px;
      display: block;
      object-fit: contain;
    }
    .footer-contact {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 8px;
      line-height: 1.35;
    }
    .footer-line {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .footer-line img {
      width: 10px;
      height: 10px;
      flex-shrink: 0;
      opacity: 0.95;
    }
    .footer-meta {
      text-align: right;
      flex-shrink: 0;
      font-size: 8px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      line-height: 1.4;
    }
    .page-pill {
      display: inline-block;
      margin-top: 4px;
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.15);
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 700;
      letter-spacing: 0.06em;
      font-size: 7px;
    }
    .print-end-spacer {
      height: 0;
      width: 100%;
    }
    @media print {
      @page {
        size: A4;
        margin: ${PRINT_HEADER_H} ${PRINT_PAGE_MARGIN_X} ${PRINT_FOOTER_H} ${PRINT_PAGE_MARGIN_X};
      }
      html, body {
        background: rgba(248, 250, 252, 0.6);
      }
      .doc-body {
        display: block;
        min-height: auto;
        background: rgba(248, 250, 252, 0.6);
      }
      .print-header.top-header {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        z-index: 1000;
        border-radius: 0 0 12px 12px;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .print-footer.bottom-footer {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        z-index: 1000;
        margin-top: 0;
        border-radius: 12px 12px 0 0;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .print-main {
        max-width: none;
        padding-top: 0;
        padding-bottom: 0;
      }
      .print-end-spacer {
        height: 12px;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .routing-section .summary-grid {
        margin-top: 12px;
        margin-bottom: 8px;
      }
      .routing-section {
        break-inside: auto;
      }
      .bom-table tbody tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .routing-table tbody tr {
        break-inside: auto;
        page-break-inside: auto;
      }
      .table-card {
        break-inside: auto;
        page-break-inside: auto;
      }
    }
  </style>
</head>
<body class="doc-body">
  <header class="print-header top-header">
    <img class="logo" src="${escapeHtml(headerLogoSrc)}" alt="Strategic Innovations" />
    <div class="header-meta">
      <div class="meta-pill">Timestamp: ${escapeHtml(timestamp)}</div>
      <div class="meta-pill">Item Report · ${escapeHtml(itemCode)}</div>
    </div>
  </header>

  <main class="print-main">
    <div class="sheet-inner">
      <div class="hero">
        <div class="hero-main">
          <div class="hero-badges">
            <span class="badge badge-traveler">Manufacturing Traveler</span>
            ${statusBadge}
          </div>
          <h1 class="hero-title">${escapeHtml(item.itemName || itemCode)}</h1>
          ${subtitleLine ? `<p class="hero-subtitle">${escapeHtml(subtitleLine)}</p>` : ""}
        </div>
        ${
          qrDataUrl
            ? `<div class="qr-block">
          <img src="${qrDataUrl}" alt="QR code" />
          <div class="qr-caption">Scan to verify</div>
        </div>`
            : ""
        }
      </div>

      <div class="section-rule"></div>

      <div class="info-cards">
        <div class="info-card">
          <span class="label">Item Code</span>
          <span class="value">${escapeHtml(itemCode)}</span>
        </div>
        <div class="info-card">
          <span class="label">Item Type</span>
          <span class="value"><span class="type-dot">•</span>${escapeHtml(itemType)}</span>
        </div>
        <div class="info-card">
          <span class="label">Inventory UOM</span>
          <span class="value">${escapeHtml(itemUOM)}</span>
        </div>
        <div class="info-card cost">
          <span class="label">Unit Cost</span>
          <span class="value">${escapeHtml(itemCost)}</span>
        </div>
      </div>

      <div class="content">
        ${bomSection}
        ${routingSection}
      </div>
    </div>
    <div class="print-end-spacer" aria-hidden="true"></div>
  </main>

  <footer class="print-footer bottom-footer">
    <div class="footer-brand">
      <img class="footer-icon" src="${escapeHtml(footerIconSrc)}" alt="" />
    </div>
    <div class="footer-contact">
      <div class="footer-line">
        <img src="${escapeHtml(locationIconSrc)}" alt="" />
        <span>${escapeHtml(FOOTER_ADDRESS)}</span>
      </div>
      <div class="footer-line">
        <img src="${escapeHtml(websiteIconSrc)}" alt="" />
        <span>${escapeHtml(COMPANY_WEBSITE)}</span>
      </div>
      <div class="footer-line">
        <img src="${escapeHtml(phoneIconSrc)}" alt="" />
        <span>${escapeHtml(FOOTER_PHONE)}</span>
      </div>
    </div>
    <div class="footer-meta">
      <div>Revision No. 01</div>
      <div>${escapeHtml(footerDate)}</div>
      <div class="page-pill">Page 1 of 1</div>
    </div>
  </footer>
</body>
</html>`;
}

export function openItemManufacturingTravelerPrintWindow(html: string): boolean {
  const printWindow = window.open("", "_blank", "width=900,height=900");
  if (!printWindow) return false;
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();

  const runPrint = () => {
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };

  const waitForImages = () => {
    const doc = printWindow.document;
    const imgs = Array.from(doc.images);
    if (imgs.length === 0) {
      setTimeout(runPrint, 150);
      return;
    }
    let pending = imgs.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0) setTimeout(runPrint, 150);
    };
    imgs.forEach((img) => {
      if (img.complete) done();
      else {
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      }
    });
  };

  if (printWindow.document.readyState === "complete") waitForImages();
  else printWindow.addEventListener("load", waitForImages, { once: true });

  return true;
}
