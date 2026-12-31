import fs from "fs";
import path from "path";
import { In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import {
  isVendorNdaRequiredEnabled,
  vendorNdaLinkExpiryDays,
} from "../config/vendorNdaFlags";
import { sendMailSafe } from "../config/mailer";
import { VENDOR_NDA_STATUS } from "../constants/vendorNdaStatus";
import { Vendor } from "../entity/Vendor";
import { VendorNdaDocumentVersion } from "../entity/VendorNdaDocumentVersion";
import { VendorNdaRequest } from "../entity/VendorNdaRequest";
import { VendorNdaSubmission } from "../entity/VendorNdaSubmission";
import { VendorNdaEvent } from "../entity/VendorNdaEvent";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { logRecordHistory } from "./recordHistoryService";
import {
  generateVendorNdaRawToken,
  hashVendorNdaToken,
  timingSafeEqualHex,
} from "./vendorNdaToken.service";
import { validateNdaAnswers } from "./vendorNdaFormValidation.service";
import { getAdminAndDirectorRecipientEmails } from "./emailRecipients.service";
import {
  ensureVendorNdaPrivateRoot,
  vendorNdaAttachmentAbsolutePath,
  vendorNdaAttachmentDir,
  vendorNdaSignaturePath,
  vendorNdaSignedPdfPath,
} from "../utils/vendorNdaStorage";
import {
  generateVendorNdaSignedPdf,
  renderVendorNdaPdfBuffer,
  type InternalAssessmentData,
  type VendorNdaPdfDocType,
} from "./vendorNdaPdf.service";
import {
  DEFAULT_VENDOR_NDA_FORM_SCHEMA,
  DEFAULT_VENDOR_NDA_LEGAL_HTML,
  VENDOR_NDA_SECTION_ATTACHMENT_KEYS,
} from "../utils/defaultVendorNdaFormSchema";
import crypto from "crypto";

export function vendorNdaFeatureEnabled(): boolean {
  return isVendorNdaRequiredEnabled();
}

let draftColumnsEnsured = false;
async function ensureVendorNdaDraftColumns(): Promise<void> {
  if (draftColumnsEnsured) return;
  try {
    await AppDataSource.query(
      `ALTER TABLE \`vendor_nda_requests\` ADD COLUMN IF NOT EXISTS \`draft_answers_json\` json NULL`
    );
  } catch {
    try {
      await AppDataSource.query(
        `ALTER TABLE \`vendor_nda_requests\` ADD \`draft_answers_json\` json NULL`
      );
    } catch {
      /* already exists or unsupported */
    }
  }
  try {
    await AppDataSource.query(
      `ALTER TABLE \`vendor_nda_requests\` ADD COLUMN IF NOT EXISTS \`draft_updated_at\` datetime NULL`
    );
  } catch {
    try {
      await AppDataSource.query(
        `ALTER TABLE \`vendor_nda_requests\` ADD \`draft_updated_at\` datetime NULL`
      );
    } catch {
      /* already exists or unsupported */
    }
  }
  draftColumnsEnsured = true;
}

const SENDABLE_STATUSES = new Set<string>([
  VENDOR_NDA_STATUS.DRAFT,
  VENDOR_NDA_STATUS.REJECTED,
  VENDOR_NDA_STATUS.EXPIRED,
]);

function publicAppBase(): string {
  return (
    (process.env.PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:4000").replace(/\/$/, "")
  );
}

async function logNdaEvent(params: {
  vendorId: number;
  eventType: string;
  actorUserId?: number | null;
  requestId?: string | null;
  submissionId?: string | null;
  meta?: Record<string, unknown>;
}) {
  const repo = AppDataSource.getRepository(VendorNdaEvent);
  await repo.save(
    repo.create({
      vendorId: params.vendorId,
      eventType: params.eventType,
      actorUserId: params.actorUserId ?? null,
      requestId: params.requestId ?? null,
      submissionId: params.submissionId ?? null,
      metaJson: params.meta ?? null,
    })
  );
}

async function getActiveDocumentVersion(): Promise<VendorNdaDocumentVersion> {
  const repo = AppDataSource.getRepository(VendorNdaDocumentVersion);
  let row = await repo.findOne({
    where: { isActive: true },
    order: { version: "DESC" },
  });
  if (row && Number((row.formSchemaJson as any)?.version) >= 2) return row;

  // Bootstrap / upgrade to Supplier Assessment schema v2 when migration not yet applied.
  const existingV2 = await repo.findOne({ where: { version: 2 } });
  if (existingV2) {
    await repo.update({ isActive: true }, { isActive: false });
    existingV2.isActive = true;
    existingV2.title = "Supplier Assessment Form + NDA";
    existingV2.bodyHtml = DEFAULT_VENDOR_NDA_LEGAL_HTML;
    existingV2.formSchemaJson = DEFAULT_VENDOR_NDA_FORM_SCHEMA as unknown as Record<string, unknown>;
    await repo.save(existingV2);
    return existingV2;
  }

  await repo.update({ isActive: true }, { isActive: false });
  row = await repo.save(
    repo.create({
      version: 2,
      title: "Supplier Assessment Form + NDA",
      bodyHtml: DEFAULT_VENDOR_NDA_LEGAL_HTML,
      formSchemaJson: DEFAULT_VENDOR_NDA_FORM_SCHEMA as unknown as Record<string, unknown>,
      isActive: true,
    })
  );
  return row;
}

async function invalidateActiveRequests(vendorId: number, reason: string): Promise<void> {
  const repo = AppDataSource.getRepository(VendorNdaRequest);
  const active = await repo.find({
    where: { vendorId, consumedAt: IsNull() },
  });
  const now = new Date();
  for (const r of active) {
    if (r.expiresAt > now) {
      r.consumedAt = now;
      await repo.save(r);
      await logNdaEvent({
        vendorId,
        requestId: r.id,
        eventType: "request_invalidated",
        meta: { reason },
      });
    }
  }
}

export async function sendVendorNdaRequest(params: {
  vendorId: number;
  sentToEmail: string;
  personalMessage?: string | null;
  sentByUserId: number | null;
  isResend?: boolean;
}): Promise<{ ok: true; requestId: string; expiresAt: Date }> {
  if (!vendorNdaFeatureEnabled()) throw new Error("Vendor NDA is not enabled.");

  const vendorRepo = AppDataSource.getRepository(Vendor);
  const vendor = await vendorRepo.findOne({ where: { id: params.vendorId } });
  if (!vendor) throw new Error("Vendor not found.");
  if (vendor.ndaGrandfathered) {
    throw new Error("NDA flow does not apply to existing (grandfathered) vendors.");
  }

  const status = String(vendor.ndaStatus || "").toLowerCase();
  if (!params.isResend && !SENDABLE_STATUSES.has(status)) {
    throw new Error(`Cannot send NDA while vendor status is ${status || "unknown"}.`);
  }

  const email = params.sentToEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid recipient email is required.");
  }

  await invalidateActiveRequests(params.vendorId, params.isResend ? "resend" : "new_send");

  const doc = await getActiveDocumentVersion();
  const rawToken = generateVendorNdaRawToken();
  const tokenHash = hashVendorNdaToken(rawToken);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + vendorNdaLinkExpiryDays());

  const reqRepo = AppDataSource.getRepository(VendorNdaRequest);
  const request = await reqRepo.save(
    reqRepo.create({
      vendorId: params.vendorId,
      documentVersionId: doc.id,
      tokenHash,
      sentToEmail: email,
      personalMessage: params.personalMessage?.trim() || null,
      sentByUserId: params.sentByUserId,
      expiresAt,
      deliveryStatus: "unknown",
    })
  );

  const link = `${publicAppBase()}/app/vendor-nda/${encodeURIComponent(rawToken)}`;
  const subject = `Supplier Assessment Form request — ${vendor.vendorName}`;
  const html = `
    <p>You have been asked to complete a <strong>Supplier Assessment Form</strong> and Non-Disclosure Agreement.</p>
    ${params.personalMessage ? `<p>${escapeHtml(params.personalMessage)}</p>` : ""}
    <p><a href="${link}">Open the secure form</a> (expires ${expiresAt.toLocaleDateString("en-GB")}).</p>
    <p>You can save progress and return later using the same link.</p>
    <p>If you did not expect this email, you can ignore it.</p>
  `;

  const sent = await sendMailSafe(
    { to: email, subject, html, text: `Open your Supplier Assessment Form: ${link}` },
    "vendor_nda_request"
  );

  request.deliveryStatus = sent ? "sent" : "failed";
  await reqRepo.save(request);

  vendor.ndaStatus = VENDOR_NDA_STATUS.NDA_SENT;
  await vendorRepo.save(vendor);

  await logNdaEvent({
    vendorId: params.vendorId,
    requestId: request.id,
    eventType: params.isResend ? "nda_resent" : "nda_sent",
    actorUserId: params.sentByUserId,
    meta: { sentToEmail: email, expiresAt: expiresAt.toISOString(), deliveryStatus: request.deliveryStatus },
  });

  await logRecordHistory({
    recordType: "vendor",
    recordId: params.vendorId,
    action: params.isResend ? "nda_resent" : "nda_sent",
    userId: params.sentByUserId,
    summary: `${params.isResend ? "Resent" : "Sent"} NDA to ${email}`,
  });

  return { ok: true, requestId: request.id, expiresAt };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function getVendorNdaHistory(vendorId: number) {
  const reqRepo = AppDataSource.getRepository(VendorNdaRequest);
  const eventRepo = AppDataSource.getRepository(VendorNdaEvent);
  const requests = await reqRepo.find({
    where: { vendorId },
    order: { createdAt: "DESC" },
    take: 50,
  });
  const events = await eventRepo.find({
    where: { vendorId },
    order: { createdAt: "DESC" },
    take: 100,
  });
  const userIds = [
    ...new Set(
      requests
        .map((r) => r.sentByUserId)
        .filter((id): id is number => id != null)
    ),
  ];
  const users =
    userIds.length > 0
      ? await AppDataSource.getRepository(User).find({
          where: { id: In(userIds) },
          select: ["id", "fullName", "email"],
        })
      : [];
  const userById = new Map(users.map((u) => [u.id, u]));

  return {
    requests: requests.map((r) => ({
      id: r.id,
      sentAt: r.createdAt,
      sentByUserId: r.sentByUserId,
      sentByName: r.sentByUserId ? userById.get(r.sentByUserId)?.fullName || null : null,
      sentToEmail: r.sentToEmail,
      deliveryStatus: r.deliveryStatus,
      expiresAt: r.expiresAt,
      reminderSentAt: r.reminderSentAt,
      remindersSent: r.reminderSentAt ? 1 : 0,
      openedAt: r.openedAt,
      consumedAt: r.consumedAt,
      documentVersionId: r.documentVersionId,
    })),
    events: events.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      createdAt: e.createdAt,
      actorUserId: e.actorUserId,
      requestId: e.requestId,
      submissionId: e.submissionId,
      meta: e.metaJson,
    })),
  };
}

