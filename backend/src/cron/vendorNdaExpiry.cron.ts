const cron = require("node-cron");
import { isVendorNdaRequiredEnabled } from "../config/vendorNdaFlags";
import { runVendorNdaDailyMaintenance } from "../services/vendorNdaMaintenance.service";

export function startVendorNdaExpiryCron() {
  if (!isVendorNdaRequiredEnabled()) {
    return;
  }

  const schedule = (process.env.VENDOR_NDA_EXPIRY_CRON || "0 6 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runVendorNdaDailyMaintenance(new Date());
      } catch (error) {
        console.error("[VendorNdaExpiry] cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );

  console.log(
    `✔ Vendor NDA expiry/reminder cron started (${schedule}, Europe/London, VENDOR_NDA_REQUIRED=ON)`
  );
}