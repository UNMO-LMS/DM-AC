import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";
import { VendorNdaDocumentVersion } from "../entity/VendorNdaDocumentVersion";

export type VendorNdaPdfDocType = "combined" | "assessment" | "nda";

export type InternalAssessmentData = {
  docsReviewed?: {
    isoCert?: boolean;
    qualityPolicy?: boolean;
    hsPolicy?: boolean;
    employersLiability?: boolean;
    publicLiability?: boolean;
    productLiability?: boolean;
  };
  productServiceReviewed?: "YES" | "NO" | "";
  recordOfReviewRef?: string;
  decisionStatus?: "Approved" | "Pending" | "Rejected" | "";
  furtherActionsRequired?: string;
  approvedBy?: string;
  approvedDate?: string;
};

function escapeHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(raw: unknown): string {
  if (!raw) return "";
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatLongDate(raw: unknown): string {
  if (!raw) return "—";
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) return String(raw);
  const day = d.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
        ? "nd"
        : day % 10 === 3 && day !== 13
          ? "rd"
          : "th";
  const monthYear = d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  return `${day}${suffix} ${monthYear}`;
}

function val(answers: Record<string, unknown>, key: string): string {
  const v = answers[key];
  if (v === undefined || v === null || String(v).trim() === "") return "";
  return String(v);
}

function yesNoBoxes(raw: unknown): string {
  const s = String(raw || "").trim().toUpperCase();
  const yesMark = s === "YES" ? "&#9746;" : "&#9744;";
  const noMark = s === "NO" ? "&#9746;" : "&#9744;";
  return `<span class="yn-group"><span class="yn-lbl">YES</span><span class="yn-box">${yesMark}</span><span class="yn-lbl">NO</span><span class="yn-box">${noMark}</span></span>`;
}

function checkMark(checked: boolean | undefined): string {
  return `<span class="yn-box">${checked ? "&#9746;" : "&#9744;"}</span>`;
}

function loadWordmarkLogoUri(): string {
  const candidates = [
    path.resolve(process.cwd(), "public/assets/si-wordmark-logo.png"),
    path.resolve(process.cwd(), "backend/public/assets/si-wordmark-logo.png"),
    path.resolve(__dirname, "../../public/assets/si-wordmark-logo.png"),
    path.resolve(process.cwd(), "red SI.png"),
    path.resolve(process.cwd(), "../red SI.png"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const b64 = fs.readFileSync(p).toString("base64");
      return `data:image/png;base64,${b64}`;
    }
  }
  return "";
}

function attachmentNote(answers: Record<string, unknown>, key: string): string {
  const list = Array.isArray(answers[key]) ? (answers[key] as any[]) : [];
  if (!list.length) return "";
  const names = list.map((f) => escapeHtml(String(f.originalName || f.storageKey || "file"))).join(", ");
  return `<div class="att-line">Attached files: ${names}</div>`;
}

function buildSteppedTopBar(): string {
  return `<svg viewBox="0 0 800 18" preserveAspectRatio="none" style="width:100%;height:14px;display:block;"><polygon points="0,0 800,0 800,8 200,8 180,18 0,18" fill="#A81010"/></svg>`;
}

function buildAssessmentHeader(logoUri: string, showBanner: boolean): string {
  return `
    ${buildSteppedTopBar()}
    <div class="saf-brand-row">
      <div class="saf-brand-left">
        ${
          logoUri
            ? `<img src="${logoUri}" alt="Strategic Innovations" class="saf-logo" />`
            : `<div class="saf-logo-fallback">SI STRATEGIC INNOVATIONS</div>`
        }
      </div>
      <div class="saf-brand-right">
        <div class="saf-doc-code">Doc. SI-PU-002 Rev. 02</div>
        <div class="saf-web">www.strategic-innovations.co.uk</div>
      </div>
    </div>
    ${showBanner ? `<div class="saf-banner">SUPPLIER ASSESSMENT FORM</div>` : ""}
  `;
}

