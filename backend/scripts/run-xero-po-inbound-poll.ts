/**
 * Run one Xero inbound PO poll.
 *
 * Incremental (default — only changes since last watermark):
 *   npx ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/run-xero-po-inbound-poll.ts
 *
 * Full backfill (ALL purchase orders, all pages — ignores watermark):
 *   npx ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/run-xero-po-inbound-poll.ts --full
 */
import "../src/config/loadEnv";
import dotenv from "dotenv";
dotenv.config();

import { AppDataSource } from "../src/config/data-source";
import { runXeroPoInboundPoll } from "../src/cron/xeroPoInboundPoll.cron";

async function main() {
  const full = process.argv.includes("--full");
  console.log(`🚀 Running Xero PO inbound poll (${full ? "FULL backfill" : "incremental"})...`);

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log("✔ Database connection initialized.");
  }

  const result = await runXeroPoInboundPoll({ full });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok || result.skipped ? 0 : 1);
}

main().catch((err) => {
  console.error("✖ Xero PO inbound poll failed:", err);
  process.exit(1);
});
