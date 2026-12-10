import { pollInboundInvoicesFromXero } from "../services/xeroSync.service";
import { isInboundXeroInvoiceEnabled } from "../config/xeroFlags";

const cron = require("node-cron");

/**
 * Scheduled inbound Xero Invoice → Sales Order sync.
 * Prefer polling over webhooks for reliability / backfill.
 * Use scripts/run-xero-invoice-inbound-poll.ts --full for a one-shot full pull.
 */
export async function runXeroInvoiceInboundPoll(options: { full?: boolean } = {}) {
  if (!isInboundXeroInvoiceEnabled()) {
    console.log("ℹ Xero invoice inbound poll skipped (XERO_INTEGRATION_ENABLED / XERO_SYNC_INVOICE_INBOUND)");
    return { ok: true, skipped: true as const, reason: "disabled", tenants: [] };
  }

  const result = await pollInboundInvoicesFromXero(options);
  const listed = result.tenants.reduce((n, t) => n + t.listed, 0);
  const synced = result.tenants.reduce((n, t) => n + t.synced, 0);
  const errors = result.tenants.reduce((n, t) => n + t.errors, 0);
  const skipped = result.tenants.reduce((n, t) => n + t.skipped, 0);
  console.log(
    `[XeroInvoicePoll] mode=${options.full ? "full" : "incremental"} tenants=${result.tenants.length} listed=${listed} synced=${synced} skipped=${skipped} errors=${errors} ok=${result.ok}`
  );
  return result;
}

export function startXeroInvoiceInboundPollCron() {
  const schedule = (process.env.XERO_INVOICE_INBOUND_POLL_CRON || "*/30 * * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runXeroInvoiceInboundPoll();
      } catch (error) {
        console.error("[XeroInvoicePoll] cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log(`✔ Xero invoice inbound poll cron started (${schedule}, env-gated)`);
}