function buildSupplierAssessmentHtml(params: {
  logoUri: string;
  vendorName: string;
  answers: Record<string, unknown>;
  sigDataUri: string;
  submittedAt: Date;
  internalAssessment?: InternalAssessmentData;
}): string {
  const a = params.answers || {};
  const ia: InternalAssessmentData =
    params.internalAssessment ||
    ((a._internalAssessment as InternalAssessmentData | undefined) ?? {});
  const docs = ia.docsReviewed || {};
  const status = ia.decisionStatus || "";
  const declDate = formatDate(a.declarationDate || params.submittedAt);
  const compName = val(a, "companyName") || params.vendorName;

  return `
    <div class="saf-wrap">
      ${buildAssessmentHeader(params.logoUri, true)}

      <div class="saf-company-fields">
        <div class="saf-line-row">
          <span class="saf-lbl">Company:</span>
          <span class="saf-val">${escapeHtml(compName)}</span>
        </div>
        <div class="saf-line-row">
          <span class="saf-lbl">Address:</span>
          <span class="saf-val">${escapeHtml(val(a, "companyAddress"))}</span>
        </div>
        <div class="saf-line-split">
          <div class="saf-line-row" style="flex:1.2;">
            <span class="saf-lbl">Email:</span>
            <span class="saf-val">${escapeHtml(val(a, "companyEmail"))}</span>
          </div>
          <div class="saf-line-row" style="flex:1;">
            <span class="saf-lbl" style="min-width:72px;">Telephone:</span>
            <span class="saf-val">${escapeHtml(val(a, "companyTelephone"))}</span>
          </div>
        </div>
        <div class="saf-line-row">
          <span class="saf-lbl">Website:</span>
          <span class="saf-val">${escapeHtml(val(a, "companyWebsite"))}</span>
        </div>
      </div>

      <div class="saf-contacts-grid">
        <div class="saf-contact-col">
          <div class="saf-contact-title">SALES CONTACT</div>
          <div class="saf-line-row"><span class="saf-lbl">Name:</span><span class="saf-val">${escapeHtml(val(a, "salesContactName"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Telephone:</span><span class="saf-val">${escapeHtml(val(a, "salesContactTelephone"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Email:</span><span class="saf-val">${escapeHtml(val(a, "salesContactEmail"))}</span></div>
        </div>
        <div class="saf-contact-col">
          <div class="saf-contact-title">ACCOUNTS CONTACT</div>
          <div class="saf-line-row"><span class="saf-lbl">Name:</span><span class="saf-val">${escapeHtml(val(a, "accountsContactName"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Telephone:</span><span class="saf-val">${escapeHtml(val(a, "accountsContactTelephone"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Email:</span><span class="saf-val">${escapeHtml(val(a, "accountsContactEmail"))}</span></div>
        </div>
      </div>

      <div class="saf-contacts-grid" style="margin-top:6px;">
        <div class="saf-contact-col">
          <div class="saf-contact-title">QUALITY CONTACT</div>
          <div class="saf-line-row"><span class="saf-lbl">Name:</span><span class="saf-val">${escapeHtml(val(a, "qualityContactName"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Telephone:</span><span class="saf-val">${escapeHtml(val(a, "qualityContactTelephone"))}</span></div>
          <div class="saf-line-row"><span class="saf-lbl">Email:</span><span class="saf-val">${escapeHtml(val(a, "qualityContactEmail"))}</span></div>
        </div>
        <div class="saf-contact-col"></div>
      </div>

      <div class="saf-sec-title">Section 1 &ndash; Quality</div>
      <table class="saf-qa">
        <tr>
          <td class="q-num">1.1</td>
          <td class="q-txt">Is your Company ISO 9001 / AS9120 registered?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_1_isoRegistered)}</td>
        </tr>
      </table>
      <div class="saf-cert-rows">
        <div class="saf-line-row" style="margin-left:180px;">
          <span class="saf-lbl" style="min-width:110px;">Certificate No:</span>
          <span class="saf-val">${escapeHtml(val(a, "q1_1_certificateNo"))}</span>
        </div>
        <div class="saf-line-row" style="margin-left:180px;">
          <span class="saf-lbl" style="min-width:110px;">Registration Body:</span>
          <span class="saf-val">${escapeHtml(val(a, "q1_1_registrationBody"))}</span>
        </div>
      </div>
      <div class="saf-red-note">If you have answered &lsquo;YES&rsquo;, please provide a copy of your certificate &amp; Quality Policy and move on to Section 2; If &lsquo;NO&rsquo;:</div>

      <table class="saf-qa">
        <tr>
          <td class="q-num">1.2</td>
          <td class="q-txt">Do you have a written Quality Policy?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_2_qualityPolicy)}</td>
        </tr>
      </table>
      <div class="saf-red-note">If you have answered &lsquo;YES&rsquo;, please provide a copy of this document</div>

      <table class="saf-qa">
        <tr>
          <td class="q-num">1.3</td>
          <td class="q-txt">Do you maintain up-to-date technical and traceability data for your products/services?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_3_traceability)}</td>
        </tr>
        <tr>
          <td class="q-num">1.4</td>
          <td class="q-txt">Do you operate your own supplier assessment system?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_4_supplierAssessment)}</td>
        </tr>
        <tr>
          <td class="q-num">1.5</td>
          <td class="q-txt">Do you operate a system of stock control &amp; rotation?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_5_stockControl)}</td>
        </tr>
        <tr>
          <td class="q-num">1.6</td>
          <td class="q-txt">Would you permit an onsite audit of your Quality system, if requested?</td>
          <td class="q-ans">${yesNoBoxes(a.q1_6_onsiteAudit)}</td>
        </tr>
      </table>
      ${attachmentNote(a, "attachments_quality")}

      <div class="saf-sec-title">Section 2 &ndash; Health &amp; Safety</div>
      <table class="saf-qa">
        <tr>
          <td class="q-num">2.1</td>
          <td class="q-txt">Do you have a written Health &amp; Safety Policy?</td>
          <td class="q-ans">${yesNoBoxes(a.hs2_1_policy)}</td>
        </tr>
      </table>
      <div class="saf-red-note">If you have answered &lsquo;YES&rsquo;, please provide a copy of this document</div>

      <div class="page-break"></div>
      ${buildAssessmentHeader(params.logoUri, false)}

      <table class="saf-qa">
        <tr>
          <td class="q-num">2.2</td>
          <td class="q-txt">How many RIDDOR reportable incidents has your Company had in the last three years?</td>
          <td class="q-ans" style="text-align:left;"><span class="saf-short-val">${escapeHtml(val(a, "hs2_2_riddor"))}</span></td>
        </tr>
        <tr>
          <td class="q-num">2.3</td>
          <td class="q-txt">How many staff does your Company directly employ?</td>
          <td class="q-ans" style="text-align:left;"><span class="saf-short-val">${escapeHtml(val(a, "hs2_3_staffCount"))}</span></td>
        </tr>
      </table>
      ${attachmentNote(a, "attachments_health_safety")}

      <div class="saf-sec-title">Section 3 &ndash; Insurance</div>
      <div class="saf-red-note" style="margin-bottom:4px;">Please provide details of cover for the following insurance types, INCLUDING COPIES OF CERTIFICATES.</div>
      <table class="saf-ins-table">
        <thead>
          <tr>
            <th style="width:24%;">Type</th>
            <th style="width:32%;">Insurer</th>
            <th style="width:20%;">Renewal Date</th>
            <th style="width:24%;">Limit of Indemnity</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Employers Liability</td>
            <td>${escapeHtml(val(a, "insEmployersInsurer"))}</td>
            <td>${escapeHtml(formatDate(a.insEmployersRenewal))}</td>
            <td>${escapeHtml(val(a, "insEmployersLimit"))}</td>
          </tr>
          <tr>
            <td>Public Liability</td>
            <td>${escapeHtml(val(a, "insPublicInsurer"))}</td>
            <td>${escapeHtml(formatDate(a.insPublicRenewal))}</td>
            <td>${escapeHtml(val(a, "insPublicLimit"))}</td>
          </tr>
          <tr>
            <td>Product Liability</td>
            <td>${escapeHtml(val(a, "insProductInsurer"))}</td>
            <td>${escapeHtml(formatDate(a.insProductRenewal))}</td>
            <td>${escapeHtml(val(a, "insProductLimit"))}</td>
          </tr>
        </tbody>
      </table>
      ${attachmentNote(a, "attachments_insurance")}

      <div class="saf-sec-title">Section 4 &ndash; Declaration</div>
      <p style="margin:3px 0 6px;font-size:10.5px;">On behalf of the company named in this document, I certify that the details provided are correct and accurate.</p>
      <div class="saf-decl-lines">
        <div class="saf-line-row">
          <span class="saf-lbl" style="min-width:75px;">Signature:</span>
          <span class="saf-val">${params.sigDataUri ? `<img src="${params.sigDataUri}" style="max-height:34px;max-width:170px;vertical-align:bottom;" alt="Signature"/>` : ""}</span>
        </div>
        <div class="saf-line-row">
          <span class="saf-lbl" style="min-width:75px;">Name:</span>
          <span class="saf-val">${escapeHtml(val(a, "declarationName"))}</span>
        </div>
        <div class="saf-line-row">
          <span class="saf-lbl" style="min-width:75px;">Job Title:</span>
          <span class="saf-val">${escapeHtml(val(a, "declarationJobTitle"))}</span>
        </div>
        <div class="saf-line-row">
          <span class="saf-lbl" style="min-width:75px;">Date:</span>
          <span class="saf-val">${escapeHtml(declDate)}</span>
        </div>
      </div>

      <hr style="border:none;border-top:1.5px solid #111;margin:10px 0 8px;" />

      <div style="page-break-inside: avoid;">
      <div class="saf-sec-title" style="margin-top:0;">Strategic Innovations use only &ndash; Assessment</div>
      <table class="saf-internal-table">
        <tr>
          <td style="width:24%;vertical-align:top;">Documents Reviewed</td>
          <td style="width:26%;">ISO 9001/AS9120 Cert.</td>
          <td style="width:12%;">${checkMark(docs.isoCert)}</td>
          <td style="width:26%;">Employers Liability</td>
          <td style="width:12%;">${checkMark(docs.employersLiability)}</td>
        </tr>
        <tr>
          <td></td>
          <td>Quality Policy</td>
          <td>${checkMark(docs.qualityPolicy)}</td>
          <td>Public Liability</td>
          <td>${checkMark(docs.publicLiability)}</td>
        </tr>
        <tr>
          <td></td>
          <td>H&amp;S Policy</td>
          <td>${checkMark(docs.hsPolicy)}</td>
          <td>Product Liability</td>
          <td>${checkMark(docs.productLiability)}</td>
        </tr>
      </table>

      <div class="saf-internal-row">
        <span style="min-width:170px;">Product/Service Reviewed</span>
        <span style="margin-right:16px;">Yes &nbsp;${checkMark(ia.productServiceReviewed === "YES")}</span>
        <span style="margin-right:28px;">No &nbsp;${checkMark(ia.productServiceReviewed === "NO")}</span>
        <span style="margin-right:8px;">Record of Review Ref:</span>
        <span class="saf-val" style="flex:1;">${escapeHtml(ia.recordOfReviewRef || "")}</span>
      </div>

      <div class="saf-internal-row" style="justify-content:space-around;margin:8px 0;">
        <span>Approved &nbsp;&nbsp;${checkMark(status === "Approved")}</span>
        <span>Pending &nbsp;&nbsp;${checkMark(status === "Pending")}</span>
        <span>Rejected &nbsp;&nbsp;${checkMark(status === "Rejected")}</span>
      </div>

      <div class="saf-further-row">
        <div style="width:175px;font-size:10px;">Further actions required?<br/>(Approval pending)</div>
        <div class="saf-further-box">${escapeHtml(ia.furtherActionsRequired || "")}</div>
      </div>

      <div class="saf-line-split" style="margin-top:26px;gap:28px;">
        <div class="saf-line-row" style="flex:1.2;margin-bottom:0;">
          <span class="saf-lbl" style="min-width:85px;">Approved by:</span>
          <span class="saf-val" style="min-height:24px;">${escapeHtml(ia.approvedBy || "")}</span>
        </div>
        <div class="saf-line-row" style="flex:1;margin-bottom:0;">
          <span class="saf-lbl" style="min-width:45px;">Date:</span>
          <span class="saf-val" style="min-height:24px;">${escapeHtml(ia.approvedDate ? formatDate(ia.approvedDate) : "")}</span>
        </div>
      </div>
      </div>
    </div>
  `;
}