export async function resolveVendorNdaRequestByToken(rawToken: string): Promise<{
  request: VendorNdaRequest;
  vendor: Vendor;
  document: VendorNdaDocumentVersion;
} | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = hashVendorNdaToken(rawToken);
  const reqRepo = AppDataSource.getRepository(VendorNdaRequest);
  const candidates = await reqRepo.find({
    where: { tokenHash },
    take: 1,
  });
  const request = candidates[0];
  if (!request) return null;
  if (!timingSafeEqualHex(request.tokenHash, tokenHash)) return null;

  const vendor = await AppDataSource.getRepository(Vendor).findOne({
    where: { id: request.vendorId },
  });
  if (!vendor) return null;
  const document = await AppDataSource.getRepository(VendorNdaDocumentVersion).findOne({
    where: { id: request.documentVersionId },
  });
  if (!document) return null;
  return { request, vendor, document };
}

export type PublicNdaGetResult =
  | {
      ok: true;
      vendorName: string;
      bodyHtml: string;
      formSchema: unknown;
      expiresAt: Date;
      draftAnswers: Record<string, unknown> | null;
      draftUpdatedAt: Date | null;
    }
  | { ok: false; status: number; code: string; message: string };

export async function publicGetVendorNda(
  rawToken: string,
  clientIp?: string | null
): Promise<PublicNdaGetResult> {
  if (!vendorNdaFeatureEnabled()) {
    return { ok: false, status: 404, code: "DISABLED", message: "Not available." };
  }
  const resolved = await resolveVendorNdaRequestByToken(rawToken);
  if (!resolved) {
    return { ok: false, status: 404, code: "INVALID", message: "This link is invalid or no longer available." };
  }
  const { request, vendor, document } = resolved;
  const now = new Date();
  if (request.consumedAt) {
    return { ok: false, status: 410, code: "USED", message: "This link has already been used." };
  }
  if (request.expiresAt <= now) {
    return { ok: false, status: 410, code: "EXPIRED", message: "This link has expired." };
  }

  if (!request.openedAt) {
    request.openedAt = now;
    await AppDataSource.getRepository(VendorNdaRequest).save(request);
    await logNdaEvent({
      vendorId: vendor.id,
      requestId: request.id,
      eventType: "link_opened",
      meta: { ip: clientIp || null },
    });
  }

  await ensureVendorNdaDraftColumns();
  // Reload for draft fields after possible ALTER
  const fresh = await AppDataSource.getRepository(VendorNdaRequest).findOne({ where: { id: request.id } });

  const prefill: Record<string, unknown> = {
    companyName: vendor.vendorName || "",
    legalCompanyName: vendor.vendorName || "",
    companyAddress: vendor.address || vendor.billingAddress || vendor.shippingAddress || "",
    companyEmail: vendor.emailAddress || "",
    companyTelephone: vendor.phoneNo || "",
    salesContactName: vendor.pointOfContact || "",
    salesContactTelephone: vendor.phoneNo || "",
    salesContactEmail: vendor.emailAddress || "",
  };
  const savedDraft = (fresh?.draftAnswersJson && typeof fresh.draftAnswersJson === "object")
    ? (fresh.draftAnswersJson as Record<string, unknown>)
    : {};
  const mergedDraft: Record<string, unknown> = { ...prefill };
  for (const [k, v] of Object.entries(savedDraft)) {
    if (v !== undefined && v !== null && v !== "") {
      mergedDraft[k] = v;
    } else if (!(k in mergedDraft)) {
      mergedDraft[k] = v;
    }
  }

  return {
    ok: true,
    vendorName: vendor.vendorName,
    bodyHtml: document.bodyHtml,
    formSchema: document.formSchemaJson,
    expiresAt: request.expiresAt,
    draftAnswers: mergedDraft,
    draftUpdatedAt: fresh?.draftUpdatedAt || null,
  };
}

