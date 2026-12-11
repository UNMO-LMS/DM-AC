import puppeteer from "puppeteer";
import path from "path";
import fs from "fs";
import {
  COMPANY_PHONE,
  COMPANY_EMAIL,
  COMPANY_BANK_ACCOUNT_NUMBER,
  COMPANY_BANK_SORT_CODE,
  COMPANY_BANK_IBAN,
  COMPANY_BANK_BIC,
  COMPANY_BANK_NAME,
} from "../constants/company";
import { sanitizeUserFacingRef } from "../lib/externalAccountingRef";
import { PdfTemplate, PdfDocumentType } from "../entity/PdfTemplate";
import { PdfTemplateService } from "../services/pdfTemplate.service";
import {
  formatRevisionString,
  readPdfAssetDataUri,
  renderPdfFooterTemplate,
  renderPdfHeaderTemplate,
  renderInvoiceStampAndSignatureHtml,
} from "../pdf/siPdfChrome";

export const getTemplateSafe = async (type: PdfDocumentType, override?: Partial<PdfTemplate>): Promise<PdfTemplate | undefined> => {
  if (override) return override as PdfTemplate;
  try {
    return await PdfTemplateService.getTemplate(type);
  } catch {
    return undefined;
  }
};

/**
 * Launches a headless browser, resilient to the bundled Chromium being missing.
 */