function stripLeadingRecitalsIfPresent(bodyHtml: string): string {
  const idx = bodyHtml.indexOf("<h3>RECITALS</h3>");
  if (idx >= 0) return bodyHtml.slice(idx);
  return bodyHtml;
}

function buildNdaHtml(params: {
  logoUri: string;
  vendorName: string;
  document: VendorNdaDocumentVersion;
  answers: Record<string, unknown>;
  sigDataUri: string;
  submittedAt: Date;
  pageBreakBefore: boolean;
}): string {
  const a = params.answers || {};
  const legalName = val(a, "legalCompanyName") || params.vendorName;
  const companyNo = val(a, "companyNumber") || "________";
  const regOffice = val(a, "registeredOffice") || "____________________";
  const signName = val(a, "authorisedSignatoryName") || "____________";
  const signTitle = val(a, "signatoryJobTitle") || "Position";
  const agreementDate = formatLongDate(a.dateSigned || params.submittedAt);

  return `
    <div class="nda-wrap ${params.pageBreakBefore ? "page-break" : ""}">
      <div class="nda-cover">
        <div class="nda-title-u">NON-DISCLOSURE AGREEMENT</div>
        <div class="nda-between-u">BETWEEN</div>
        <div class="nda-party-u">${escapeHtml(legalName)}</div>
        <div class="nda-and">and</div>
        <div class="nda-party-u">Strategic Innovations Ltd</div>
      </div>

      <div class="nda-opening">
        <p><strong><u>THIS AGREEMENT</u></strong> is made the ${escapeHtml(agreementDate)}</p>
        <p><strong><u>BETWEEN</u></strong></p>
        <p>(1) <strong><u>${escapeHtml(legalName)}</u></strong> a company incorporated in the United Kingdom under company number <strong>${escapeHtml(companyNo)}</strong> and whose registered office is at <strong>${escapeHtml(regOffice)}</strong>; and</p>
        <p>(2) <strong><u>Strategic Innovations Dundee Ltd</u></strong> a company incorporated in Scotland under company number <strong>SC862761</strong> and whose registered office is at: <strong>63 Myrekirk Road, Gourdie Industrial Estate, Dundee, Scotland, DD2 4WB</strong></p>
      </div>

      <div class="nda-body">
        ${stripLeadingRecitalsIfPresent(params.document.bodyHtml)}
      </div>

      <div class="nda-sign-block">
        <p><strong>AGREED</strong> by the Parties through their authorised signatories:</p>
        <div class="nda-sig-row">
          <div class="nda-sig-col">
            <div style="margin-bottom:4px;">
              ${params.sigDataUri ? `<img src="${params.sigDataUri}" style="max-height:42px;max-width:190px;" alt="Signature"/>` : ""}
            </div>
            <div>Signed by <span class="sig-u">${escapeHtml(signName)}</span></div>
            <div style="margin-top:6px;">for and on behalf of <span class="sig-u">${escapeHtml(legalName)}</span></div>
          </div>
          <div class="nda-sig-pos"><em>${escapeHtml(signTitle)}</em></div>
        </div>

        <div class="nda-sig-row" style="margin-top:26px;">
          <div class="nda-sig-col">
            <div>Signed by <span class="fahad-script">Fahad Mughal</span></div>
            <div style="margin-top:10px;">for and on behalf of &nbsp;&nbsp;<strong>Strategic Innovations Dundee Ltd</strong></div>
          </div>
          <div class="nda-sig-pos"><em>Business Development Manager</em></div>
        </div>
      </div>
    </div>
  `;
}