function assertOpenRequest(request: VendorNdaRequest): { ok: true } | { ok: false; status: number; code: string; message: string } {
  const now = new Date();
  if (request.consumedAt) {
    return { ok: false, status: 410, code: "USED", message: "This link has already been used." };
  }
  if (request.expiresAt <= now) {
    return { ok: false, status: 410, code: "EXPIRED", message: "This link has expired." };
  }
  return { ok: true };
}

export async function publicSaveVendorNdaDraft(params: {
  rawToken: string;
  answers: Record<string, unknown>;
  clientIp?: string | null;
}): Promise<{ ok: true; draftUpdatedAt: Date } | { ok: false; status: number; code: string; message: string }> {
  if (!vendorNdaFeatureEnabled()) {
    return { ok: false, status: 404, code: "DISABLED", message: "Not available." };
  }
  const resolved = await resolveVendorNdaRequestByToken(params.rawToken);
  if (!resolved) {
    return { ok: false, status: 404, code: "INVALID", message: "This link is invalid or no longer available." };
  }
  const gate = assertOpenRequest(resolved.request);
  if ("code" in gate) return gate;

  await ensureVendorNdaDraftColumns();

  const now = new Date();
  const merged = {
    ...(resolved.request.draftAnswersJson || {}),
    ...(params.answers || {}),
  };
  // Never persist raw signature data URL in draft JSON
  if (typeof merged.signature === "string" && String(merged.signature).startsWith("data:")) {
    merged.signature = "present";
  }

  resolved.request.draftAnswersJson = merged;
  resolved.request.draftUpdatedAt = now;
  await AppDataSource.getRepository(VendorNdaRequest).save(resolved.request);

  await logNdaEvent({
    vendorId: resolved.vendor.id,
    requestId: resolved.request.id,
    eventType: "draft_saved",
    meta: { ip: params.clientIp || null },
  });

  return { ok: true, draftUpdatedAt: now };
}

