import path from "path";
import fs from "fs";
import { COMPANY_ADDRESS } from "../constants/company";
import { PdfTemplate } from "../entity/PdfTemplate";
import { stripWhiteBackgroundFromPngDataUri } from "./signatureImage";

const escapeHtml = (text: string): string => {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

export const formatRevisionString = (rev?: string | number | null): string => {
  if (rev == null || rev === "") return "01";
  const str = String(rev).trim();
  if (/^\d+$/.test(str)) {
    return str.padStart(2, "0");
  }
  return str;
};

export const readPdfAssetDataUri = (fileName: string): string => {
  try {
    const abs = path.resolve(__dirname, "../../public/assets/pdf", fileName);
    if (fs.existsSync(abs)) {
      const buf = fs.readFileSync(abs);
      const ext = path.extname(fileName).toLowerCase();
      const mime =
        ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
            ? "image/jpeg"
            : ext === ".webp"
              ? "image/webp"
              : "application/octet-stream";
      return `data:${mime};base64,${buf.toString("base64")}`;
    }
    const fallbackRoot = path.resolve(__dirname, "../../public/assets", fileName);
    if (fs.existsSync(fallbackRoot)) {
      const buf = fs.readFileSync(fallbackRoot);
      return `data:image/png;base64,${buf.toString("base64")}`;
    }
  } catch {
    /* ignore */
  }
  return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
};

let cachedScriptFontFaceCss: string | null = null;

/** Great Vibes (OFL) embedded for PDF typed signatures — no CDN. */
export function getScriptSignatureFontFaceCss(): string {
  if (cachedScriptFontFaceCss) return cachedScriptFontFaceCss;
  try {
    const abs = path.resolve(__dirname, "../../public/assets/fonts/GreatVibes-Regular.ttf");
    if (fs.existsSync(abs)) {
      const b64 = fs.readFileSync(abs).toString("base64");
      cachedScriptFontFaceCss = `@font-face {
  font-family: 'Great Vibes';
  font-style: normal;
  font-weight: 400;
  src: url(data:font/ttf;base64,${b64}) format('truetype');
}`;
      return cachedScriptFontFaceCss;
    }
  } catch {
    /* ignore */
  }
  cachedScriptFontFaceCss = "";
  return cachedScriptFontFaceCss;
}

export function renderCompanyInvoiceStampHtml(): string {
  const src = readPdfAssetDataUri("stamp.png");
  if (!src.startsWith("data:image")) return "";
  return `
    <div class="pdf-invoice-company-stamp" style="display: flex; justify-content: flex-end;">
      <img src="${src}" alt="" style="max-width: 44mm; max-height: 30mm; width: auto; height: auto; object-fit: contain;" />
    </div>`;
}

/** Invoice footer: stamp with optional shipment signature underneath (no labels). */
export function renderInvoiceStampAndSignatureHtml(note?: {
  signatureKind?: "drawn" | "typed" | null;
  signaturePayload?: string | null;
}): string {
  const stampHtml = renderCompanyInvoiceStampHtml();
  const sigHtml = renderInvoiceAuthorSignatureHtml(note);
  if (!stampHtml && !sigHtml) return "";
  const signatureRow = sigHtml
    ? `<div style="margin-top: 5px; margin-right: 16mm; display: flex; justify-content: flex-end;">${sigHtml}</div>`
    : "";
  return `<div class="pdf-invoice-stamp-sig" style="display: flex; flex-direction: column; align-items: flex-end;">${stampHtml}${signatureRow}</div>`;
}

function renderInvoiceAuthorSignatureHtml(note?: {
  signatureKind?: "drawn" | "typed" | null;
  signaturePayload?: string | null;
}): string {
  const kind = note?.signatureKind;
  const payload = String(note?.signaturePayload || "").trim();
  if (!kind || !payload) return "";

  if (kind === "drawn") {
    if (!payload.startsWith("data:image/png;base64,")) return "";
    const src = stripWhiteBackgroundFromPngDataUri(payload);
    return `<span style="display: inline-block; line-height: 0; background: none;">
      <img src="${src}" alt="" style="max-height: 15mm; max-width: 52mm; width: auto; height: auto; object-fit: contain; display: block; background: none;" />
    </span>`;
  }

  const fontCss = getScriptSignatureFontFaceCss();
  return `
    <style>${fontCss}</style>
    <div style="font-family: 'Great Vibes', 'Segoe Script', cursive; font-size: 32px; color: #1E1E1E; line-height: 1; background: transparent; padding: 0; border: none;">
      ${escapeHtml(payload)}
    </div>`;
}

const svgWhitePinIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="#FFFFFF" style="vertical-align: -1px; flex-shrink: 0; margin-right: 4px;"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`;
const svgWhitePhoneIcon = `<svg width="11" height="11" viewBox="0 0 24 24" fill="#FFFFFF" style="vertical-align: -1px; flex-shrink: 0; margin-right: 4px;"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>`;
const svgWhiteGlobeIcon = `<svg width="11" height="11" viewBox="0 0 24 24" fill="#FFFFFF" style="vertical-align: -1px; flex-shrink: 0; margin-right: 4px;"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>`;

export const renderPdfHeaderTemplate = (
  docPrefix: string,
  revisionNo?: string | number,
  template?: Partial<PdfTemplate>
): string => {
  const logoWhiteHeader = readPdfAssetDataUri("si-logo-white.png");
  const revStr = formatRevisionString(revisionNo);

  let cleanCode = (docPrefix || "").trim();
  if (cleanCode.includes("REV.")) {
    // Already formatted string
  } else {
    if (!cleanCode.toUpperCase().startsWith("SI-")) {
      cleanCode = `SI-${cleanCode.replace(/^#/, "")}`;
    }
    cleanCode = `DOC: ${cleanCode} REV. ${revStr}`;
  }

  const primary = template?.primaryColor || "#BF0B1B";
  const fontFamily = template?.fontFamily || '"Inter", Arial, sans-serif';
  const website = template?.headerConfig?.website || "www.strategic-innovations.co.uk";
  const showLogo = template?.headerConfig?.showLogo !== false;

  return `
  <style>
    #header, #footer, html, body {
      margin: 0 !important;
      padding: 0 !important;
      -webkit-print-color-adjust: exact;
    }
    .pdf-top-bar {
      width: 100%;
      background: ${primary};
      color: #ffffff;
      height: 16mm;
      padding: 0 42px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: ${fontFamily};
      box-sizing: border-box;
    }
    .pdf-top-bar .logo-wrapper img {
      height: 32px;
      display: ${showLogo ? "block" : "none"};
      object-fit: contain;
    }
    .pdf-top-bar .doc-meta {
      text-align: right;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      line-height: 1.35;
      text-transform: uppercase;
    }
    .pdf-top-bar .doc-meta a {
      color: #ffffff;
      text-decoration: none;
    }
  </style>
  <div class="pdf-top-bar">
    <div class="logo-wrapper">
      <img src="${logoWhiteHeader}" alt="Strategic Innovations" />
    </div>
    <div class="doc-meta">
      <div>${escapeHtml(cleanCode)}</div>
      <div><a href="https://${website.replace(/^https?:\/\//, "")}">${escapeHtml(website.toLowerCase())}</a></div>
    </div>
  </div>`;
};

