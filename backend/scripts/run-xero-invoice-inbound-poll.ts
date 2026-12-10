/**
 * Run one Xero inbound invoice → sales-order poll.
 *
 * Incremental:
 *   npx ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/run-xero-invoice-inbound-poll.ts
 *
 * Full backfill (ALL ACCREC invoices):
 *   npx ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/run-xero-invoice-inbound-poll.ts --full
 */
import "../src/config/loadEnv";
import dotenv from "dotenv";
dotenv.config();

import { AppDataSource } from "../src/config/data-source";
import { runXeroInvoiceInboundPoll } from "../src/cron/xeroInvoiceInboundPoll.cron";

async function main() {
  const full = process.argv.includes("--full");
  console.log(`🚀 Running Xero invoice inbound poll (${full ? "FULL backfill" : "incremental"})...`);

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log("✔ Database connection initialized.");
  }

  const result = await runXeroInvoiceInboundPoll({ full });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok || result.skipped ? 0 : 1);
}

main().catch((err) => {
  console.error("✖ Xero invoice inbound poll failed:", err);
  process.exit(1);
});
