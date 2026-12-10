import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";
import type { CocLineSnapshot } from "../entity/CertificateOfConformity";

export type CertificatePdfInput = {
  cocNumber: string;
  customerName: string;
  customerPo: string;
  poLineNo: string;
  lines: CocLineSnapshot[];
  deviationRef: string;
  deviationDescription: string;
  materialCertification: boolean;
  treatmentCocs: boolean;
  materialAllocation: boolean;
  partIdentification: boolean;
  inspectionReport: boolean;
  testing: boolean;
  qcRole: string;
  qcName: string;
  qcDate: string;
  /** Linked Despatch Note revision (e.g. "01", "02"). */
  revisionNo?: string | number | null;
  /** Optional revision date for footer (dd/mm/yy). */
  revisionDate?: string | null;
};

/** Form template code — revision suffix comes from the linked DN. */
const DOC_FORM_CODE = "SI-QC-040";
const DEFAULT_FORM_REV_DATE = "23/06/26";

function formatCocRevision(rev?: string | number | null): string {
  if (rev == null || String(rev).trim() === "") return "01";
  const str = String(rev).trim();
  if (/^\d+$/.test(str)) return str.padStart(2, "0");
  return str;
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function readPngDataUri(fileName: string): string {
  const candidates = [
    path.resolve(__dirname, "../../public/assets/pdf/coc", fileName),
    path.resolve(__dirname, "../../../public/assets/pdf/coc", fileName),
    path.resolve(process.cwd(), "public/assets/pdf/coc", fileName),
    path.resolve(process.cwd(), "backend/public/assets/pdf/coc", fileName),
  ];
  for (const abs of candidates) {
    if (fs.existsSync(abs)) {
      return `data:image/png;base64,${fs.readFileSync(abs).toString("base64")}`;
    }
  }
  return "";
}

function box(checked: boolean): string {
  return `<span class="tick">${checked ? "✓" : ""}</span>`;
}

function launchBrowser() {
  const args = ["--no-sandbox", "--disable-setuid-sandbox"];
  const attempts: Parameters<typeof puppeteer.launch>[0][] = [];
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    attempts.push({ headless: true, args, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
  }
  attempts.push({ headless: true, args });
  attempts.push({ headless: true, args, channel: "chrome" });
  return (async () => {
    let lastErr: unknown;
    for (const opts of attempts) {
      try {
        return await puppeteer.launch(opts);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  })();
}

function renderHtml(data: CertificatePdfInput): string {
  const logo = readPngDataUri("si-red.png");
  const topMark = readPngDataUri("top.png");
  const bottomMark = readPngDataUri("bottom.png");
  const revStr = formatCocRevision(data.revisionNo);
  const docCode = `${DOC_FORM_CODE} Rev. ${revStr}`;
  const formRev = `Revision No. ${revStr}`;
  const formRevDate = String(data.revisionDate || "").trim() || DEFAULT_FORM_REV_DATE;
  const lines = data.lines.length ? data.lines : [];
  const lineRows = lines
    .map((line) => {
      const batch = line.batchRef && line.batchRef !== "N/A" ? line.batchRef : "";
      return `<tr>
        <td>${line.qty ? escapeHtml(String(line.qty)) : ""}</td>
        <td>${escapeHtml(line.partNo)}</td>
        <td>${escapeHtml(line.rev)}</td>
        <td></td>
        <td>${escapeHtml(batch)}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #1a1a1a;
      font-size: 11px;
      position: relative;
      min-height: 297mm;
    }
    .edge { position: absolute; left: 0; width: 100%; display: block; }
    .edge.top { top: 0; }
    .edge.bottom { bottom: 0; }
    .sheet { padding: 17mm 14mm 26mm 14mm; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; }
    .logo img { height: 15mm; width: auto; display: block; }
    .meta { text-align: right; font-size: 12px; color: #111; padding-top: 1mm; }
    .meta .url { margin-top: 7mm; }
    .title-row { display: flex; align-items: center; justify-content: space-between; margin: 5mm 0 4mm; }
    .banner { width: 52%; background: #A00000; color: #fff; text-align: center; font-weight: 700; letter-spacing: 0.03em; font-size: 13px; padding: 6px 10px; }
    .coc-no { font-size: 12px; font-weight: 600; color: #111; }
    table { width: 100%; border-collapse: collapse; }
    .grid { border: 1px solid #222; }
    .grid th, .grid td { border: 1px solid #222; padding: 3px 6px; vertical-align: middle; font-weight: 400; text-align: left; color: #111; }
    .pink { background: #FCD9D9; }
    .cust td { height: 7mm; }
    .cust .lbl { width: 20%; background: #FCD9D9; }
    .prose { margin: 4mm 1mm 3.5mm; font-size: 11px; line-height: 1.4; color: #111; }
    .prose p { margin: 0 0 3.5mm; }
    .items th { background: #FCD9D9; font-weight: 600; font-size: 11px; padding: 4px 6px; }
    .items-body { height: 46mm; vertical-align: top; padding: 0; }
    .grid td.items-body, .grid td.dev-body { vertical-align: top; }
    .lines { border: none; }
    .lines td { border: none; padding: 2px 6px; vertical-align: top; font-size: 11px; }
    .dev-body { height: 22mm; vertical-align: top; padding: 0; }
    .dev-split { display: flex; min-height: 22mm; }
    .dev-ref { width: 22%; padding: 3px 6px; }
    .dev-desc { flex: 1; padding: 3px 6px; }
    .block { margin-top: 3.5mm; }
    .checks { border: 1px solid #222; }
    .checks .section { background: #FCD9D9; font-weight: 600; text-align: left; padding: 4px 8px; border-bottom: 1px solid #222; }
    .checks td { border: none; width: 50%; padding: 4px 8px 4px 12px; }
    .check-item { display: grid; grid-template-columns: 62% 13px; align-items: center; }
    .tick { display: inline-block; width: 12px; height: 12px; border: 1px solid #222; text-align: center; line-height: 11px; font-size: 10px; font-weight: 700; }
    .qc { margin-top: 3.5mm; }
    .qc .section { background: #FCD9D9; font-weight: 600; text-align: left; padding: 4px 8px; }
    .qc th { background: #FCD9D9; font-weight: 600; }
    .qc td { height: 14mm; vertical-align: top; padding-top: 4px; }
    .foot { position: absolute; left: 14mm; right: 14mm; bottom: 16mm; font-size: 11px; color: #222; }
    .foot .page { position: absolute; left: 0; right: 0; text-align: center; }
  </style>
</head>
<body>
  ${topMark ? `<img class="edge top" src="${topMark}" alt="" />` : ""}
  <div class="sheet">
  <div class="top">
    <div class="logo">${logo ? `<img src="${logo}" alt="Strategic Innovations" />` : `<strong style="color:#A00000;font-size:18px;">SI</strong>`}</div>
    <div class="meta">
      <div>Doc. ${escapeHtml(docCode)}</div>
      <div class="url">www.strategic-innovations.co.uk</div>
    </div>
  </div>
  <div class="title-row">
    <div class="banner">CERTIFICATE OF CONFORMITY</div>
    <div class="coc-no">${escapeHtml(data.cocNumber)}</div>
  </div>
  <table class="grid cust">
    <tr>
      <td class="lbl">Customer:</td>
      <td>${escapeHtml(data.customerName)}</td>
    </tr>
    <tr>
      <td class="lbl">Customer PO:</td>
      <td>${escapeHtml(data.customerPo)}</td>
    </tr>
    <tr>
      <td class="lbl">PO Line No.:</td>
      <td>${escapeHtml(data.poLineNo)}</td>
    </tr>
  </table>
  <div class="prose">
    <p>We confirm that the items detailed below have been manufactured in accordance with Strategic Innovations quality management procedures and applicable national and international standards.</p>
    <p>These items have been inspected and tested in accordance with the conditions and requirements of the contract or purchase order and, unless otherwise noted, conform in all respects.</p>
  </div>
  <table class="grid items">
    <colgroup>
      <col style="width:7.5%" />
      <col style="width:14.1%" />
      <col style="width:6.7%" />
      <col style="width:53%" />
      <col style="width:18.7%" />
    </colgroup>
    <tr class="pink">
      <th>QTY</th>
      <th>PART No.</th>
      <th>REV</th>
      <th></th>
      <th>BATCH REF</th>
    </tr>
    <tr>
      <td class="items-body" colspan="5">
        <table class="lines">
          <colgroup>
            <col style="width:7.5%" />
            <col style="width:14.1%" />
            <col style="width:6.7%" />
            <col style="width:53%" />
            <col style="width:18.7%" />
          </colgroup>
          ${lineRows}
        </table>
      </td>
    </tr>
  </table>
  <table class="grid block">
    <colgroup><col style="width:22%" /><col /></colgroup>
    <tr class="pink">
      <th>DEVIATION REF</th>
      <th>DESCRIPTION</th>
    </tr>
    <tr>
      <td class="dev-body" colspan="2">
        <div class="dev-split">
          <div class="dev-ref">${escapeHtml(data.deviationRef)}</div>
          <div class="dev-desc">${escapeHtml(data.deviationDescription)}</div>
        </div>
      </td>
    </tr>
  </table>
  <table class="checks block">
    <tr><th class="section" colspan="2">COMPLIANCE &amp; TRACEABILITY CONTROLS</th></tr>
    <tr>
      <td><div class="check-item"><span>Material Certification</span>${box(data.materialCertification)}</div></td>
      <td><div class="check-item"><span>Treatment CoCs</span>${box(data.treatmentCocs)}</div></td>
    </tr>
    <tr>
      <td><div class="check-item"><span>Material Allocation</span>${box(data.materialAllocation)}</div></td>
      <td><div class="check-item"><span>Part Identification</span>${box(data.partIdentification)}</div></td>
    </tr>
    <tr>
      <td><div class="check-item"><span>Inspection Report</span>${box(data.inspectionReport)}</div></td>
      <td><div class="check-item"><span>Testing</span>${box(data.testing)}</div></td>
    </tr>
  </table>
  <table class="grid qc">
    <tr><th class="section" colspan="4">QC APPROVAL</th></tr>
    <tr class="pink">
      <th style="width:20%;">ROLE</th>
      <th style="width:30%;">NAME</th>
      <th style="width:28%;">SIGN</th>
      <th style="width:22%;">DATE</th>
    </tr>
    <tr>
      <td>${escapeHtml(data.qcRole || "Quality Manager")}</td>
      <td>${escapeHtml(data.qcName)}</td>
      <td></td>
      <td>${escapeHtml(data.qcDate)}</td>
    </tr>
  </table>
  </div>
  <div class="foot">
    <div>${escapeHtml(formRev)}&nbsp;&nbsp;Rev Date : ${escapeHtml(formRevDate)}</div>
    <div class="page">Page 1 of 1</div>
  </div>
  ${bottomMark ? `<img class="edge bottom" src="${bottomMark}" alt="" />` : ""}
</body>
</html>`;
}

export async function generateCertificateOfConformityPdf(data: CertificatePdfInput): Promise<Buffer> {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setContent(renderHtml(data), { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