export type VendorNdaAttachmentMeta = {
  id: string;
  originalName: string;
  storageKey: string;
  mimeType: string;
  size: number;
  sectionKey: string;
};

export async function publicUploadVendorNdaAttachment(params: {
  rawToken: string;
  sectionKey: string;
  file: Express.Multer.File;
  clientIp?: string | null;
}): Promise<
  | { ok: true; file: VendorNdaAttachmentMeta }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!vendorNdaFeatureEnabled()) {
    return { ok: false, status: 404, code: "DISABLED", message: "Not available." };
  }
  const sectionKey = String(params.sectionKey || "").trim();
  if (!VENDOR_NDA_SECTION_ATTACHMENT_KEYS.includes(sectionKey)) {
    return { ok: false, status: 400, code: "VALIDATION", message: "Invalid attachment section." };
  }
  const resolved = await resolveVendorNdaRequestByToken(params.rawToken);
  if (!resolved) {
    return { ok: false, status: 404, code: "INVALID", message: "This link is invalid or no longer available." };
  }
  const gate = assertOpenRequest(resolved.request);
  if ("code" in gate) return gate;

  const dir = vendorNdaAttachmentDir(resolved.vendor.id, resolved.request.id, sectionKey);
  fs.mkdirSync(dir, { recursive: true });
  const id = crypto.randomBytes(8).toString("hex");
  const safeName = String(params.file.originalname || "file")
    .replace(/[^\w.\-()+ ]+/g, "_")
    .slice(0, 120);
  const filename = `${id}_${safeName}`;
  const abs = path.join(dir, filename);
  fs.writeFileSync(abs, params.file.buffer);

  const root = path.resolve(ensureVendorNdaPrivateRoot());
  const storageKey = path.relative(root, abs).split(path.sep).join("/");

  const meta: VendorNdaAttachmentMeta = {
    id,
    originalName: params.file.originalname || filename,
    storageKey,
    mimeType: params.file.mimetype || "application/octet-stream",
    size: params.file.size,
    sectionKey,
  };

  const draft = { ...(resolved.request.draftAnswersJson || {}) } as Record<string, unknown>;
  const existing = Array.isArray(draft[sectionKey]) ? [...(draft[sectionKey] as any[])] : [];
  existing.push(meta);
  draft[sectionKey] = existing;
  resolved.request.draftAnswersJson = draft;
  resolved.request.draftUpdatedAt = new Date();
  await AppDataSource.getRepository(VendorNdaRequest).save(resolved.request);

  return { ok: true, file: meta };
}