export const renderPdfFooterTemplate = (
  issuedDate: string,
  revisionNo?: string | number,
  template?: Partial<PdfTemplate>
): string => {
  const logoIconOnly = readPdfAssetDataUri("si-logo-icon-only.png");
  const revStr = formatRevisionString(revisionNo);
  const primary = template?.primaryColor || "#BF0B1B";
  const fontFamily = template?.fontFamily || '"Inter", Arial, sans-serif';
  const companyAddress = template?.headerConfig?.companyAddress || COMPANY_ADDRESS;
  const phone = String(template?.headerConfig?.phone ?? "").trim();
  const website = template?.headerConfig?.website || "www.strategic-innovations.co.uk";
  const phoneAndWebCol = phone
    ? `<div class="pdf-footer-col">
        <div class="pdf-footer-row">${svgWhitePhoneIcon} ${escapeHtml(phone)}</div>
        <div class="pdf-footer-row" style="margin-top: 1px;">${svgWhiteGlobeIcon} ${escapeHtml(website.toLowerCase())}</div>
      </div>`
    : `<div class="pdf-footer-col">
        <div class="pdf-footer-row">${svgWhiteGlobeIcon} ${escapeHtml(website.toLowerCase())}</div>
      </div>`;

  return `
  <style>
    #header, #footer, html, body {
      margin: 0 !important;
      padding: 0 !important;
      -webkit-print-color-adjust: exact;
    }
    .pdf-footer-bar {
      width: 100%;
      background: ${primary};
      color: #ffffff;
      height: 16mm;
      padding: 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: ${fontFamily};
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.01em;
      box-sizing: border-box;
    }
    .pdf-footer-left-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pdf-footer-divider {
      width: 1px;
      height: 20px;
      background: rgba(255, 255, 255, 0.45);
      flex-shrink: 0;
    }
    .pdf-footer-icon {
      height: 22px;
      width: auto;
      object-fit: contain;
      display: block;
    }
    .pdf-footer-col {
      display: flex;
      flex-direction: column;
      justify-content: center;
      line-height: 1.3;
      white-space: nowrap;
    }
    .pdf-footer-row {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .pdf-footer-page-right {
      margin-left: 12px;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      white-space: nowrap;
      flex-shrink: 0;
    }
    </style>
  <div class="pdf-footer-bar">
    <div class="pdf-footer-left-group">
      <img src="${logoIconOnly}" class="pdf-footer-icon" alt="SI Icon" />
      
      <div class="pdf-footer-divider"></div>
      
      <div class="pdf-footer-row">
        ${svgWhitePinIcon}
        <div class="pdf-footer-col">
          <div>${escapeHtml(companyAddress)}</div>
        </div>
      </div>
      
      <div class="pdf-footer-divider"></div>
      
      ${phoneAndWebCol}
      
      <div class="pdf-footer-divider"></div>
      
      <div class="pdf-footer-col">
        <div>REVISION NO. ${escapeHtml(revStr)}</div>
        <div style="margin-top: 1px;">${escapeHtml(issuedDate || "22/07/2026")}</div>
      </div>
    </div>

    <div class="pdf-footer-page-right">PAGE <span class="pageNumber"></span> OF <span class="totalPages"></span></div>
  </div>`;
};
