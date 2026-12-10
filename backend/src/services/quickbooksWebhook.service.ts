import crypto from "crypto";

export interface QuickBooksWebhookEntity {
  name: string;
  id: string;
  operation: "Create" | "Update" | "Merge" | "Delete" | "Void";
}

export interface QuickBooksWebhookEvent {
  realmId: string;
  entities: QuickBooksWebhookEntity[];
}

/**
 * Verify Intuit webhook signature.
 * Intuit sends intuit-signature = base64(HMAC-SHA256(payload, signing_key)).
 * Tries: (1) raw body + client secret, (2) raw body + verifier token, (3) canonical JSON + both keys.
 * Set SKIP_QB_WEBHOOK_VERIFY=true to bypass (DEBUG ONLY - remove in production).
 */
export function verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  if (process.env.SKIP_QB_WEBHOOK_VERIFY === "true") {
    console.warn("[QuickBooks] Signature verification SKIPPED (SKIP_QB_WEBHOOK_VERIFY=true)");
    return true;
  }
  if (!signatureHeader) return false;
  const verifier = (process.env.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN || "").trim();
  const clientSecret = (process.env.QUICKBOOKS_CLIENT_SECRET || "").trim();
  const signingKeys = [clientSecret, verifier].filter((key) => key.length > 0);
  if (signingKeys.length === 0) return false;
  let receivedSig: Buffer;
  try {
    receivedSig = Buffer.from(signatureHeader, "base64");
  } catch {
    return false;
  }

  const tryVerify = (payload: Buffer | string, label: string): boolean => {
    const ok = signingKeys.some((signingKey) => {
      const hmac = crypto.createHmac("sha256", signingKey);
      hmac.update(payload);
      const expectedSig = hmac.digest();
      if (receivedSig.length !== expectedSig.length) return false;
      return crypto.timingSafeEqual(receivedSig, expectedSig);
    });
    if (ok) console.log("[QuickBooks] Signature verified via", label);
    return ok;
  };

  if (tryVerify(rawBody, "raw body")) return true;
  try {
    const canonical = JSON.stringify(JSON.parse(rawBody.toString("utf8")));
    if (tryVerify(canonical, "canonical JSON")) return true;
  } catch {
    /* ignore parse errors */
  }
  return false;
}

/**
 * Parse webhook payload into realm + entity events.
 * Format: { eventNotifications: [ { realmId, dataChangeEvent: { entities: [ { name, id, operation } ] } } ] }
 */
export function parseWebhookPayload(body: Buffer): QuickBooksWebhookEvent[] {
  const payload = JSON.parse(body.toString("utf8")) as {
    eventNotifications?: Array<{
      realmId?: string;
      dataChangeEvent?: { entities?: QuickBooksWebhookEntity[] };
    }>;
  };
  const events: QuickBooksWebhookEvent[] = [];
  const list = payload?.eventNotifications;
  if (!Array.isArray(list)) return events;
  for (const n of list) {
    const rawRealmId = n?.realmId;
    const realmId = rawRealmId != null ? String(rawRealmId) : undefined;
    const entities = n?.dataChangeEvent?.entities;
    if (realmId && Array.isArray(entities) && entities.length) {
      events.push({ realmId, entities });
    }
  }
  return events;
}
