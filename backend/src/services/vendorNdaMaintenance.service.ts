import { IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import {
  isVendorNdaRequiredEnabled,
  vendorNdaReminderDays,
} from "../config/vendorNdaFlags";
import { sendMailSafe } from "../config/mailer";
import { VENDOR_NDA_STATUS } from "../constants/vendorNdaStatus";
import { Vendor } from "../entity/Vendor";
import { VendorNdaRequest } from "../entity/VendorNdaRequest";
import { VendorNdaSubmission } from "../entity/VendorNdaSubmission";
import { VendorNdaEvent } from "../entity/VendorNdaEvent";
import {
  generateVendorNdaRawToken,
  hashVendorNdaToken,
} from "./vendorNdaToken.service";
import { isEmailTypeEnabled, writeEmailLog } from "./emailPolicy.service";

export type VendorNdaMaintenanceResult = {
  expiredRequests: number;
  vendorsMarkedExpired: number;
  remindersSent: number;
  skipped: number;
};

function publicAppBase(): string {
  return (
    process.env.PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:4000"
  ).replace(/\/$/, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function logNdaEvent(params: {
  vendorId: number;
  eventType: string;
  requestId?: string | null;
  meta?: Record<string, unknown>;
}) {
  const repo = AppDataSource.getRepository(VendorNdaEvent);
  await repo.save(
    repo.create({
      vendorId: params.vendorId,
      eventType: params.eventType,
      requestId: params.requestId ?? null,
      submissionId: null,
      actorUserId: null,
      metaJson: params.meta ?? null,
    })
  );
}

async function hasSubmissionForRequest(requestId: string): Promise<boolean> {
  const n = await AppDataSource.getRepository(VendorNdaSubmission).count({
    where: { requestId },
  });
  return n > 0;
}

/**
 * Daily expiry + one-shot reminder job. Idempotent: safe to run multiple times per day.
 * Optional `now` for scripts/tests (env VENDOR_NDA_MAINTENANCE_NOW also honoured by script).
 */
export async function runVendorNdaDailyMaintenance(
  now: Date = new Date()
): Promise<VendorNdaMaintenanceResult> {
  if (!isVendorNdaRequiredEnabled()) {
    return { expiredRequests: 0, vendorsMarkedExpired: 0, remindersSent: 0, skipped: 0 };
  }

  const result: VendorNdaMaintenanceResult = {
    expiredRequests: 0,
    vendorsMarkedExpired: 0,
    remindersSent: 0,
    skipped: 0,
  };

  const reqRepo = AppDataSource.getRepository(VendorNdaRequest);
  const vendorRepo = AppDataSource.getRepository(Vendor);

  const openRequests = await reqRepo.find({
    where: { consumedAt: IsNull() },
  });

  for (const request of openRequests) {
    const vendor = await vendorRepo.findOne({ where: { id: request.vendorId } });
    if (!vendor || vendor.ndaGrandfathered) {
      result.skipped += 1;
      continue;
    }

    const status = String(vendor.ndaStatus || "").toLowerCase();
    if (
      status === VENDOR_NDA_STATUS.APPROVED ||
      status === VENDOR_NDA_STATUS.REJECTED ||
      status === VENDOR_NDA_STATUS.NDA_SUBMITTED
    ) {
      result.skipped += 1;
      continue;
    }

    if (await hasSubmissionForRequest(request.id)) {
      result.skipped += 1;
      continue;
    }

    if (request.expiresAt <= now) {
      if (status !== VENDOR_NDA_STATUS.NDA_SENT) {
        result.skipped += 1;
        continue;
      }
      request.consumedAt = now;
      await reqRepo.save(request);
      result.expiredRequests += 1;

      await logNdaEvent({
        vendorId: vendor.id,
        requestId: request.id,
        eventType: "nda_request_expired",
        meta: { expiresAt: request.expiresAt.toISOString() },
      });

      const fresh = await vendorRepo.findOne({ where: { id: vendor.id } });
      if (
        fresh &&
        String(fresh.ndaStatus || "").toLowerCase() === VENDOR_NDA_STATUS.NDA_SENT
      ) {
        fresh.ndaStatus = VENDOR_NDA_STATUS.EXPIRED;
        await vendorRepo.save(fresh);
        result.vendorsMarkedExpired += 1;
        await logNdaEvent({
          vendorId: vendor.id,
          requestId: request.id,
          eventType: "nda_expired",
        });
      }
      continue;
    }

    if (status !== VENDOR_NDA_STATUS.NDA_SENT) {
      result.skipped += 1;
      continue;
    }

    if (request.reminderSentAt != null || request.openedAt != null) {
      result.skipped += 1;
      continue;
    }

    const reminderMs = vendorNdaReminderDays() * 24 * 60 * 60 * 1000;
    const remindAfter = new Date(request.createdAt.getTime() + reminderMs);
    if (now < remindAfter) {
      result.skipped += 1;
      continue;
    }

    const gate = await isEmailTypeEnabled("vendor_nda_reminder");
    if (!gate.enabled) {
      result.skipped += 1;
      continue;
    }

    const rawToken = generateVendorNdaRawToken();
    const newHash = hashVendorNdaToken(rawToken);
    const link = `${publicAppBase()}/app/vendor-nda/${encodeURIComponent(rawToken)}`;
    const subject = `Reminder: Supplier Assessment Form — ${vendor.vendorName}`;
    const html = `
      <p>This is a reminder to complete your <strong>Supplier Assessment Form</strong> for <strong>${escapeHtml(vendor.vendorName)}</strong>.</p>
      <p><a href="${link}">Open the secure form</a> (expires ${request.expiresAt.toLocaleDateString("en-GB")}).</p>
      <p>If you already submitted, you can ignore this email.</p>
    `;

    const sent = await sendMailSafe(
      {
        to: request.sentToEmail,
        subject,
        html,
        text: `Reminder — complete your Supplier Assessment Form: ${link}`,
      },
      "vendor_nda_reminder"
    );

    if (!sent) {
      await writeEmailLog({
        typeKey: "vendor_nda_reminder",
        to: [request.sentToEmail],
        status: "failed",
        subject,
        skipReason: "send_failed",
      });
      result.skipped += 1;
      continue;
    }

    request.tokenHash = newHash;
    request.reminderSentAt = now;
    await reqRepo.save(request);
    result.remindersSent += 1;

    await logNdaEvent({
      vendorId: vendor.id,
      requestId: request.id,
      eventType: "nda_reminder_sent",
      meta: {
        sentToEmail: request.sentToEmail,
        remindersSent: 1,
      },
    });
  }

  console.log(
    `[VendorNdaMaintenance] expiredRequests=${result.expiredRequests} vendorsMarkedExpired=${result.vendorsMarkedExpired} remindersSent=${result.remindersSent} skipped=${result.skipped} at=${now.toISOString()}`
  );

  return result;
}