import { pollInboundPurchaseOrdersFromXero } from "../services/xeroSync.service";
import { isInboundXeroPurchaseOrderEnabled } from "../config/xeroFlags";

const cron = require("node-cron");

/**
 * Scheduled inbound Xero Purchase Order sync (incremental by default).
 * Use scripts/run-xero-po-inbound-poll.ts --full for a one-shot full pull.
 */
export async function runXeroPoInboundPoll(options: { full?: boolean } = {}) {
  if (!isInboundXeroPurchaseOrderEnabled()) {
    console.log("ℹ Xero PO inbound poll skipped (XERO_INTEGRATION_ENABLED / XERO_SYNC_PO_INBOUND)");
    return { ok: true, skipped: true as const, reason: "disabled", tenants: [] };
  }

  const result = await pollInboundPurchaseOrdersFromXero(options);
  const listed = result.tenants.reduce((n, t) => n + t.listed, 0);
  const synced = result.tenants.reduce((n, t) => n + t.synced, 0);
  const errors = result.tenants.reduce((n, t) => n + t.errors, 0);
  console.log(
    `[XeroPOPoll] mode=${options.full ? "full" : "incremental"} tenants=${result.tenants.length} listed=${listed} synced=${synced} errors=${errors} ok=${result.ok}`
  );
  return result;
}

export function startXeroPoInboundPollCron() {
  const schedule = (process.env.XERO_PO_INBOUND_POLL_CRON || "*/30 * * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runXeroPoInboundPoll();
      } catch (error) {
        console.error("[XeroPOPoll] cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log(`✔ Xero PO inbound poll cron started (${schedule}, env-gated)`);
}