export async function publicGetVendorNdaAttachment(params: {
  rawToken: string;
  storageKey: string;
}): Promise<{ absPath: string; originalName: string } | { ok: false; status: number; code: string; message: string }> {
  if (!vendorNdaFeatureEnabled()) {
    return { ok: false, status: 404, code: "DISABLED", message: "Not available." };
  }
  const resolved = await resolveVendorNdaRequestByToken(params.rawToken);
  if (!resolved) {
    return { ok: false, status: 404, code: "INVALID", message: "This link is invalid or no longer available." };
  }
  const gate = assertOpenRequest(resolved.request);
  if ("code" in gate) return gate;

  const abs = vendorNdaAttachmentAbsolutePath(params.storageKey);
  if (!abs || !fs.existsSync(abs)) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Attachment not found." };
  }
  if (!params.storageKey.startsWith(`${resolved.vendor.id}/`)) {
    return { ok: false, status: 403, code: "FORBIDDEN", message: "Forbidden." };
  }
  const originalName = path.basename(abs).replace(/^[a-f0-9]+_/, "");
  return { absPath: abs, originalName };
}

export async function getVendorNdaAttachmentForAdmin(params: {
  vendorId: number;
  storageKey: string;
}): Promise<{ absPath: string; originalName: string } | null> {
  const abs = vendorNdaAttachmentAbsolutePath(params.storageKey);
  if (!abs || !fs.existsSync(abs)) return null;
  if (!params.storageKey.startsWith(`${params.vendorId}/`)) return null;
  const originalName = path.basename(abs).replace(/^[a-f0-9]+_/, "");
  return { absPath: abs, originalName };
}

