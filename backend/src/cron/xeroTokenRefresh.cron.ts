import { isXeroEnabled } from "../config/xeroFlags";
import { refreshAllLiveXeroTokens } from "../services/xeroSync.service";

const cron = require("node-cron");

/**
 * Proactive Xero OAuth refresh.
 *
 * Xero access tokens expire in ~30 minutes and refresh tokens are single-use.
 * Refreshing on a schedule (default every 20 minutes) rotates and persists the
 * new refresh token before reactive API calls race each other.
 *
 * Override schedule with XERO_TOKEN_REFRESH_CRON (node-cron expression).
 */
export async function runXeroTokenRefresh() {
  if (!isXeroEnabled()) {
    console.log("ℹ Xero token refresh skipped (XERO_INTEGRATION_ENABLED)");
    return { ok: true, skipped: true as const, reason: "disabled" };
  }

  const result = await refreshAllLiveXeroTokens();
  console.log(
    `[XeroAuth] proactive refresh refreshed=${result.refreshed} failed=${result.failed} skipped=${result.skipped} ok=${result.ok}`
  );
  return result;
}

export function startXeroTokenRefreshCron() {
  const schedule = (process.env.XERO_TOKEN_REFRESH_CRON || "*/20 * * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runXeroTokenRefresh();
      } catch (error) {
        console.error("[XeroAuth] proactive refresh cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log(`✔ Xero token refresh cron started (${schedule})`);
}
