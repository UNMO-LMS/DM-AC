/**
 * Send a test email via Resend (or SMTP fallback).
 *
 * Usage (from backend/):
 *   npm run test:email:resend
 *   npm run test:email:resend -- you@example.com
 *
 * Env:
 *   RESEND_API_KEY=re_...
 *   MAIL_FROM / RESEND_FROM
 *   TEST_EMAIL_TO=optional-default-recipient
 */

import { loadEnv } from "../src/config/loadEnv";
import { isOutboundEmailConfigured, resolveMailFrom, sendMailSafe, usesResend } from "../src/config/mailer";

loadEnv();

async function main() {
  const to =
    process.argv[2]?.trim() ||
    (process.env.TEST_EMAIL_TO || "").trim() ||
    "hamzaparvaiz200227@gmail.com";

  const from = resolveMailFrom();

  console.log("─── Email test ───");
  console.log("Provider:", usesResend() ? "Resend API" : "SMTP fallback");
  console.log("From:    ", from);
  console.log("To:      ", to);

  if (!isOutboundEmailConfigured()) {
    console.error("\n❌ Email is not configured.");
    console.error("   Set RESEND_API_KEY + MAIL_FROM (or RESEND_FROM), or SMTP_* as fallback.");
    process.exit(1);
  }

  const ok = await sendMailSafe({
    from,
    to,
    subject: "✅ Test email — MRP System",
    html: `
      <div style="font-family: Nunito, Arial, sans-serif; color: #221c35; line-height: 1.6; max-width: 560px;">
        <h2 style="color: #bf0b1b; margin: 0 0 12px;">Email test successful</h2>
        <p style="margin: 0 0 12px;">
          If you received this message, outbound email from the MRP system is working.
        </p>
        <p style="margin: 0; font-size: 13px; color: #6b7280;">
          Sent via <strong>${usesResend() ? "Resend" : "SMTP"}</strong> from ${from}.
        </p>
      </div>
    `,
    text: "Resend/SMTP test email from MRP system.",
  });

  if (ok) {
    console.log("\n✅ Test email sent. Check the inbox for:", to);
    process.exit(0);
  }

  console.error("\n❌ Test email failed. Check server logs above for Resend/SMTP errors.");
  process.exit(1);
}

main().catch((err) => {
  console.error("❌ Unexpected error:", err);
  process.exit(1);
});