const launchBrowser = async () => {
  const args = ["--no-sandbox", "--disable-setuid-sandbox"];
  const attempts: Parameters<typeof puppeteer.launch>[0][] = [];
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    attempts.push({ headless: true, args, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
  }
  attempts.push({ headless: true, args });
  attempts.push({ headless: true, args, channel: "chrome" });

  let lastErr: unknown;
  for (const opts of attempts) {
    try {
      return await puppeteer.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
};

export interface PurchaseOrderData {
  poNumber: string;
  docCode?: string;
  revisionNo?: string | number;
  vendor: string;
  contactName: any;
  vendorEmail?: string;
  vendorPhone?: string;
  poType?: string;
  issuedDate: string;
  dueDate: string;
  shipTo: string;
  billingAddress: string;
  paymentTerms: string;
  invoiceTo?: string;
  items: Array<{
    name: string;
    description?: string;
    price: number;
    quantity: number;
    unit: string;
    dueDate?: string;
    subtotal: number;
  }>;
  subtotal: number;
  discount?: number;
  discountType?: string;
  discountValue?: number;
  tax?: number;
  total: number;
  shippingCost?: number;
  certificationsCharge?: number;
  certificationsTitle?: string;
  leadTime?: string;
  notes: string;
  additionalNote?: string;
  status: string;
  raisedBy?: string;
  quoteRef?: string;
  requiredDocumentation?: string[];
  /** Customer blank PO — no vendor prices on the document. */
  hidePrices?: boolean;
}

export interface SalesOrderData {
  salesOrderNumber: string;
  docCode?: string;
  revisionNo?: string | number;
  customer: string;
  contactName: any;
  customerEmail?: string;
  customerPhone?: string;
  customerPO?: string;
  salesPerson?: string;
  issuedDate: string;
  dueDate: string;
  shipTo: string;
  billingAddress: string;
  paymentTerms: string;
  shippingMethod?: string;
  items: Array<{
    name: string;
    description?: string;
    price: number;
    quantity: number;
    unit: string;
    leadTime?: string;
    deliveryDue?: string;
    subtotal: number;
  }>;
  subtotal: number;
  discount?: number;
  discountType?: string;
  discountValue?: number;
  tax?: number;
  total: number;
  shippingCost?: number;
  certificationsCharge?: number;
  certificationsTitle?: string;
  leadTime?: string;
  exclusions?: string;
  details?: string;
  notes: string;
  status: string;
}

export interface QuotationData {
  quotationNumber: string;
  docCode?: string;
  revisionNo?: string | number;
  customer: string;
  contactName: any;
  customerEmail?: string;
  customerPhone?: string;
  customerPO?: string;
  salesPerson?: string;
  issuedDate: string;
  validUntil: string;
  shipTo: string;
  billingAddress: string;
  paymentTerms: string;
  shippingMethod?: string;
  leadTime?: string;
  exclusions?: string;
  items: Array<{
    name: string;
    description?: string;
    price: number;
    quantity: number;
    unit: string;
    subtotal: number;
    leadTime?: string;
    lead_time?: string;
    notes?: string | null;
    priceTiers?: Array<{ minQty: number; unitPrice: number; leadTime?: string | null }>;
    markup_pct?: number | null;
    markupPct?: number | null;
  }>;
  subtotal: number;
  discount?: number;
  discountType?: string;
  discountValue?: number;
  tax?: number;
  total: number;
  shippingCost?: number;
  certificationsCharge?: number;
  certificationsTitle?: string;
  notes: string;
  status: string;
  currencyCode?: string | null;
}

const todayDateOnly = (): string => {
  return new Date().toISOString().slice(0, 10);
};

const escapeHtml = (text: string): string => {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

const formatGbp = (value: number | undefined | null) =>
  formatPdfCurrency(value, "GBP");

/** Quotation PDF amounts — matches in-app quotation currency (£ for GBP). */
export function pdfCurrencySymbol(currency?: string | null): string {
  const upper = String(currency || "GBP").trim().toUpperCase();
  if (upper === "GBP" || upper === "£") return "£";
  if (upper === "EUR" || upper === "€") return "€";
  if (upper === "USD" || upper === "$") return "$";
  if (upper === "CAD") return "CA$";
  if (upper === "AUD") return "AU$";
  return "£";
}

export function formatPdfCurrency(value: number | undefined | null, currency?: string | null): string {
  const sym = pdfCurrencySymbol(currency);
  return `${sym}${(Number(value) || 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Robustly parses and formats Point of Contact (POC) data.
 * Handles plain strings, JSON string arrays/objects, or structured contact lists,
 * returning formatted names, emails, and phone numbers without raw JSON strings.
 */
export interface ParsedContactInfo {
  name: string;
  email: string;
  phone: string;
}

export const parseContactData = (
  rawContact: any,
  fallbackEmail?: string | null,
  fallbackPhone?: string | null
): ParsedContactInfo => {
  let names: string[] = [];
  let emails: string[] = [];
  let phones: string[] = [];

  const extractObj = (obj: any) => {
    if (!obj || typeof obj !== "object") return;
    const name = obj.fullName || obj.name || obj.contactName || obj.contact_name || "";
    const email = obj.email || obj.emailAddress || "";
    const phone = obj.phone || obj.phoneNo || obj.mobile || "";
    if (name) names.push(String(name).trim());
    if (email) emails.push(String(email).trim());
    if (phone) phones.push(String(phone).trim());
  };

  const processVal = (val: any) => {
    if (!val) return;
    if (typeof val === "object") {
      if (Array.isArray(val)) {
        val.forEach(extractObj);
      } else {
        extractObj(val);
      }
      return;
    }

    const str = String(val).trim();
    if ((str.startsWith("[") && str.endsWith("]")) || (str.startsWith("{") && str.endsWith("}"))) {
      try {
        const parsed = JSON.parse(str);
        processVal(parsed);
        return;
      } catch (err) { }
    }

    if (str) names.push(str);
  };

  processVal(rawContact);

  const finalName = names.filter(Boolean).join(" / ") || "-";
  const finalEmail = emails.filter(Boolean).join(", ") || fallbackEmail || "-";
  const finalPhone = phones.filter(Boolean).join(" / ") || fallbackPhone || "-";

  return { name: finalName, email: finalEmail, phone: finalPhone };
};

const renderProductCell = (name: string, description?: string | null, notes?: string | null): string => {
  const safeName = escapeHtml(name || "-");
  const safeDescription = escapeHtml((description || "").trim());
  const safeNotes = escapeHtml((notes || "").trim());
  let html = `<div style="font-weight:700;font-size:12px;color:#111827;line-height:1.3;">${safeName}</div>`;
  if (safeDescription) {
    html += `<div style="font-weight:500;font-size:10px;color:#4B5563;line-height:1.35;margin-top:2px;text-transform:uppercase;letter-spacing:0.02em;">${safeDescription}</div>`;
  }
  if (safeNotes) {
    html += `<div style="font-size:10px;color:#92400E;background:#FFFBEB;border:1px solid #FEF3C7;border-left:2.5px solid #D97706;padding:2px 6px;border-radius:3px;margin-top:3.5px;line-height:1.35;display:inline-block;max-width:100%;text-align:left;"><span style="font-weight:700;color:#B45309;font-size:9.5px;text-transform:uppercase;letter-spacing:0.3px;margin-right:4px;">Note:</span><span style="color:#78350F;">${safeNotes}</span></div>`;
  }
  return html;
};

// Vector SVG Icons for Section Cards & Logistics Grid
const svgUserIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`;
const svgClipboardIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 16H5V5h2v2h10V5h2v14z"/></svg>`;
const svgPinIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`;
const svgCardIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z"/></svg>`;
const svgTruckIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>`;
const svgInvoiceIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#BF0B1B" style="vertical-align: -2px; margin-right: 6px;"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>`;

/** Shared SI branded Canva design base styles with warm cream background and watermark */
const getSiPdfBaseStyles = (template?: Partial<PdfTemplate>): string => {
  const primary = template?.primaryColor || "#BF0B1B";
  const secondary = template?.secondaryColor || "#F3D0D3";
  const fontFamily = template?.fontFamily || '"Inter", Arial, sans-serif';
  const customCss = template?.customCss || "";

  return `
  @page {
    size: A4;
    margin-top: 16mm;
    margin-bottom: 16mm;
    margin-left: 0;
    margin-right: 0;
  }
  :root { color-scheme: light; font-family: ${fontFamily}; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    background: #FAF4F4;
    color: #221c35;
    width: 210mm;
  }
  .pdf-page {
    width: 210mm;
    min-height: auto;
    background: #FAF4F4;
    padding: 0;
    box-sizing: border-box;
    display: block;
    color: #221c35;
    position: relative;
    font-family: ${fontFamily};
  }
  .pdf-page::before {
    content: "";
    position: fixed;
    inset: 0;
    background-image:
      radial-gradient(#E8B4B8 1px, transparent 1px),
      url("${readPdfAssetDataUri("si14.png")}");
    background-position: 0 0, center 62%;
    background-size: 14px 14px, 56%;
    background-repeat: repeat, no-repeat;
    opacity: 0.38;
    z-index: 0;
    pointer-events: none;
  }
  .pdf-content-wrapper {
    position: relative;
    z-index: 2;
    min-height: auto;
    margin-top: 0;
    padding: 10px 42px 10px 42px;
    display: block;
  }

  /* Header Title Row */
  .pdf-title-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 6px;
    margin-bottom: 16px;
  }
  .pdf-title-main {
    font-size: 25px;
    font-weight: 800;
    color: #1E1E1E;
    letter-spacing: 0.02em;
    line-height: 1.15;
    text-transform: uppercase;
  }
  .pdf-title-sub {
    font-size: 25px;
    font-weight: 800;
    color: ${primary};
    letter-spacing: 0.02em;
    line-height: 1.15;
    text-transform: uppercase;
  }
  .pdf-title-line {
    width: 65px;
    height: 3.5px;
    background: ${primary};
    margin-top: 6px;
    border-radius: 2px;
  }
  .pdf-doc-number {
    font-size: 25px;
    font-weight: 800;
    color: #1E1E1E;
    letter-spacing: 0.02em;
  }
  .pdf-doc-number.red {
    color: ${primary};
  }

  /* Cards Row (Customer / Order Info) */
  .pdf-info-cards-row {
    display: flex;
    gap: 16px;
    margin-bottom: 14px;
    page-break-inside: avoid;
  }
  .pdf-card {
    flex: 1;
    background: #FFF5F5;
    border: 1px solid ${secondary};
    border-radius: 12px;
    padding: 12px 16px;
    box-shadow: 0 1px 3px rgba(191, 11, 27, 0.03);
  }
  .pdf-card-header {
    font-size: 11px;
    font-weight: 800;
    color: ${primary};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
  }
  .pdf-card-table {
    width: 100%;
    border-collapse: collapse;
  }
  .pdf-card-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 5px 0;
    font-size: 11px;
    border-bottom: 1px solid rgba(240, 208, 211, 0.6);
  }
  .pdf-card-row:last-child {
    border-bottom: none;
  }
  .pdf-card-label {
    font-weight: 700;
    color: #1E1E1E;
    width: 110px;
    flex-shrink: 0;
  }
  .pdf-card-value {
    font-weight: 400;
    color: #333333;
    text-align: right;
    word-break: break-word;
    flex-grow: 1;
  }

  /* Single Container 2x2 Logistics Card (Billing, Shipping, Payment Terms, Shipping Method / Invoice To) */
  .pdf-logistics-card {
    background: #FFF5F5;
    border: 1px solid ${secondary};
    border-radius: 12px;
    padding: 0;
    margin-bottom: 16px;
    page-break-inside: avoid;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(191, 11, 27, 0.03);
  }
  .pdf-logistics-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .pdf-logistics-cell {
    padding: 12px 16px;
    border-right: 1px solid #F0D0D3;
    border-bottom: 1px solid #F0D0D3;
  }
  .pdf-logistics-cell:nth-child(2n) {
    border-right: none;
  }
  .pdf-logistics-cell:nth-last-child(-n+2) {
    border-bottom: none;
  }
  .pdf-logistics-header {
    font-size: 10.5px;
    font-weight: 800;
    color: ${primary};
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 4px;
    display: flex;
    align-items: center;
  }
  .pdf-logistics-value {
    font-size: 11px;
    font-weight: 400;
    color: #221C35;
    line-height: 1.35;
    white-space: pre-wrap;
  }

  /* Product Items Table */
  .pdf-table-wrapper {
    margin-top: 14px;
    margin-bottom: 16px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid #F0D0D3;
  }
  .pdf-table {
    width: 100%;
    border-collapse: collapse;
    border-spacing: 0;
    border: none;
    background: #FFFFFF;
    table-layout: fixed;
  }
  .pdf-table thead tr {
    background: ${primary};
    color: #FFFFFF;
  }
  .pdf-table th {
    padding: 8px 10px;
    font-size: 10.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    text-align: center;
    border-right: 1px solid rgba(255, 255, 255, 0.2);
    border-bottom: 1px solid #F0D0D3;
  }
  .pdf-table th:first-child { text-align: center; width: 36px; }
  .pdf-table th:last-child { border-right: none; }
  .pdf-table td {
    padding: 8px 10px;
    font-size: 11px;
    color: #221C35;
    border-bottom: 1px solid #F0D0D3;
    border-right: 1px solid #F0D0D3;
    vertical-align: middle;
    font-weight: 400;
  }
  .pdf-table td:first-child { text-align: center; font-weight: 400; }
  .pdf-table td:last-child { border-right: none; }
  .pdf-table tbody tr:last-child td { border-bottom: none; }

  /* Ensure an unambiguous top divisional border between items */
  .pdf-table tbody tr.pdf-qi-main:not(:first-child) td {
    border-top: 1px solid #F0D0D3 !important;
  }

  /* Price breaks — same 7 columns as header so QTY/SUBTOTAL align exactly */
  .pdf-qi-main td {
    background: #FFFCFC;
    vertical-align: middle;
  }
  .pdf-qi-main-with-breaks td {
    border-bottom: none !important;
  }
  .pdf-qi-main-with-breaks:not(.pdf-qi-last-item) td.pdf-qi-index,
  .pdf-qi-main-with-breaks:not(.pdf-qi-last-item) td.pdf-qi-product {
    border-bottom: 1px solid #F0D0D3 !important;
  }
  .pdf-qi-main td.pdf-qi-subtotal {
    font-weight: 700 !important;
    text-align: right !important;
  }
  .pdf-qi-main-with-breaks td.pdf-qi-index,
  .pdf-qi-main-with-breaks td.pdf-qi-product {
    vertical-align: top !important;
  }
  .pdf-pb-row td {
    background: #FFFCFC !important;
    border-top: none !important;
    border-bottom: none !important;
    border-right: 1px solid #F0D0D3 !important;
    padding: 8px 10px !important;
    vertical-align: middle !important;
    font-weight: 400 !important;
    color: #221C35 !important;
  }
  .pdf-pb-row td:last-child { border-right: none !important; }
  .pdf-pb-row-last:not(.pdf-pb-last-item) td {
    border-bottom: 1px solid #F0D0D3 !important;
  }
  .pdf-pb-last-item td {
    border-bottom: none !important;
  }
  .pdf-pb-price {
    text-align: center !important;
  }
  .pdf-pb-qty {
    text-align: center !important;
    font-weight: 500;
  }
  .pdf-pb-subtotal {
    text-align: right !important;
    font-weight: 700 !important;
    font-size: 12px !important;
  }

  /* Bottom Container (Notes & Totals) */
  .pdf-footer-container {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 20px;
    margin-top: 14px;
  }
  .pdf-footer-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
    flex-shrink: 0;
  }
  .pdf-footer-left {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .pdf-bottom-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .pdf-bottom-label {
    font-size: 10px;
    font-weight: 800;
    color: ${primary};
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .pdf-bottom-value {
    font-size: 11px;
    font-weight: 400;
    color: #221C35;
    line-height: 1.45;
    white-space: pre-wrap;
  }
  .pdf-bottom-value ul {
    margin: 2px 0 0 0;
    padding-left: 16px;
    list-style-type: disc;
    white-space: normal;
  }
  .pdf-bottom-value li {
    margin-bottom: 4px;
    line-height: 1.35;
    white-space: normal;
  }
  .pdf-bottom-value strong {
    font-weight: 800;
    color: #1E1E1E;
  }
  .pdf-disclaimer {
    margin-top: 10px;
    font-size: 10px;
    line-height: 1.45;
    color: #4B4665;
    font-weight: 500;
  }
  .pdf-disclaimer p {
    margin-bottom: 4px;
  }
  .pdf-copyright {
    color: ${primary};
    font-weight: 800;
    font-size: 10.5px;
    margin-top: 6px;
  }

  /* Universal Canva Pricing Totals Card */
  .pdf-so-totals-card {
    width: 245px;
    flex-shrink: 0;
    background: #FFF5F5;
    border: 1px solid ${secondary};
    border-radius: 12px;
    padding: 14px 16px;
    margin-left: auto;
    page-break-inside: avoid;
  }
  .pdf-so-total-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 24px;
    font-size: 13px;
    color: #1E1E1E;
    padding: 4px 0;
  }
  .pdf-so-total-row > span:first-child {
    font-weight: 700;
    flex: 1;
    min-width: 0;
  }
  .pdf-so-total-row > span:last-child {
    font-weight: 400;
    text-align: right;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .pdf-so-total-divider {
    border-bottom: 2px solid ${primary};
    margin: 8px 0;
  }
  .pdf-so-total-final-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 24px;
    font-size: 18px;
    color: ${primary};
    padding-top: 2px;
  }
  .pdf-so-total-final-row > span:first-child {
    font-weight: 800;
    flex: 1;
    min-width: 0;
  }
  .pdf-so-total-final-row > span:last-child {
    font-weight: 400;
    text-align: right;
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* Required Documentation Checklist */
  .pdf-required-doc-section { margin-top: 8px; }
  .pdf-required-doc-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 14px;
    margin-top: 4px;
    font-size: 9px;
    font-weight: 700;
    color: #221C35;
  }
  .pdf-required-doc-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .pdf-required-doc-check {
    width: 13px;
    height: 13px;
    border: 1.5px solid ${primary};
    border-radius: 2px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: ${primary};
    font-weight: 900;
  }

  /* Terms & Conditions Section */
  .pdf-terms-heading {
    display: inline-block;
    padding: 6px 0;
    border-bottom: 2.5px solid ${primary};
    color: #1E1E1E;
    font-weight: 800;
    font-size: 16px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-top: 16px;
    margin-bottom: 12px;
  }
  .pdf-terms-list {
    margin-left: 18px;
    font-size: 10.5px;
    line-height: 1.55;
    color: #333333;
    font-weight: 500;
  }
  .pdf-terms-list li {
    margin-bottom: 6px;
  }

  ${customCss}
  `;
};

type SiPartyRow = { label: string; value: string };
type SiFooterItem = { label: string; value: string };

const renderSiBrandedDocument = (opts: {
  title: string;
  docCode: string;
  titleBarHtml: string;
  docNumber: string;
  isDocNumberRed?: boolean;
  partyHeaderLabel: string;
  orderHeaderLabel?: string;
  partyRows: SiPartyRow[];
  issuedRows: SiPartyRow[];
  billingAddress?: string;
  shippingAddress?: string;
  paymentTerms?: string;
  extraLogisticsCellHtml?: string;
  customLogisticsHtml?: string;
  itemsHeadHtml: string;
  itemsBodyHtml: string;
  footerLeft: SiFooterItem[];
  footerExtraHtml?: string;
  footerRightExtraHtml?: string;
  totalsCardHtml: string;
  closingHtml: string;
  template?: Partial<PdfTemplate>;
  includeVisualHeaderFooter?: boolean;
  issuedDate?: string;
  revisionNo?: string | number;
}): string => {
  const partyHtml = opts.partyRows
    .map(
      (r) => `
        <div class="pdf-card-row">
          <span class="pdf-card-label">${escapeHtml(r.label)}</span>
          <span class="pdf-card-value">${escapeHtml(r.value || "-")}</span>
        </div>`
    )
    .join("");

  const issuedHtml = opts.issuedRows
    .map(
      (r) => `
        <div class="pdf-card-row">
          <span class="pdf-card-label">${escapeHtml(r.label)}</span>
          <span class="pdf-card-value">${escapeHtml(r.value || "-")}</span>
        </div>`
    )
    .join("");

  const footerLeftHtml =
    opts.footerLeft
      .map(
        (r) => `
        <div class="pdf-bottom-item">
          <span class="pdf-bottom-label">${escapeHtml(r.label)}</span>
          <div class="pdf-bottom-value">${r.value || "-"}</div>
        </div>`
      )
      .join("") + (opts.footerExtraHtml || "");

  const docNumberClass = opts.isDocNumberRed ? "pdf-doc-number red" : "pdf-doc-number";

  const logisticsCardHtml = opts.customLogisticsHtml
    ? `<div class="pdf-logistics-card">${opts.customLogisticsHtml}</div>`
    : `
        <div class="pdf-logistics-card">
          <div class="pdf-logistics-grid">
            <div class="pdf-logistics-cell">
              <div class="pdf-logistics-header">${svgPinIcon} BILLING ADDRESS</div>
              <div class="pdf-logistics-value">${escapeHtml(opts.billingAddress || "-")}</div>
            </div>
            <div class="pdf-logistics-cell">
              <div class="pdf-logistics-header">${svgPinIcon} SHIPPING ADDRESS</div>
              <div class="pdf-logistics-value">${escapeHtml(opts.shippingAddress || opts.billingAddress || "-")}</div>
            </div>
            <div class="pdf-logistics-cell">
              <div class="pdf-logistics-header">${svgCardIcon} PAYMENT TERMS</div>
              <div class="pdf-logistics-value">${escapeHtml(opts.paymentTerms || "-")}</div>
            </div>
            ${opts.extraLogisticsCellHtml || ""}
          </div>
        </div>`;

  const topHeaderHtml = opts.includeVisualHeaderFooter
    ? renderPdfHeaderTemplate(opts.docCode, opts.revisionNo || "01", opts.template)
    : "";

  const bottomFooterHtml = opts.includeVisualHeaderFooter
    ? renderPdfFooterTemplate(opts.issuedDate || todayDateOnly(), opts.revisionNo || "01", opts.template)
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(opts.title)}</title>
    <style>
      ${getSiPdfBaseStyles(opts.template)}
      ${opts.includeVisualHeaderFooter ? `
        @page { margin: 0; }
        html, body { margin: 0; padding: 0; overflow: hidden; background: #FAF4F4; width: 210mm; min-height: 297mm; }
        .pdf-page { width: 210mm; min-height: 297mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
        .pdf-content-wrapper { flex: 1; padding: 16px 42px 24px 42px; }
      ` : ""}
    </style>
  </head>
  <body>
    <div class="pdf-page">
      ${topHeaderHtml}
      <div class="pdf-content-wrapper">
        <div class="pdf-title-row">
          <div>
            ${opts.titleBarHtml}
          </div>
          <div class="${docNumberClass}">${escapeHtml(opts.docNumber)}</div>
        </div>

        <div class="pdf-info-cards-row">
          <div class="pdf-card">
            <div class="pdf-card-header">${svgUserIcon} ${escapeHtml(opts.partyHeaderLabel)}</div>
            <div class="pdf-card-table">${partyHtml}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-header">${svgClipboardIcon} ${escapeHtml(opts.orderHeaderLabel || "ORDER INFORMATION")}</div>
            <div class="pdf-card-table">${issuedHtml}</div>
          </div>
        </div>

        ${logisticsCardHtml}

        <div class="pdf-table-wrapper">
          <table class="pdf-table">
            <thead>${opts.itemsHeadHtml}</thead>
            <tbody>${opts.itemsBodyHtml}</tbody>
          </table>
        </div>

        <div class="pdf-footer-container">
          <div class="pdf-footer-left">${footerLeftHtml}</div>
          <div class="pdf-footer-right">
            ${opts.totalsCardHtml}
            ${opts.footerRightExtraHtml || ""}
          </div>
        </div>

        <div class="pdf-disclaimer">${opts.closingHtml}</div>
      </div>
      ${bottomFooterHtml}
    </div>
  </body>
</html>`;
};

const PO_REQUIRED_DOC_OPTIONS: Array<{ key: string; label: string }> = [
  { key: "certificate_of_conformity", label: "CERTIFICATE OF CONFORMITY" },
  { key: "dimensional_inspection", label: "DIMENSIONAL INSPECTION REPORT" },
  { key: "mill_test_certificate", label: "BS EN 10204 3.1 MILL TEST CERTIFICATE" },
  { key: "supplied_qty_100", label: "100% SUPPLIED QTY" },
  { key: "non_destructive_exam", label: "NON-DESTRUCTIVE EXAM. RESULTS" },
  { key: "batch_sample_10pcs", label: "BATCH SAMPLE QTY 10 Pcs" },
  { key: "mechanical_test_results", label: "OTHER MECHANICAL TEST RESULTS" },
];

const renderRequiredDocumentationHtml = (
  selected: string[] | undefined | null,
  template?: Partial<PdfTemplate>
) => {
  const customOptions = template?.infoFieldsConfig?.requiredDocOptions as Array<{ key: string; label: string }> | undefined;
  const options = Array.isArray(customOptions) && customOptions.length > 0 ? customOptions : PO_REQUIRED_DOC_OPTIONS;
  const title = (template?.infoFieldsConfig?.requiredDocTitle as string) || "REQUIRED DOCUMENTATION (PER LINE)";

  const selectedSet = new Set(Array.isArray(selected) ? selected : []);
  const rows = options.map((opt) => {
    const ticked = selectedSet.has(opt.key);
    const cls = ticked ? "pdf-required-doc-check ticked" : "pdf-required-doc-check";
    const mark = ticked ? "✓" : "";
    return `<div class="pdf-required-doc-row"><span>${escapeHtml(opt.label)}</span><span class="${cls}">${mark}</span></div>`;
  }).join("");
  return `
    <div class="pdf-bottom-item pdf-required-doc-section">
      <span class="pdf-bottom-label">${escapeHtml(title)}</span>
      <div class="pdf-required-doc-grid">${rows}</div>
    </div>`;
};

function buildPdfTotalsCardHtml(
  data: {
    subtotal: number;
    tax?: number;
    discount?: number;
    discountType?: string;
    discountValue?: number;
    shippingCost?: number;
    certificationsCharge?: number;
    certificationsTitle?: string;
    total?: number;
  },
  template?: Partial<PdfTemplate>,
  currencyCode?: string | null
): string {
  const taxNum = Number(data.tax || 0);
  const discountNum = Number(data.discount || 0);
  const shippingNum = Number(data.shippingCost || 0);
  const certChargeNum = Number(data.certificationsCharge || 0);
  const certTitleStr = (data.certificationsTitle || "").trim() || "Certification";
  const discountValueNum = Number(data.discountValue || 0);
  const isPercentDiscount =
    String(data.discountType || "").toLowerCase() === "percent" && discountValueNum > 0;
  const discountLabel = isPercentDiscount
    ? (template?.totalsConfig?.discountLabel ? `${template.totalsConfig.discountLabel} (${discountValueNum}%)` : `Discount (${discountValueNum}%)`)
    : (template?.totalsConfig?.discountLabel || "Discount");

  const subtotalLabel = template?.totalsConfig?.subtotalLabel || "Subtotal";
  const taxLabel = template?.totalsConfig?.taxLabel || "VAT / Tax";
  const shippingLabel = template?.totalsConfig?.shippingLabel || "Carriage / Shipping";
  const grandTotalLabel = template?.totalsConfig?.grandTotalLabel || "TOTAL";

  const money = (n: number) => formatPdfCurrency(n, currencyCode);
  let rows = `<div class="pdf-so-total-row"><span>${escapeHtml(subtotalLabel)}</span><span>${money(data.subtotal)}</span></div>`;

  if (discountNum > 0) {
    rows += `<div class="pdf-so-total-row"><span>${escapeHtml(discountLabel)}</span><span>-${money(discountNum)}</span></div>`;
  }
  rows += `<div class="pdf-so-total-row"><span>${escapeHtml(taxLabel)}</span><span>${money(taxNum)}</span></div>`;
  if (shippingNum > 0) {
    rows += `<div class="pdf-so-total-row"><span>${escapeHtml(shippingLabel)}</span><span>${money(shippingNum)}</span></div>`;
  }
  if (certChargeNum > 0) {
    rows += `<div class="pdf-so-total-row"><span>${escapeHtml(certTitleStr)}</span><span>${money(certChargeNum)}</span></div>`;
  }

  const computedTotal =
    data.subtotal - discountNum + taxNum + shippingNum + certChargeNum;

  return `
    <div class="pdf-so-totals-card">
      ${rows}
      <div class="pdf-so-total-divider"></div>
      <div class="pdf-so-total-final-row"><span>${escapeHtml(grandTotalLabel)}</span><span>${money(computedTotal)}</span></div>
    </div>`;
}

export const generatePurchaseOrderHTML = (
  data: PurchaseOrderData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const hidePrices = Boolean(data.hidePrices);
  const itemsBodyHtml =
    data.items && data.items.length > 0
      ? data.items
        .map((item, idx) => {
          const productCell = renderProductCell(item.name || "-", item.description, (item as any).notes || (item as any).itemNotes || (item as any).item_notes);
          const priceCells = hidePrices
            ? ""
            : `<td style="text-align:center;">${formatGbp(item.price)}</td>`;
          const subtotalCell = hidePrices
            ? ""
            : `<td style="text-align:right;font-weight:400;">${formatGbp(item.subtotal)}</td>`;
          return `
        <tr>
          <td>${idx + 1}</td>
          <td style="text-align:left;">${productCell}</td>
          <td style="text-align:center;">${escapeHtml(item.dueDate || data.dueDate || "-")}</td>
          ${priceCells}
          <td style="text-align:center;">${Number(item.quantity || 0)}</td>
          <td style="text-align:center;">${escapeHtml(item.unit || "pcs")}</td>
          ${subtotalCell}
        </tr>`;
        })
        .join("")
      : `<tr><td colspan="${hidePrices ? 5 : 7}" style="text-align:center; padding: 18px;">No products listed.</td></tr>`;

  const poNumber = data.poNumber
    ? String(data.poNumber).startsWith("PO#")
      ? String(data.poNumber)
      : `PO#${data.poNumber}`
    : "PO#----";

  const parsedPoc = parseContactData(data.contactName, data.vendorEmail, data.vendorPhone);

  const totalsCardHtml = hidePrices ? "" : buildPdfTotalsCardHtml(data, template);

  const invoiceTo = data.invoiceTo || "accounts@strategic-innovations.co.uk";
  const extraLogisticsCellHtml = `
    <div class="pdf-logistics-cell">
      <div class="pdf-logistics-header">${svgInvoiceIcon} INVOICE TO</div>
      <div class="pdf-logistics-value">${escapeHtml(invoiceTo)}</div>
    </div>`;

  const footerLeft: SiFooterItem[] = [];
  if (data.additionalNote && String(data.additionalNote).trim()) {
    footerLeft.push({ label: "ADDITIONAL DETAILS", value: data.additionalNote });
  }
  footerLeft.push({ label: "INTERNAL NOTE", value: (data.notes || "").trim() || "None" });

  const docCode = template?.docCode || data.docCode || "SI-PU-001";
  const revisionNo = data.revisionNo || "01";

  const title = template?.title || "PURCHASE";
  const subtitle = template?.subtitle !== undefined ? template.subtitle : "ORDER";
  const titleBarHtml = subtitle
    ? `<div class="pdf-title-main">${escapeHtml(title)} <span style="color:${template?.primaryColor || "#BF0B1B"};">${escapeHtml(subtitle)}</span></div><div class="pdf-title-line"></div>`
    : `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-line"></div>`;

  const termsText = template?.termsAndConditions || "This purchase order has been issued based on the information supplied.";
  const copyrightText = template?.footerNotes || "Strategic Innovations Ltd. - All Rights Reserved";

  return renderSiBrandedDocument({
    title: `Purchase Order ${poNumber}`,
    docCode,
    titleBarHtml,
    docNumber: poNumber,
    isDocNumberRed: true,
    partyHeaderLabel: "VENDOR INFORMATION",
    partyRows: [
      { label: "Vendor", value: data.vendor || "-" },
      { label: "Contact Name", value: parsedPoc.name },
      { label: "Email", value: parsedPoc.email },
      { label: "Phone", value: parsedPoc.phone },
    ],
    issuedRows: [
      { label: "Issued", value: data.issuedDate || "-" },
      { label: "Valid Until", value: data.dueDate || "-" },
      { label: "PO type", value: data.poType || "Standard" },
      { label: "Quote Ref", value: sanitizeUserFacingRef(data.quoteRef) || "None" },
    ],
    billingAddress: data.billingAddress || "-",
    shippingAddress: data.shipTo || "-",
    paymentTerms: data.paymentTerms || "-",
    extraLogisticsCellHtml,
    itemsHeadHtml: `
      <tr>
        <th style="width:36px;">#</th>
        <th style="text-align:left;">PRODUCT</th>
        <th style="width:90px;">DUE DATE</th>
        ${hidePrices ? "" : `<th style="width:80px;">PRICE</th>`}
        <th style="width:50px;">QTY</th>
        <th style="width:50px;">UNIT</th>
        ${hidePrices ? "" : `<th style="width:90px;">SUBTOTAL</th>`}
      </tr>`,
    itemsBodyHtml,
    footerLeft,
    footerExtraHtml: renderRequiredDocumentationHtml(data.requiredDocumentation, template),
    totalsCardHtml,
    closingHtml: `
      <p>${escapeHtml(termsText)}</p>
      <p class="pdf-copyright">${escapeHtml(copyrightText)}</p>`,
    template,
    includeVisualHeaderFooter,
    issuedDate: data.issuedDate,
    revisionNo: data.revisionNo,
  });
};

export const generateSalesOrderHTML = (
  data: SalesOrderData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const itemsBodyHtml =
    data.items && data.items.length > 0
      ? data.items
        .map((item, idx) => {
          const productCell = renderProductCell(item.name || "-", item.description, (item as any).notes);
          return `
        <tr>
          <td>${idx + 1}</td>
          <td style="text-align:left;">${productCell}</td>
          <td style="text-align:center;font-size:10px;color:#374151;font-weight:400;">${escapeHtml(item.deliveryDue || "-")}</td>
          <td style="text-align:center;">${formatGbp(item.price)}</td>
          <td style="text-align:center;">${Number(item.quantity || 0)}</td>
          <td style="text-align:center;">${escapeHtml(item.unit || "pcs")}</td>
          <td style="text-align:right;font-weight:400;">${formatGbp(item.subtotal)}</td>
        </tr>`;
        })
        .join("")
      : '<tr><td colspan="7" style="text-align:center; padding: 18px;">No products listed.</td></tr>';

  const soNumber = data.salesOrderNumber
    ? String(data.salesOrderNumber).startsWith("SO")
      ? String(data.salesOrderNumber)
      : `SO-${data.salesOrderNumber}`
    : "SO----";

  const parsedPoc = parseContactData(data.contactName, data.customerEmail, data.customerPhone);

  const totalsCardHtml = buildPdfTotalsCardHtml(data, template);

  const extraLogisticsCellHtml = `
    <div class="pdf-logistics-cell">
      <div class="pdf-logistics-header">${svgTruckIcon} SHIPPING METHOD</div>
      <div class="pdf-logistics-value">${escapeHtml(data.shippingMethod || "-")}</div>
    </div>`;

  const docCode = template?.docCode || data.docCode || "SI-SO-001";
  const revisionNo = data.revisionNo || "01";

  const title = template?.title || "ORDER";
  const subtitle = template?.subtitle !== undefined ? template.subtitle : "ACKNOWLEDGEMENT";
  const titleBarHtml = subtitle
    ? `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-sub">${escapeHtml(subtitle)}</div><div class="pdf-title-line"></div>`
    : `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-line"></div>`;

  const closingText = template?.termsAndConditions || "Thank you for your order. It has been accepted based on the information supplied and will form the basis of our production order.";
  const copyrightText = template?.footerNotes || "Strategic Innovations Ltd. - All Rights Reserved";

  return renderSiBrandedDocument({
    title: `Order Acknowledgement ${soNumber}`,
    docCode,
    titleBarHtml,
    docNumber: soNumber,
    isDocNumberRed: false,
    partyHeaderLabel: "CUSTOMER INFORMATION",
    partyRows: [
      { label: "Customer", value: data.customer || "-" },
      { label: "Contact Name", value: parsedPoc.name },
      { label: "Email", value: parsedPoc.email },
      { label: "Phone", value: parsedPoc.phone },
    ],
    issuedRows: [
      { label: "Issued", value: data.issuedDate || "-" },
      { label: "Valid Until", value: data.dueDate || "-" },
      { label: "Customer PO", value: data.customerPO || "-" },
      { label: "Salesperson", value: data.salesPerson || "-" },
    ],
    billingAddress: data.billingAddress || "-",
    shippingAddress: data.shipTo || "-",
    paymentTerms: data.paymentTerms || "-",
    extraLogisticsCellHtml,
    itemsHeadHtml: `
      <tr>
        <th style="width:30px;">#</th>
        <th style="text-align:left;">PRODUCT</th>
        <th style="width:95px;text-align:center;">DELIVERY DUE</th>
        <th style="width:75px;text-align:center;">PRICE</th>
        <th style="width:50px;text-align:center;">QTY</th>
        <th style="width:45px;text-align:center;">UNIT</th>
        <th style="width:85px;text-align:right;">SUBTOTAL</th>
      </tr>`,
    itemsBodyHtml,
    footerLeft: (data.notes || "").trim()
      ? [{ label: "INTERNAL NOTE", value: (data.notes || "").trim() }]
      : [],
    totalsCardHtml,
    closingHtml: `
      <p>${escapeHtml(closingText)}</p>
      <p class="pdf-copyright">${escapeHtml(copyrightText)}</p>`,
    template,
    includeVisualHeaderFooter,
    issuedDate: data.issuedDate,
    revisionNo: data.revisionNo,
  });
};

const renderQuotationItemsRows = (
  items: QuotationData["items"],
  currencyCode?: string | null
) => {
  const money = (n: number) => formatPdfCurrency(n, currencyCode);
  if (!items || items.length === 0) {
    return `<tr><td colspan="7" style="text-align:center; padding: 18px;">No products listed.</td></tr>`;
  }

  return items
    .map((item: any, idx) => {
      const isLastItem = idx === items.length - 1;
      const productCell = renderProductCell(item.name || "-", item.description, null);
      const itemLeadTime = item.leadTime || item.lead_time || "-";
      const unitPrice = Number(item.price || 0);
      const tiers = Array.isArray(item.priceTiers)
        ? item.priceTiers.filter((t: any) => Number(t?.minQty) > 0)
        : [];

      const groupRowSpan = tiers.length ? 1 + tiers.length : 1;
      const spanAttr = tiers.length ? ` rowspan="${groupRowSpan}"` : "";

      const mainRow = `
        <tr class="pdf-qi-main${tiers.length ? " pdf-qi-main-with-breaks" : ""}${isLastItem ? " pdf-qi-last-item" : ""}">
          <td class="pdf-qi-index"${spanAttr}>${idx + 1}</td>
          <td class="pdf-qi-product"${spanAttr} style="text-align:left;">${productCell}</td>
          <td style="text-align:center;font-size:10px;color:#374151;font-weight:400;">${escapeHtml(itemLeadTime || "-")}</td>
          <td style="text-align:center;">${money(unitPrice)}</td>
          <td style="text-align:center;">${Number(item.quantity || 0)}</td>
          <td style="text-align:center;">${escapeHtml(item.unit || "pcs")}</td>
          <td class="pdf-qi-subtotal">${money(item.subtotal)}</td>
        </tr>
      `;

      if (!tiers.length) return mainRow;

      // Apply the same line markup baked into the main row price/subtotal.
      const markupPct = Number(
        (item as any).markup_pct ?? (item as any).markupPct ?? 0
      );
      const markupFactor = markupPct > 0 ? 1 + markupPct / 100 : 1;

      // Same 7 columns as the header — qty in QTY, unit price in PRICE (no heading / unit labels).
      const tierRows = tiers
        .map((tier: any, tierIdx: number) => {
          const qty = Math.floor(Number(tier.minQty) || 0);
          const tierUnit = Number(tier.unitPrice) || 0;
          // Tier unit prices are stored pre-markup; main-row `price` is already markup-inclusive.
          const baseUnit =
            tierUnit > 0
              ? tierUnit
              : markupFactor > 0
                ? unitPrice / markupFactor
                : unitPrice;
          const baseSubtotal = Math.round(baseUnit * qty * 100) / 100;
          const subtotal = Math.round(baseSubtotal * markupFactor * 100) / 100;
          const displayUnit =
            qty > 0 ? Math.round((subtotal / qty) * 100) / 100 : 0;
          const tierRowSubtotal = Math.round(displayUnit * qty * 100) / 100;
          const tierLead =
            String(tier.leadTime ?? tier.lead_time ?? "").trim() || "-";
          const isLast = tierIdx === tiers.length - 1;
          return `
            <tr class="pdf-pb-row${isLast ? " pdf-pb-row-last" : ""}${isLastItem && isLast ? " pdf-pb-last-item" : ""}">
              <td style="text-align:center;font-size:10px;color:#374151;font-weight:400;">${escapeHtml(tierLead)}</td>
              <td class="pdf-pb-price">${money(displayUnit)}</td>
              <td class="pdf-pb-qty">${qty}</td>
              <td></td>
              <td class="pdf-pb-subtotal">${money(tierRowSubtotal)}</td>
            </tr>
          `;
        })
        .join("");

      return `${mainRow}${tierRows}`;
    })
    .join("");
};

export const renderQuotationHTML = (
  data: QuotationData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const safeNumber = data.quotationNumber
    ? String(data.quotationNumber).startsWith("QT-")
      ? String(data.quotationNumber)
      : String(data.quotationNumber).startsWith("QT")
        ? `QT-${String(data.quotationNumber).replace(/^QT-?/, "")}`
        : String(data.quotationNumber).startsWith("Q-")
          ? String(data.quotationNumber)
          : String(data.quotationNumber).startsWith("Q")
            ? `Q-${String(data.quotationNumber).replace(/^Q-?/, "")}`
            : `QT-${data.quotationNumber}`
    : "QT-[NUMBER]";

  const parsedPoc = parseContactData(data.contactName, data.customerEmail, data.customerPhone);
  const currencyCode = data.currencyCode || "GBP";
  const itemsHtml = renderQuotationItemsRows(data.items, currencyCode);
  const totalsCardHtml = buildPdfTotalsCardHtml(data, template, currencyCode);

  const docCode = template?.docCode || data.docCode || "SI-QU-001";
  const revisionNo = data.revisionNo || "01";

  const title = template?.title || "QUOTATION";
  const subtitle = template?.subtitle || "";
  const titleBarHtml = subtitle
    ? `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-sub">${escapeHtml(subtitle)}</div><div class="pdf-title-line"></div>`
    : `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-line"></div>`;

  const termsHtml = template?.termsAndConditions || `
    <p>Thank you for the opportunity to provide this quotation. It has been prepared based on the information supplied and will form the basis of our subsequent production order should Strategic Innovations Ltd be successful in securing the award.</p>
    <p>All purchase orders received will undergo a Contract Review process and will only be formally acknowledged once this review is complete.</p>
    <p>Our standard terms and delivery details are outlined below. If there are any special or offering requirements related to the completion of orders arising from this quotation, please notify us prior to submitting your purchase order.</p>
    <p>Please note there is a minimum line charge of £75.00 and a minimum order charge of £75.00.</p>
    <div class="pdf-terms-heading">TERMS & CONDITIONS</div>
    <ol class="pdf-terms-list">
      <li>Unless otherwise stated, payment is due within 30 days from the date of the invoice. All goods delivered remain the property of Strategic Innovations Ltd until payment has been received in full.</li>
      <li>Due to market volatility, particularly where precious metal coatings are required, Strategic Innovations Ltd reserves the right to adjust prices if material costs vary by more than 5% from the date of this quotation.</li>
      <li>All quoted prices are Ex Works, expressed in GBP, and are exclusive of VAT and carriage, unless otherwise stated.</li>
      <li>Prices are valid for 30 days from the date of quotation.</li>
      <li>Carriage costs will be quoted upon request and are chargeable per occurrence.</li>
      <li>Strategic Innovations Ltd's liability is limited to the value of the purchase order.</li>
      <li>Unless expressly stated in the quotation, any additional charges for carriage, further testing, or further reports are excluded and will be applied upon request.</li>
    </ol>`;

  return renderSiBrandedDocument({
    title: `Quotation ${safeNumber}`,
    docCode,
    titleBarHtml,
    docNumber: safeNumber,
    isDocNumberRed: true,
    partyHeaderLabel: "CUSTOMER INFORMATION",
    partyRows: [
      { label: "Customer", value: data.customer || "-" },
      { label: "Contact Name", value: parsedPoc.name },
      { label: "Email", value: parsedPoc.email },
      { label: "Phone", value: parsedPoc.phone },
    ],
    issuedRows: [
      { label: "Issued", value: data.issuedDate || "-" },
      { label: "Valid Until", value: data.validUntil || "-" },
      { label: "RFQ", value: data.customerPO || "-" },
      { label: "Salesperson", value: data.salesPerson || "-" },
    ],
    billingAddress: data.billingAddress || "-",
    shippingAddress: data.shipTo || "-",
    paymentTerms: data.paymentTerms || "-",
    itemsHeadHtml: `
      <tr>
        <th style="width:30px;">#</th>
        <th style="text-align:left;">PRODUCT</th>
        <th style="width:75px;text-align:center;">LEAD TIME</th>
        <th style="width:75px;text-align:center;">PRICE</th>
        <th style="width:50px;text-align:center;">QTY</th>
        <th style="width:45px;text-align:center;">UNIT</th>
        <th style="width:85px;text-align:right;">SUBTOTAL</th>
      </tr>`,
    itemsBodyHtml: itemsHtml,
    // Internal notes are private and must never appear on customer-facing Quotation PDFs (#39).
    footerLeft: [],
    totalsCardHtml,
    closingHtml: termsHtml,
    template,
    includeVisualHeaderFooter,
    issuedDate: data.issuedDate,
    revisionNo: data.revisionNo,
  });
};

export const generateQuotationPDF = async (data: QuotationData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("quotation", templateOverride);
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = renderQuotationHTML(data, template);
    await page.setContent(html, { waitUntil: 'load' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      footerTemplate: renderPdfFooterTemplate(data.issuedDate || "", data.revisionNo, template),
      headerTemplate: renderPdfHeaderTemplate(data.docCode || data.quotationNumber || "SI-QU-001", data.revisionNo, template),
      margin: { top: '16mm', right: '0mm', bottom: '16mm', left: '0mm' }
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

export const generatePurchaseOrderPDF = async (data: PurchaseOrderData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("purchase_order", templateOverride);
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = generatePurchaseOrderHTML(data, template);
    await page.setContent(html, { waitUntil: "load" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      footerTemplate: renderPdfFooterTemplate(data.issuedDate || "", data.revisionNo, template),
      headerTemplate: renderPdfHeaderTemplate(data.docCode || data.poNumber || "SI-PU-001", data.revisionNo, template),
      margin: { top: '16mm', right: '0mm', bottom: '16mm', left: '0mm' },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

export const generateSalesOrderPDF = async (data: SalesOrderData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("sales_order", templateOverride);
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = generateSalesOrderHTML(data, template);
    await page.setContent(html, { waitUntil: "load" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      footerTemplate: renderPdfFooterTemplate(data.issuedDate || "", data.revisionNo, template),
      headerTemplate: renderPdfHeaderTemplate(data.docCode || data.salesOrderNumber || "SI-SO-001", data.revisionNo, template),
      margin: { top: '16mm', right: '0mm', bottom: '16mm', left: '0mm' },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

export const formatPdfDate = (date: any): string => {
  if (!date) return "-";
  const str = String(date).trim();
  if (!str || str === "-" || str === "—") return "-";
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str;
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = new Date(date);
  if (isNaN(d.getTime())) return str;
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export interface InvoicePdfData {
  invoiceNumber: string;
  revisionNo?: string | number | null;
  salesOrderNumber?: string | null;
  customerName?: string | null;
  contactName?: any;
  customerEmail?: string | null;
  customerPhone?: string | null;
  salesPerson?: string | null;
  customerPo?: string | null;
  issueDate?: string | null;
  dueDate?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  carrierName?: string | null;
  shipmentRef?: string | null;
  shippingMethod?: string | null;
  paymentTerms?: string | null;
  currencyCode?: string | null;
  subtotal: number;
  discountAmount?: number;
  taxAmount: number;
  shippingAmount?: number;
  certificationsAmount?: number;
  certificationsTitle?: string | null;
  totalAmount: number;
  amountPaid?: number;
  xeroPaymentDate?: string | null;
  xeroPaymentAmount?: number | null;
  xeroPaymentReference?: string | null;
  xeroPaymentAccount?: string | null;
  hsHtsCode?: string | null;
  eoriNumber?: string | null;
  countryOfOrigin?: string | null;
  signatureKind?: "drawn" | "typed" | null;
  signaturePayload?: string | null;
  items: Array<{
    product?: string | null;
    description?: string | null;
    lineNumber: number;
    unitPrice: number;
    quantity: number;
    unit?: string | null;
    subtotal?: number;
    lineTotal?: number;
  }>;
}

const money = (n: number, currency = "GBP") =>
  `${currency === "GBP" ? "£" : currency + " "}${Number(n || 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

type InvoiceInfoFieldsConfig = {
  legalDetails?: string;
  bankDetails?: string;
  exportDetails?: string;
  partyHeaderLabel?: string;
  orderHeaderLabel?: string;
};

function resolveInvoiceLegalDetailsHtml(template?: Partial<PdfTemplate>): string {
  const custom = (template?.infoFieldsConfig as InvoiceInfoFieldsConfig | undefined)?.legalDetails?.trim();
  if (custom) return custom;
  return [
    `<strong>Company Number:</strong> SC662761`,
    `<strong>VAT No:</strong> 303 5990 90`,
    `<strong>Email:</strong> ${COMPANY_EMAIL}`,
  ].join("\n");
}

function resolveInvoiceBankDetailsHtml(template?: Partial<PdfTemplate>): string {
  const custom = (template?.infoFieldsConfig as InvoiceInfoFieldsConfig | undefined)?.bankDetails?.trim();
  if (custom) return custom;
  return [
    `<strong>Account:</strong> ${COMPANY_BANK_ACCOUNT_NUMBER}`,
    `<strong>Sort Code:</strong> ${COMPANY_BANK_SORT_CODE}`,
    `<strong>IBAN:</strong> ${COMPANY_BANK_IBAN}`,
    `<strong>BIC:</strong> ${COMPANY_BANK_BIC}`,
  ].join("\n");
}

export const generateInvoiceHTML = (
  data: InvoicePdfData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const currency = data.currencyCode || "GBP";

  // Items rows — # | PRODUCT (with description) | PRICE | QTY | UNIT | SUBTOTAL
  const itemsBodyHtml = (data.items || []).length > 0
    ? (data.items || []).map((it, idx) => {
      const productCell = renderProductCell(
        it.product || it.description || "Item",
        it.description && it.product ? it.description : undefined
      );
      const rowTotal = it.lineTotal != null ? it.lineTotal : (it.subtotal != null ? it.subtotal : (it.unitPrice * it.quantity));
      return `
        <tr>
          <td>${idx + 1}</td>
          <td style="text-align:left;">${productCell}</td>
          <td style="text-align:center;">${money(it.unitPrice, currency)}</td>
          <td style="text-align:center;">${Number(it.quantity || 0)}</td>
          <td style="text-align:center;">${escapeHtml(it.unit || "pcs")}</td>
          <td style="text-align:right;font-weight:400;">${money(rowTotal, currency)}</td>
        </tr>`;
    }).join("")
    : '<tr><td colspan="6" style="text-align:center; padding: 18px;">No line items.</td></tr>';

  // Totals card (right side)
  const discountRow = (data.discountAmount && Number(data.discountAmount) > 0)
    ? `<div class="pdf-so-total-row"><span>${escapeHtml(template?.totalsConfig?.discountLabel || "Discount")}</span><span>-${money(data.discountAmount, currency)}</span></div>`
    : "";
  const shippingRow = (data.shippingAmount && Number(data.shippingAmount) > 0)
    ? `<div class="pdf-so-total-row"><span>${escapeHtml(template?.totalsConfig?.shippingLabel || "Carriage / Shipping")}</span><span>${money(data.shippingAmount, currency)}</span></div>`
    : "";
  const certChargeNum = Number(data.certificationsAmount || 0);
  const certTitleStr = (data.certificationsTitle || "").trim() || "Certification";
  const certificationRow =
    certChargeNum > 0
      ? `<div class="pdf-so-total-row"><span>${escapeHtml(certTitleStr)}</span><span>${money(certChargeNum, currency)}</span></div>`
      : "";

  const totalsCardHtml = `
    <div class="pdf-so-totals-card">
      <div class="pdf-so-total-row"><span>${escapeHtml(template?.totalsConfig?.subtotalLabel || "Subtotal")}</span><span>${money(data.subtotal, currency)}</span></div>
      ${discountRow}
      <div class="pdf-so-total-row"><span>${escapeHtml(template?.totalsConfig?.taxLabel || "VAT / Tax")}</span><span>${money(data.taxAmount, currency)}</span></div>
      ${shippingRow}
      ${certificationRow}
      <div class="pdf-so-total-divider"></div>
      <div class="pdf-so-total-final-row"><span>${escapeHtml(template?.totalsConfig?.grandTotalLabel || "TOTAL")}</span><span>${money(data.totalAmount, currency)}</span></div>
    </div>`;

  // 4th logistics cell — Shipping Method; 5th — Despatch note reference for this invoice
  const shippingMethod = data.shippingMethod || data.carrierName || "Self";
  const extraLogisticsCellHtml = `
    <div class="pdf-logistics-cell">
      <div class="pdf-logistics-header">${svgTruckIcon} SHIPPING METHOD</div>
      <div class="pdf-logistics-value">${escapeHtml(shippingMethod)}</div>
    </div>
    <div class="pdf-logistics-cell">
      <div class="pdf-logistics-header">${svgTruckIcon} SHIPPING REFERENCE</div>
      <div class="pdf-logistics-value">${escapeHtml(data.shipmentRef || "-")}</div>
    </div>`;

  const invoiceInfo = (template?.infoFieldsConfig || {}) as InvoiceInfoFieldsConfig;

  const bankDetailsText = resolveInvoiceBankDetailsHtml(template);
  const legalDetailsText = resolveInvoiceLegalDetailsHtml(template);

  // Notes text block
  const notesText = template?.termsAndConditions || `<ul style="margin:2px 0 0 0;padding-left:16px;list-style-type:disc;font-weight:500;white-space:normal;"><li style="margin-bottom:4px;line-height:1.35;">We cannot accept any claims for discrepancies or shortages unless notified within 14 days.</li><li style="margin-bottom:4px;line-height:1.35;">We hereby declare that the products of the above order DO NOT originate from Russia and/or Belarus.</li><li style="margin-bottom:0;line-height:1.35;">We also confirm that our products DO NOT contain any base or raw material originating from Russia and/or Belarus.</li></ul>`;

  // Export Details text block
  const exportLinesDynamic = [
    `<strong>Country of Origin:</strong> ${escapeHtml(data.countryOfOrigin || "UK")}`,
    `<strong>HSHTS:</strong> ${escapeHtml(data.hsHtsCode || "-")}`,
    `<strong>EORI:</strong> ${escapeHtml(data.eoriNumber || "GB044729115000")}`,
  ].join("\n");
  const exportLines = invoiceInfo.exportDetails?.trim() || exportLinesDynamic;

  // Xero Payment section (optional)
  const xeroHtml = (data.xeroPaymentDate || data.xeroPaymentAmount != null || data.amountPaid)
    ? `
    <div class="pdf-bottom-item">
      <span class="pdf-bottom-label">XERO PAYMENT</span>
      <div class="pdf-bottom-value">${[
      data.xeroPaymentAmount != null
        ? `<strong>Amount:</strong> ${money(data.xeroPaymentAmount, currency)}`
        : data.amountPaid != null
          ? `<strong>Amount:</strong> ${money(Number(data.amountPaid), currency)}`
          : null,
      data.xeroPaymentDate ? `<strong>Date:</strong> ${escapeHtml(data.xeroPaymentDate)}` : null,
      data.xeroPaymentAccount ? `<strong>Account:</strong> ${escapeHtml(data.xeroPaymentAccount)}` : null,
      data.xeroPaymentReference ? `<strong>Ref:</strong> ${escapeHtml(data.xeroPaymentReference)}` : null,
    ].filter(Boolean).join("\n")}</div>
    </div>`
    : "";

  // Closing block
  const closingHtml = `
    <p class="pdf-copyright">${escapeHtml(template?.footerNotes || "Strategic Innovations Ltd. - All Rights Reserved")}</p>`;

  const parsedPoc = parseContactData(data.contactName, data.customerEmail, data.customerPhone);

  // Customer info card rows (left) — EXACTLY ALIGNED WITH SO PDF
  const partyRows: SiPartyRow[] = [
    { label: "Customer", value: data.customerName || "-" },
    { label: "Contact Name", value: parsedPoc.name },
    { label: "Email", value: parsedPoc.email },
    { label: "Phone", value: parsedPoc.phone },
  ];

  // Order info card rows (right) — EXACTLY ALIGNED WITH SO PDF
  const revLabel = data.revisionNo != null && String(data.revisionNo).trim()
    ? `Rev -${formatRevisionString(data.revisionNo)}`
    : null;
  const issuedRows: SiPartyRow[] = [
    { label: "Issued", value: formatPdfDate(data.issueDate) },
    { label: "Due Date", value: formatPdfDate(data.dueDate) },
    ...(revLabel ? [{ label: "Revision", value: revLabel }] : []),
    { label: "Customer PO", value: data.customerPo || "-" },
    { label: "Salesperson", value: data.salesPerson || "-" },
  ];

  // Left footer sections
  const footerLeft: SiFooterItem[] = [
    { label: "BANK DETAILS", value: bankDetailsText },
    { label: "LEGAL DETAILS", value: legalDetailsText },
    { label: "NOTES", value: notesText },
    { label: "EXPORT DETAILS", value: exportLines },
  ];

  const title = template?.title || "INVOICE";
  const titleBarHtml = `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-line"></div>`;
  const docCode = template?.docCode || (data.invoiceNumber ? `SI-INV-${data.invoiceNumber}` : "SI-INV-001");

  return renderSiBrandedDocument({
    title: `Invoice ${data.invoiceNumber}`,
    docCode,
    titleBarHtml,
    docNumber: data.invoiceNumber,
    isDocNumberRed: true,
    partyHeaderLabel: invoiceInfo.partyHeaderLabel || "CUSTOMER INFORMATION",
    orderHeaderLabel: invoiceInfo.orderHeaderLabel || "ORDER INFORMATION",
    partyRows,
    issuedRows,
    billingAddress: data.billingAddress || "-",
    shippingAddress: data.shippingAddress || data.billingAddress || "-",
    paymentTerms: data.paymentTerms || "Net 30",
    extraLogisticsCellHtml,
    itemsHeadHtml: `
      <tr>
        <th style="width:36px;">#</th>
        <th style="text-align:left;">PRODUCT</th>
        <th style="width:85px;">PRICE</th>
        <th style="width:55px;">QTY</th>
        <th style="width:55px;">UNIT</th>
        <th style="width:95px;">SUBTOTAL</th>
      </tr>`,
    itemsBodyHtml,
    footerLeft,
    footerExtraHtml: xeroHtml,
    footerRightExtraHtml: renderInvoiceStampAndSignatureHtml({
      signatureKind: data.signatureKind,
      signaturePayload: data.signaturePayload,
    }),
    totalsCardHtml,
    closingHtml,
    template,
    includeVisualHeaderFooter,
    issuedDate: data.issueDate ? formatPdfDate(data.issueDate) : undefined,
  });
};

export const generateInvoicePDF = async (data: InvoicePdfData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("invoice", templateOverride);
  const templateDefaultRev = (template?.infoFieldsConfig as { defaultRevisionNo?: string } | undefined)
    ?.defaultRevisionNo;
  const revisionNo =
    data.revisionNo != null && String(data.revisionNo).trim()
      ? data.revisionNo
      : templateDefaultRev || "01";
  const dataWithRev = { ...data, revisionNo };
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = generateInvoiceHTML(dataWithRev, template);
    await page.setContent(html, { waitUntil: "load" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate(
        template?.docCode || (data.invoiceNumber ? `SI-INV-${data.invoiceNumber}` : "SI-INV-001"),
        revisionNo,
        template
      ),
      footerTemplate: renderPdfFooterTemplate(data.issueDate || "", revisionNo, template),
      margin: { top: "16mm", right: "0mm", bottom: "16mm", left: "0mm" },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

export interface JobTravelerPdfData {
  jobNumber: string;
  orderNumber?: string;
  partNumber?: string;
  partDescription?: string;
  quantity?: number;
  material?: string;
  targetDate?: string;
  routing?: Array<{
    seq: number;
    operation: string;
    machine?: string;
    estHours?: number;
    notes?: string;
  }>;
}

export const generateJobTravelerHTML = (
  data: JobTravelerPdfData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const title = template?.title || "JOB TRAVELER";
  const subtitle = template?.subtitle !== undefined ? template.subtitle : "ROUTE CARD";
  const docCode = template?.docCode || "SI-JT-001";
  const primary = template?.primaryColor || "#BF0B1B";

  const routingRows = (data.routing || []).map((r) => `
    <tr>
      <td style="text-align:center;font-weight:700;">${r.seq}</td>
      <td style="text-align:left;font-weight:600;">${escapeHtml(r.operation)}</td>
      <td style="text-align:left;">${escapeHtml(r.machine || "-")}</td>
      <td style="text-align:center;">${r.estHours ? `${r.estHours} hrs` : "-"}</td>
      <td style="text-align:left;">${escapeHtml(r.notes || "-")}</td>
      <td style="text-align:center;border-bottom:1px solid #F0D0D3;"><div style="height:18px;border-bottom:1px solid #BF0B1B;width:80%;margin:0 auto;"></div></td>
    </tr>
  `).join("");

  const topHeaderHtml = includeVisualHeaderFooter
    ? renderPdfHeaderTemplate(docCode, "01", template)
    : "";

  const bottomFooterHtml = includeVisualHeaderFooter
    ? renderPdfFooterTemplate(todayDateOnly(), "01", template)
    : "";

  return `<!DOCTYPE html>
  <html>
  <head>
    <style>
      ${getSiPdfBaseStyles(template)}
      ${includeVisualHeaderFooter ? `
        @page { margin: 0; }
        html, body { margin: 0; padding: 0; overflow: hidden; background: #FAF4F4; width: 210mm; min-height: 297mm; }
        .pdf-page { width: 210mm; min-height: 297mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
        .pdf-content-wrapper { flex: 1; padding: 16px 42px 24px 42px; }
      ` : ""}
    </style>
  </head>
  <body>
    <div class="pdf-page">
      ${topHeaderHtml}
      <div class="pdf-content-wrapper">
        <div class="pdf-title-row">
          <div>
            <div class="pdf-title-main">${escapeHtml(title)}</div>
            ${subtitle ? `<div class="pdf-title-sub">${escapeHtml(subtitle)}</div>` : ""}
            <div class="pdf-title-line"></div>
          </div>
          <div class="pdf-doc-number red">${escapeHtml(data.jobNumber)}</div>
        </div>

        <div class="pdf-info-cards-row">
          <div class="pdf-card">
            <div class="pdf-card-header">${svgClipboardIcon} JOB INFORMATION</div>
            <div class="pdf-card-table">
              <div class="pdf-card-row"><span class="pdf-card-label">Job Number</span><span class="pdf-card-value">${escapeHtml(data.jobNumber)}</span></div>
              <div class="pdf-card-row"><span class="pdf-card-label">Sales Order</span><span class="pdf-card-value">${escapeHtml(data.orderNumber || "-")}</span></div>
              <div class="pdf-card-row"><span class="pdf-card-label">Part Number</span><span class="pdf-card-value">${escapeHtml(data.partNumber || "-")}</span></div>
            </div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-header">${svgTruckIcon} PRODUCTION DETAILS</div>
            <div class="pdf-card-table">
              <div class="pdf-card-row"><span class="pdf-card-label">Batch Qty</span><span class="pdf-card-value">${Number(data.quantity || 1)}</span></div>
              <div class="pdf-card-row"><span class="pdf-card-label">Material</span><span class="pdf-card-value">${escapeHtml(data.material || "-")}</span></div>
              <div class="pdf-card-row"><span class="pdf-card-label">Target Date</span><span class="pdf-card-value">${escapeHtml(data.targetDate || "-")}</span></div>
            </div>
          </div>
        </div>

        <div class="pdf-table-wrapper">
          <table class="pdf-table">
            <thead>
              <tr>
                <th style="width:40px;">SEQ</th>
                <th style="text-align:left;">OPERATION</th>
                <th style="width:110px;text-align:left;">MACHINE</th>
                <th style="width:80px;text-align:center;">EST TIME</th>
                <th style="text-align:left;">OPERATOR NOTES</th>
                <th style="width:90px;text-align:center;">SIGN OFF</th>
              </tr>
            </thead>
            <tbody>${routingRows || '<tr><td colspan="6" style="text-align:center;padding:18px;">No routing operations assigned.</td></tr>'}</tbody>
          </table>
        </div>

        <div class="pdf-disclaimer">
          <p>${escapeHtml(template?.termsAndConditions || "This traveler must accompany the job batch throughout all production operations. Machinists must sign off completed operations before passing to next stage.")}</p>
          <p class="pdf-copyright">${escapeHtml(template?.footerNotes || "Strategic Innovations Ltd. - All Rights Reserved")}</p>
        </div>
      </div>
      ${bottomFooterHtml}
    </div>
  </body>
  </html>`;
};

export const generateJobTravelerPDF = async (data: JobTravelerPdfData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("job_traveler", templateOverride);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = generateJobTravelerHTML(data, template);
    await page.setContent(html, { waitUntil: "load" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate(template?.docCode || data.jobNumber || "SI-JT-001", undefined, template),
      footerTemplate: renderPdfFooterTemplate(todayDateOnly(), undefined, template),
      margin: { top: "16mm", right: "0mm", bottom: "16mm", left: "0mm" },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

export interface DespatchNotePdfData {
  despatchNumber: string;
  docCode?: string;
  revisionNo?: string | number;
  revDate?: string;
  customer: string;
  contactName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerPO?: string;
  salesOrderNumber: string;
  salesPerson?: string;
  date: string;
  issuedDate?: string;
  dueDate?: string;
  billingAddress?: string;
  shippingAddress?: string;
  paymentTerms?: string;
  shippingMethod?: string;
  items: Array<{
    itemNumber: number;
    productCode: string;
    description?: string;
    poLine?: string | number;
    batchRef?: string;
    quantity: number;
    unit?: string;
  }>;
  boxDimensions?: string;
  notes?: string;
  signatureKind?: "drawn" | "typed" | null;
  signaturePayload?: string | null;
  signatureDisplayName?: string | null;
}

export const generateDespatchNoteHTML = (
  data: DespatchNotePdfData,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = false
): string => {
  const itemsBodyHtml =
    data.items && data.items.length > 0
      ? data.items
        .map((item, idx) => {
          const productCell = renderProductCell(item.productCode || "-", item.description);
          return `
        <tr>
          <td>${item.itemNumber || idx + 1}</td>
          <td style="text-align:left;">${productCell}</td>
          <td style="text-align:center;">${escapeHtml(String(item.poLine || "N/A"))}</td>
          <td style="text-align:center;">${escapeHtml(String(item.batchRef || "N/A"))}</td>
          <td style="text-align:center;font-weight:700;">${Number(item.quantity || 0)}</td>
          <td style="text-align:center;">${escapeHtml(item.unit || "Pcs")}</td>
        </tr>`;
        })
        .join("")
      : '<tr><td colspan="6" style="text-align:center; padding: 18px;">No products listed.</td></tr>';

  const docCode = template?.docCode || data.docCode || "SI-QC-039";
  const revStr = formatRevisionString(data.revisionNo || "01");

  const parsedPoc = parseContactData(data.contactName, data.customerEmail, data.customerPhone);

  const partyRows: SiPartyRow[] = [
    { label: "Customer", value: data.customer || "-" },
    { label: "Contact Name", value: parsedPoc.name },
    { label: "Email", value: parsedPoc.email },
    { label: "Phone", value: parsedPoc.phone },
  ];

  const issuedRows: SiPartyRow[] = [
    { label: "Dispatch Date", value: data.date || todayDateOnly() },
    { label: "Sales Order", value: data.salesOrderNumber || "-" },
    { label: "Salesperson", value: data.salesPerson || "-" },
  ];
  const customerPo = String(data.customerPO || "").trim();
  if (customerPo && customerPo !== "-") {
    issuedRows.splice(2, 0, { label: "Customer PO", value: customerPo });
  }

  const extraLogisticsCellHtml = `
    <div class="pdf-logistics-cell">
      <div class="pdf-logistics-header">${svgTruckIcon} SHIPPING METHOD</div>
      <div class="pdf-logistics-value">${escapeHtml(data.shippingMethod || "-")}</div>
    </div>`;

  const footerLeft: SiFooterItem[] = [];
  if (data.boxDimensions && data.boxDimensions.trim()) {
    footerLeft.push({
      label: "PACKAGE & SHIPPING DIMENSIONS",
      value: `<span style="font-size: 12px; font-weight: 600; color: #221C35;">${escapeHtml(data.boxDimensions.trim())}</span>`,
    });
  }
  if (data.notes && data.notes.trim()) {
    footerLeft.push({
      label: "DISPATCH & DELIVERY NOTES",
      value: `<span style="font-size: 11.5px; color: #374151;">${escapeHtml(data.notes.trim())}</span>`,
    });
  }

  const proofOfDeliveryHtml = `
    <div class="pdf-bottom-item" style="margin-top: 14px; background: #FFF5F5; border: 1.5px solid #F0D0D3; border-radius: 10px; padding: 14px 20px; page-break-inside: avoid; width: 100%;">
      <span class="pdf-bottom-label" style="font-size: 11.5px; font-weight: 800; color: #BF0B1B; letter-spacing: 0.05em; margin-bottom: 12px; display: block;">RECEIVED BY / PROOF OF DELIVERY</span>
      <div style="display: flex; gap: 32px; font-size: 12px; margin-top: 8px;">
        <div style="flex: 1; display: flex; align-items: flex-end; gap: 10px;">
          <span style="font-weight: 700; color: #1E1E1E; font-size: 12px; min-width: 80px;">Print Name:</span>
          <div style="flex: 1; border-bottom: 1.8px solid #BF0B1B; height: 20px;"></div>
        </div>
      </div>
      <div style="display: flex; gap: 32px; font-size: 12px; margin-top: 16px;">
        <div style="flex: 2; display: flex; align-items: flex-end; gap: 10px;">
          <span style="font-weight: 700; color: #1E1E1E; font-size: 12px; min-width: 80px;">Signature:</span>
          <div style="flex: 1; border-bottom: 1.8px solid #BF0B1B; height: 20px;"></div>
        </div>
        <div style="flex: 1; display: flex; align-items: flex-end; gap: 10px;">
          <span style="font-weight: 700; color: #1E1E1E; font-size: 12px; min-width: 45px;">Date:</span>
          <div style="flex: 1; border-bottom: 1.8px solid #BF0B1B; height: 20px;"></div>
        </div>
      </div>
    </div>`;

  const title = template?.title || "DISPATCH";
  const subtitle = template?.subtitle !== undefined ? template.subtitle : "NOTE";
  const titleBarHtml = subtitle
    ? `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-sub">${escapeHtml(subtitle)}</div><div class="pdf-title-line"></div>`
    : `<div class="pdf-title-main">${escapeHtml(title)}</div><div class="pdf-title-line"></div>`;

  return renderSiBrandedDocument({
    title: `Dispatch Note ${data.despatchNumber}`,
    docCode,
    titleBarHtml,
    docNumber: data.despatchNumber,
    isDocNumberRed: true,
    partyHeaderLabel: "CUSTOMER INFORMATION",
    partyRows,
    issuedRows,
    billingAddress: data.billingAddress || "-",
    shippingAddress: data.shippingAddress || data.billingAddress || "-",
    paymentTerms: data.paymentTerms || "Net 30",
    extraLogisticsCellHtml,
    itemsHeadHtml: `
      <tr>
        <th style="width:36px;">#</th>
        <th style="text-align:left;">PRODUCT</th>
        <th style="width:75px;text-align:center;">PO LINE</th>
        <th style="width:85px;text-align:center;">BATCH REF</th>
        <th style="width:55px;text-align:center;">QTY</th>
        <th style="width:55px;text-align:center;">UNIT</th>
      </tr>`,
    itemsBodyHtml,
    footerLeft,
    footerExtraHtml: proofOfDeliveryHtml,
    totalsCardHtml: "",
    closingHtml: `
      <p>${escapeHtml(template?.termsAndConditions || "All items listed above have been inspected, packed, and released for dispatch in accordance with Strategic Innovations Ltd quality management standards.")}</p>
      <p class="pdf-copyright">${escapeHtml(template?.footerNotes || "Strategic Innovations Ltd. - All Rights Reserved")}</p>`,
    template,
    includeVisualHeaderFooter,
    issuedDate: data.date || todayDateOnly(),
    revisionNo: data.revisionNo || "01",
  });
};

export const generateDespatchNotePDF = async (data: DespatchNotePdfData, templateOverride?: Partial<PdfTemplate>): Promise<Buffer> => {
  const template = await getTemplateSafe("despatch_note", templateOverride);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round(210 * 96 / 25.4), height: Math.round(297 * 96 / 25.4) };
    await page.setViewport(a4Px as any);
    const html = generateDespatchNoteHTML(data, template);
    await page.setContent(html, { waitUntil: "load" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 0.96,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate(
        template?.docCode || data.docCode || "SI-QC-039",
        data.revisionNo,
        template
      ),
      footerTemplate: renderPdfFooterTemplate(data.date || "", data.revisionNo, template),
      margin: { top: "16mm", right: "0mm", bottom: "16mm", left: "0mm" },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
};

