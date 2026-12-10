import crypto from "crypto";

export interface XeroWebhookEvent {
  resourceUrl?: string;
  resourceId: string;
  eventDateUtc?: string;
  eventType: string;
  eventCategory: string;
  tenantId: string;
  tenantType?: string;
}

/**
 * Verify Xero webhook signature.
 * x-xero-signature = base64(HMAC-SHA256(rawBody, webhookKey)).
 * Set SKIP_XERO_WEBHOOK_VERIFY=true to bypass (DEBUG ONLY).
 */
export function verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  if (process.env.SKIP_XERO_WEBHOOK_VERIFY === "true") {
    console.warn("[Xero] Signature verification SKIPPED (SKIP_XERO_WEBHOOK_VERIFY=true)");
    return true;
  }
  const webhookKey = (process.env.XERO_WEBHOOK_KEY || "").trim();
  if (!webhookKey || !signatureHeader) return false;

  let receivedSig: Buffer;
  try {
    receivedSig = Buffer.from(signatureHeader, "base64");
  } catch {
    return false;
  }

  const hmac = crypto.createHmac("sha256", webhookKey);
  hmac.update(rawBody);
  const expectedSig = hmac.digest();

  if (receivedSig.length !== expectedSig.length) return false;
  const ok = crypto.timingSafeEqual(receivedSig, expectedSig);
  if (ok) console.log("[Xero] Signature verified");
  return ok;
}

export function parseWebhookPayload(body: Buffer): XeroWebhookEvent[] {
  const payload = JSON.parse(body.toString("utf8")) as { events?: XeroWebhookEvent[] };
  const list = payload?.events;
  if (!Array.isArray(list)) return [];
  return list.filter((e) => e?.resourceId && e?.tenantId && e?.eventCategory);
}