export async function publicSubmitVendorNda(params: {
  rawToken: string;
  answers: Record<string, unknown>;
  signatureDataUrl: string;
  clientIp?: string | null;
}): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  if (!vendorNdaFeatureEnabled()) {
    return { ok: false, status: 404, code: "DISABLED", message: "Not available." };
  }

  const resolved = await resolveVendorNdaRequestByToken(params.rawToken);
  if (!resolved) {
    return { ok: false, status: 404, code: "INVALID", message: "This link is invalid or no longer available." };
  }

  const draft = resolved.request.draftAnswersJson || {};
  const mergedAnswers: Record<string, unknown> = {
    ...draft,
    ...params.answers,
  };
  // Prefer attachment lists from draft if submit payload omitted them
  for (const key of VENDOR_NDA_SECTION_ATTACHMENT_KEYS) {
    if (!Array.isArray(mergedAnswers[key]) && Array.isArray(draft[key])) {
      mergedAnswers[key] = draft[key];
    }
  }

  const validation = validateNdaAnswers(
    resolved.document.formSchemaJson,
    mergedAnswers,
    Boolean(params.signatureDataUrl?.startsWith("data:image"))
  );
  if ("message" in validation) {
    return { ok: false, status: 400, code: "VALIDATION", message: validation.message };
  }

  const now = new Date();
  const answers = {
    ...mergedAnswers,
    dateSigned: now.toISOString(),
    declarationDate: mergedAnswers.declarationDate || now.toISOString(),
    signature: "present",
  };

  try {
    await AppDataSource.manager.transaction(async (tx) => {
      const reqRepo = tx.getRepository(VendorNdaRequest);
      const locked = await reqRepo.findOne({
        where: { id: resolved.request.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!locked) throw new Error("INVALID");
      if (locked.consumedAt) throw new Error("USED");
      if (locked.expiresAt <= now) throw new Error("EXPIRED");

      locked.consumedAt = now;
      locked.draftAnswersJson = null;
      locked.draftUpdatedAt = null;
      await reqRepo.save(locked);

      const sigPath = vendorNdaSignaturePath(resolved.vendor.id, locked.id);
      fs.mkdirSync(path.dirname(sigPath), { recursive: true });
      const b64 = params.signatureDataUrl.replace(/^data:image\/\w+;base64,/, "");
      fs.writeFileSync(sigPath, Buffer.from(b64, "base64"));

      const subRepo = tx.getRepository(VendorNdaSubmission);
      const existing = await subRepo.findOne({ where: { requestId: locked.id } });
      if (existing) throw new Error("USED");

      const submission = await subRepo.save(
        subRepo.create({
          requestId: locked.id,
          vendorId: resolved.vendor.id,
          documentVersionId: locked.documentVersionId,
          answersJson: answers,
          signatureStorageKey: sigPath,
          signerIp: params.clientIp || null,
          submittedAt: now,
          decision: "pending",
        })
      );

      const vendorRepo = tx.getRepository(Vendor);
      const vendor = await vendorRepo.findOne({ where: { id: resolved.vendor.id } });
      if (vendor) {
        vendor.ndaStatus = VENDOR_NDA_STATUS.NDA_SUBMITTED;
        await vendorRepo.save(vendor);
      }

      await tx.getRepository(VendorNdaEvent).save(
        tx.getRepository(VendorNdaEvent).create({
          vendorId: resolved.vendor.id,
          requestId: locked.id,
          submissionId: submission.id,
          eventType: "nda_submitted",
          metaJson: { ip: params.clientIp || null },
        })
      );
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (msg === "USED") {
      return { ok: false, status: 410, code: "USED", message: "This link has already been used." };
    }
    if (msg === "EXPIRED") {
      return { ok: false, status: 410, code: "EXPIRED", message: "This link has expired." };
    }
    throw err;
  }

  const vendor = resolved.vendor;
  const signatoryEmail = String(params.answers.signatoryEmail || resolved.request.sentToEmail).trim();

  await sendMailSafe(
    {
      to: signatoryEmail,
      subject: `Supplier Assessment Form submitted — ${vendor.vendorName}`,
      html: `<p>Thank you. Your <strong>Supplier Assessment Form</strong> and Non-Disclosure Agreement for <strong>${escapeHtml(vendor.vendorName)}</strong> were received and are awaiting review.</p>`,
    },
    "vendor_nda_confirmation_vendor"
  );

  await notifyAdminsNdaSubmitted(vendor.id, vendor.vendorName);
  // Workflow tags: the NDA task now reads "submitted: approve it".
  void import("./workflow/workflowTaskEngine")
    .then((m) => m.syncRecordTasks("vendor", vendor.id, null))
    .catch((err) => console.warn("[Workflow] vendor NDA task sync failed", err));

  await logRecordHistory({
    recordType: "vendor",
    recordId: vendor.id,
    action: "nda_submitted",
    summary: `Vendor submitted NDA (${signatoryEmail})`,
  });

  return { ok: true };
}

async function notifyAdminsNdaSubmitted(vendorId: number, vendorName: string) {
  const userRepo = AppDataSource.getRepository(User);
  const notificationRepo = AppDataSource.getRepository(Notification);
  const recipients = await userRepo.find({
    where: [{ role: "director" }, { role: "admin" }],
    select: ["id", "email"],
  });
  if (recipients.length) {
    const message = `📋 Supplier Assessment Form submitted for vendor ${vendorName} — review required.`;
    await notificationRepo.save(
      recipients.map((u) =>
        notificationRepo.create({
          userId: u.id,
          type: "vendor_nda",
          message,
          icon: "📋",
          meta: {
            vendorId,
            vendorName,
            action: "nda_submitted",
            actionUrl: `/app/vendors/edit/${vendorId}/nda-review`,
          },
        })
      )
    );
  }

  const adminEmails = await getAdminAndDirectorRecipientEmails();
  for (const to of adminEmails) {
    await sendMailSafe(
      {
        to,
        subject: `Supplier Assessment Form submitted — ${vendorName}`,
        html: `<p>A vendor has submitted a Supplier Assessment Form for <strong>${escapeHtml(vendorName)}</strong>.</p><p><a href="${escapeHtml(`${publicAppBase()}/app/vendors/edit/${vendorId}/nda-review`)}">Review submission</a></p>`,
      },
      "vendor_nda_submitted_admin"
    );
  }
}

export async function renderSubmissionPdfForAdmin(params: {
  vendorId: number;
  submissionId: string;
  docType?: VendorNdaPdfDocType;
}): Promise<Buffer> {
  const submission = await AppDataSource.getRepository(VendorNdaSubmission).findOne({
    where: { id: params.submissionId, vendorId: params.vendorId },
  });
  if (!submission) throw new Error("Submission not found.");
  const doc = await AppDataSource.getRepository(VendorNdaDocumentVersion).findOne({
    where: { id: submission.documentVersionId },
  });
  if (!doc) throw new Error("Document version missing.");
  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: params.vendorId } });
  if (!vendor) throw new Error("Vendor not found.");

  return renderVendorNdaPdfBuffer({
    docType: params.docType || "combined",
    vendorName: vendor.vendorName,
    document: doc,
    answers: submission.answersJson || {},
    signaturePath: submission.signatureStorageKey,
    signerIp: submission.signerIp,
    submittedAt: submission.submittedAt,
  });
}

