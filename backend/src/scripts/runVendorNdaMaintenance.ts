import "reflect-metadata";
import "../config/loadEnv";
import { AppDataSource } from "../config/data-source";
import { isVendorNdaRequiredEnabled } from "../config/vendorNdaFlags";
import { runVendorNdaDailyMaintenance } from "../services/vendorNdaMaintenance.service";

async function main() {
  const rawNow = (
    process.env.VENDOR_NDA_MAINTENANCE_NOW ||
    process.argv[2] ||
    ""
  ).trim();
  const now = rawNow ? new Date(rawNow) : new Date();
  if (Number.isNaN(now.getTime())) {
    console.error("Invalid date. Use VENDOR_NDA_MAINTENANCE_NOW=2026-01-15T12:00:00Z or pass ISO as argv[2].");
    process.exit(1);
  }

  if (!isVendorNdaRequiredEnabled()) {
    console.error("VENDOR_NDA_REQUIRED is OFF — enable it to run maintenance.");
    process.exit(1);
  }

  await AppDataSource.initialize();
  const result = await runVendorNdaDailyMaintenance(now);
  console.log(JSON.stringify({ ok: true, now: now.toISOString(), ...result }, null, 2));
  await AppDataSource.destroy();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});