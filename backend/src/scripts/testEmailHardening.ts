import { loadEnv } from "../config/loadEnv";
loadEnv();

import { AppDataSource } from "../config/data-source";
import { isOutboundEmailConfigured, sendMailSafe, getLastMailError } from "../config/mailer";

const TEST_RECIPIENT = "tabinnoor2@gmail.com";

async function main() {
  console.log("=== Live Email Hardening Verification ===");
  console.log("Target recipient:", TEST_RECIPIENT);

  if (!isOutboundEmailConfigured()) {
    console.error(
      "ABORTED: No outbound mail transport configured in .env (set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY)."
    );
    process.exitCode = 1;
    return;
  }

  let dbConnected = false;
  try {
    await AppDataSource.initialize();
    dbConnected = true;
    console.log("DB initialized:", AppDataSource.options.database);
  } catch (err: any) {
    console.warn("DB unavailable (dedupe/policy DB checks will fail closed for digests):", err?.message || err);
  }

  try {
    // 1. Send initial event email (should succeed)
    const runTag = new Date().toISOString();
    const ok1 = await sendMailSafe(
      {
        to: TEST_RECIPIENT,
        subject: `[MRP Test 1] Event Email & Cooldown Check (${runTag})`,
        html: `<p>Live verification test #1 sent to <b>${TEST_RECIPIENT}</b> at ${runTag}.</p>`,
      },
      "quotation"
    );
    console.log("Test 1 (initial event send):", ok1 ? "SENT" : `SKIPPED/FAILED (${getLastMailError()})`);

    // 2. Immediately send identical event email (should be suppressed by 1-minute cooldown if DB is connected)
    const ok2 = await sendMailSafe(
      {
        to: TEST_RECIPIENT,
        subject: `[MRP Test 1] Event Email & Cooldown Check (${runTag})`,
        html: `<p>Live verification test #1 sent to <b>${TEST_RECIPIENT}</b> at ${runTag}.</p>`,
      },
      "quotation"
    );
    console.log(
      "Test 2 (duplicate within 1-min cooldown):",
      ok2 ? "SENT (unexpected if DB connected)" : `SUPPRESSED (${getLastMailError()})`
    );

    // 3. Explicit allowDuplicate: true (should send)
    const ok3 = await sendMailSafe(
      {
        to: TEST_RECIPIENT,
        subject: `[MRP Test 3] Manual Resend / Test Send (${runTag})`,
        html: `<p>Live verification test #3 (allowDuplicate: true) sent at ${runTag}.</p>`,
        allowDuplicate: true,
      },
      "auth_user"
    );
    console.log("Test 3 (allowDuplicate resend):", ok3 ? "SENT" : `SKIPPED/FAILED (${getLastMailError()})`);
  } finally {
    if (dbConnected && AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void main();