export async function acceptVendorNdaSubmission(params: {
  vendorId: number;
  submissionId: string;
  decidedByUserId: number;
  internalAssessment?: InternalAssessmentData;
}): Promise<void> {
  const subRepo = AppDataSource.getRepository(VendorNdaSubmission);
  const submission = await subRepo.findOne({
    where: { id: params.submissionId, vendorId: params.vendorId },
  });
  if (!submission) throw new Error("Submission not found.");
  if (submission.decision && submission.decision !== "pending") {
    const err = new Error("This submission was already decided.");
    (err as any).code = "ALREADY_DECIDED";
    throw err;
  }

  const doc = await AppDataSource.getRepository(VendorNdaDocumentVersion).findOne({
    where: { id: submission.documentVersionId },
  });
  if (!doc) throw new Error("NDA document version missing.");

  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: params.vendorId } });
  if (!vendor) throw new Error("Vendor not found.");

  let pdfKey: string;
  await AppDataSource.manager.transaction(async (tx) => {
    const locked = await tx.getRepository(VendorNdaSubmission).findOne({
      where: { id: submission.id },
      lock: { mode: "pessimistic_write" },
    });
    if (!locked || (locked.decision && locked.decision !== "pending")) {
      const err = new Error("This submission was already decided.");
      (err as any).code = "ALREADY_DECIDED";
      throw err;
    }

    pdfKey = vendorNdaSignedPdfPath(params.vendorId, locked.id);
    if (!fs.existsSync(path.dirname(pdfKey))) {
      fs.mkdirSync(path.dirname(pdfKey), { recursive: true });
    }
    if (fs.existsSync(pdfKey)) {
      const err = new Error("Signed PDF already exists.");
      (err as any).code = "ALREADY_DECIDED";
      throw err;
    }

    const updatedAnswers: Record<string, unknown> = {
      ...(locked.answersJson || {}),
      ...(params.internalAssessment ? { _internalAssessment: params.internalAssessment } : {}),
    };

    await generateVendorNdaSignedPdf({
      outputPath: pdfKey,
      vendorName: vendor.vendorName,
      document: doc,
      answers: updatedAnswers,
      signaturePath: locked.signatureStorageKey,
      signerIp: locked.signerIp,
      submittedAt: locked.submittedAt,
      internalAssessment: params.internalAssessment,
    });

    locked.answersJson = updatedAnswers;
    locked.decision = "accepted";
    locked.decidedByUserId = params.decidedByUserId;
    locked.decidedAt = new Date();
    locked.signedPdfStorageKey = pdfKey;
    await tx.getRepository(VendorNdaSubmission).save(locked);

    const v = await tx.getRepository(Vendor).findOne({ where: { id: params.vendorId } });
    if (v) {
      v.ndaStatus = VENDOR_NDA_STATUS.APPROVED;
      v.ndaApprovedAt = new Date();
      v.ndaSignedPdfPath = pdfKey;
      await tx.getRepository(Vendor).save(v);
    }
  });

  await logNdaEvent({
    vendorId: params.vendorId,
    submissionId: params.submissionId,
    eventType: "nda_accepted",
    actorUserId: params.decidedByUserId,
  });

  const signatoryEmail = String(submission.answersJson?.signatoryEmail || "").trim();
  if (signatoryEmail) {
    await sendMailSafe(
      {
        to: signatoryEmail,
        subject: `Supplier Assessment Form approved — ${vendor.vendorName}`,
        html: `<p>Your <strong>Supplier Assessment Form</strong> for <strong>${escapeHtml(vendor.vendorName)}</strong> has been <strong>approved</strong>. You may now proceed with purchase orders as invited by the buyer.</p>`,
      },
      "vendor_nda_confirmation_vendor"
    );
  }

  await notifySenderDecision(params.vendorId, vendor.vendorName, "accepted", params.decidedByUserId);
}