export async function renderVendorNdaPdfBuffer(params: {
  docType?: VendorNdaPdfDocType;
  vendorName: string;
  document: VendorNdaDocumentVersion;
  answers: Record<string, unknown>;
  signaturePath: string | null;
  signerIp: string | null;
  submittedAt: Date;
  internalAssessment?: InternalAssessmentData;
}): Promise<Buffer> {
  const docType: VendorNdaPdfDocType = params.docType || "combined";
  const sigDataUri =
    params.signaturePath && fs.existsSync(params.signaturePath)
      ? `data:image/png;base64,${fs.readFileSync(params.signaturePath).toString("base64")}`
      : "";
  const logoUri = loadWordmarkLogoUri();

  const sections: string[] = [];
  if (docType === "combined" || docType === "assessment") {
    sections.push(
      buildSupplierAssessmentHtml({
        logoUri,
        vendorName: params.vendorName,
        answers: params.answers,
        sigDataUri,
        submittedAt: params.submittedAt,
        internalAssessment: params.internalAssessment,
      })
    );
  }
  if (docType === "combined" || docType === "nda") {
    sections.push(
      buildNdaHtml({
        logoUri,
        vendorName: params.vendorName,
        document: params.document,
        answers: params.answers,
        sigDataUri,
        submittedAt: params.submittedAt,
        pageBreakBefore: docType === "combined",
      })
    );
  }

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Supplier Assessment &amp; NDA</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Calibri, Arial, sans-serif;
      font-size: 12px;
      color: #111;
      margin: 0;
      padding: 0;
      line-height: 1.45;
    }
    .page-break { page-break-before: always; }

    /* Supplier Assessment Form (Word Template Parity) */
    .saf-brand-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin: 8px 0 10px;
    }
    .saf-logo { height: 40px; width: auto; display: block; }
    .saf-logo-fallback { font-size: 17px; font-weight: 800; color: #A81010; }
    .saf-brand-right { text-align: right; font-size: 11px; color: #111; }
    .saf-doc-code { font-size: 10.5px; margin-bottom: 8px; }
    .saf-web { font-size: 11.5px; }
    .saf-banner {
      background: #A81010;
      color: #fff;
      font-weight: 700;
      font-size: 16px;
      padding: 7px 12px;
      width: 62%;
      letter-spacing: 0.4px;
      margin-bottom: 14px;
    }
    .saf-line-row {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      margin-bottom: 8px;
      font-size: 12px;
    }
    .saf-line-split {
      display: flex;
      gap: 20px;
    }
    .saf-lbl {
      min-width: 74px;
      text-align: right;
      color: #111;
    }
    .saf-val {
      flex: 1;
      border-bottom: 1.2px dashed #222;
      min-height: 18px;
      padding: 0 4px 2px;
      font-weight: 500;
    }
    .saf-short-val {
      display: inline-block;
      min-width: 85px;
      border-bottom: 1.2px dashed #222;
      padding: 0 4px 2px;
      font-weight: 500;
    }
    .saf-contacts-grid {
      display: flex;
      gap: 26px;
      margin-top: 14px;
    }
    .saf-contact-col { flex: 1; }
    .saf-contact-title {
      font-weight: 700;
      text-decoration: underline;
      font-size: 12px;
      margin-bottom: 6px;
    }
    .saf-sec-title {
      font-weight: 700;
      font-size: 13.5px;
      margin: 14px 0 6px;
      color: #111;
    }
    .saf-qa {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .saf-qa td { padding: 4.5px 2px; vertical-align: top; }
    .q-num { width: 36px; font-weight: 600; }
    .q-txt { width: 70%; }
    .q-ans { width: 25%; text-align: right; white-space: nowrap; }
    .yn-group { display: inline-flex; align-items: center; gap: 6px; }
    .yn-lbl { font-size: 11px; }
    .yn-box { font-size: 15px; margin-right: 10px; }
    .saf-red-note {
      color: #A81010;
      font-weight: 700;
      font-size: 11.5px;
      margin: 4px 0 8px 36px;
    }
    .saf-cert-rows { margin: 4px 0 6px; }
    .att-line { font-size: 10.5px; color: #444; margin: 3px 0 6px 36px; font-style: italic; }

    .saf-ins-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 6px;
    }
    .saf-ins-table th, .saf-ins-table td {
      border: 1px solid #111;
      padding: 7px 8px;
      text-align: left;
    }
    .saf-ins-table th { text-align: center; font-weight: 700; }

    .saf-decl-lines { margin-left: 24px; width: 68%; }
    .saf-internal-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      margin-bottom: 14px;
    }
    .saf-internal-table td { padding: 6px 4px; }
    .saf-internal-row {
      display: flex;
      align-items: center;
      font-size: 11.5px;
      margin: 12px 0;
    }
    .saf-further-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-top: 12px;
    }
    .saf-further-box {
      flex: 1;
      border: 1px solid #111;
      min-height: 70px;
      padding: 6px 8px;
      font-size: 11.5px;
    }

    /* NDA (Word Template Parity) */
    .nda-cover {
      text-align: center;
      margin: 12px 0 18px;
      font-size: 12px;
      line-height: 1.9;
    }
    .nda-title-u, .nda-between-u, .nda-party-u {
      font-weight: 700;
      text-decoration: underline;
    }
    .nda-opening p { margin: 5px 0; font-size: 10.5px; }
    .nda-body h3 {
      font-size: 11px;
      font-weight: 700;
      margin: 10px 0 4px;
    }
    .nda-body p, .nda-body li {
      font-size: 10.5px;
      margin: 3px 0;
      text-align: justify;
    }
    .nda-body ol { padding-left: 20px; margin: 4px 0; }
    .nda-body ol.sub { list-style: none; padding-left: 16px; }
    .nda-body ol.sub li { margin: 3px 0; }
    .nda-sign-block { margin-top: 20px; font-size: 10.5px; page-break-inside: avoid; }
    .nda-sig-row { display: flex; justify-content: space-between; align-items: flex-end; }
    .nda-sig-col { flex: 1; }
    .nda-sig-pos { width: 170px; text-align: left; }
    .sig-u {
      display: inline-block;
      min-width: 140px;
      border-bottom: 1px solid #111;
      padding: 0 4px;
    }
    .fahad-script {
      font-family: "Brush Script MT", "Segoe Script", cursive, serif;
      font-size: 16px;
      font-style: italic;
    }
  </style>
</head>
<body>
  ${sections.join("\n")}
</body>
</html>`;

  const headerTemplate =
    docType === "nda" && logoUri
      ? `
        <div style="width:100%;padding:0 14mm;font-family:Calibri,Arial,sans-serif;">
          <img src="${logoUri}" style="height:28px;width:auto;display:block;" />
          <div style="color:#A81010;font-size:8px;margin-top:2px;">Form-Pur-001-02 Non-Disclosure (Confidentiality) Agreements</div>
        </div>
      `
      : `<div></div>`;

  const footerTemplate =
    docType === "nda"
      ? `
        <div style="width:100%;font-family:Calibri,Arial,sans-serif;font-size:8.5px;color:#333;text-align:center;">
          <span class="pageNumber"></span>
        </div>
      `
      : `
        <div style="width:100%;font-family:Calibri,Arial,sans-serif;font-size:8px;color:#222;padding:0 14mm;-webkit-print-color-adjust:exact;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span>Revision No. 01 &nbsp;&nbsp;&nbsp; Rev Date: 22/04/26</span>
            <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
            <span></span>
          </div>
          <svg viewBox="0 0 800 18" preserveAspectRatio="none" style="width:100%;height:12px;display:block;">
            <polygon points="610,0 800,0 800,18 0,18 0,10 590,10" fill="#A81010"/>
          </svg>
        </div>
      `;

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate,
      footerTemplate,
      margin: {
        top: docType === "nda" ? "20mm" : "10mm",
        right: "14mm",
        bottom: "16mm",
        left: "14mm",
      },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

export async function generateVendorNdaSignedPdf(params: {
  outputPath: string;
  vendorName: string;
  document: VendorNdaDocumentVersion;
  answers: Record<string, unknown>;
  signaturePath: string | null;
  signerIp: string | null;
  submittedAt: Date;
  internalAssessment?: InternalAssessmentData;
}): Promise<void> {
  const buf = await renderVendorNdaPdfBuffer({
    docType: "combined",
    ...params,
  });
  fs.writeFileSync(params.outputPath, buf);
}