export async function rejectVendorNdaSubmission(params: {
  vendorId: number;
  submissionId: string;
  reason: string;
  decidedByUserId: number;
}): Promise<void> {
  const reason = params.reason.trim();
  if (!reason) throw new Error("Rejection reason is required.");

  await AppDataSource.manager.transaction(async (tx) => {
    const locked = await tx.getRepository(VendorNdaSubmission).findOne({
      where: { id: params.submissionId, vendorId: params.vendorId },
      lock: { mode: "pessimistic_write" },
    });
    if (!locked) throw new Error("Submission not found.");
    if (locked.decision && locked.decision !== "pending") {
      const err = new Error("This submission was already decided.");
      (err as any).code = "ALREADY_DECIDED";
      throw err;
    }
    locked.decision = "rejected";
    locked.rejectedReason = reason;
    locked.decidedByUserId = params.decidedByUserId;
    locked.decidedAt = new Date();
    await tx.getRepository(VendorNdaSubmission).save(locked);

    const vendor = await tx.getRepository(Vendor).findOne({ where: { id: params.vendorId } });
    if (vendor) {
      vendor.ndaStatus = VENDOR_NDA_STATUS.REJECTED;
      await tx.getRepository(Vendor).save(vendor);
    }
  });

  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: params.vendorId } });
  const submission = await AppDataSource.getRepository(VendorNdaSubmission).findOne({
    where: { id: params.submissionId },
  });
  const signatoryEmail = String(submission?.answersJson?.signatoryEmail || "").trim();

  await logNdaEvent({
    vendorId: params.vendorId,
    submissionId: params.submissionId,
    eventType: "nda_rejected",
    actorUserId: params.decidedByUserId,
    meta: { reason },
  });

  if (signatoryEmail && vendor) {
    await sendMailSafe(
      {
        to: signatoryEmail,
        subject: `Supplier Assessment Form not approved — ${vendor.vendorName}`,
        html: `<p>Your <strong>Supplier Assessment Form</strong> submission for <strong>${escapeHtml(vendor.vendorName)}</strong> was <strong>not approved</strong>.</p><p>Reason: ${escapeHtml(reason)}</p><p>The buyer may contact you to resubmit if appropriate.</p>`,
      },
      "vendor_nda_confirmation_vendor"
    );
  }

  if (vendor) {
    await notifySenderDecision(params.vendorId, vendor.vendorName, "rejected", params.decidedByUserId, reason);
  }
}

async function notifySenderDecision(
  vendorId: number,
  vendorName: string,
  decision: "accepted" | "rejected",
  actorUserId: number,
  reason?: string
) {
  const latestReq = await AppDataSource.getRepository(VendorNdaRequest).findOne({
    where: { vendorId },
    order: { createdAt: "DESC" },
  });
  if (latestReq?.sentByUserId && latestReq.sentByUserId !== actorUserId) {
    const msg =
      decision === "accepted"
        ? `NDA for ${vendorName} was approved.`
        : `NDA for ${vendorName} was rejected.${reason ? ` Reason: ${reason.slice(0, 120)}` : ""}`;
    await AppDataSource.getRepository(Notification).save(
      AppDataSource.getRepository(Notification).create({
        userId: latestReq.sentByUserId,
        type: "vendor_nda",
        message: msg,
        icon: decision === "accepted" ? "✅" : "❌",
        meta: {
          vendorId,
          decision,
          actionUrl: `/app/vendors/edit/${vendorId}`,
        },
      })
    );
  }
}

export async function getPendingSubmissionForVendor(vendorId: number) {
  return AppDataSource.getRepository(VendorNdaSubmission).findOne({
    where: { vendorId, decision: "pending" },
    order: { createdAt: "DESC" },
  });
}