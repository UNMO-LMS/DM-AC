import { sendMailSafe } from "../config/mailer";

/** Dev-only SMTP smoke test — uses the same ENV transport as production mail. */
async function testMail() {
  const ok = await sendMailSafe(
    {
      to: process.env.SMTP_USER || "enquiries@strategic-innovations.co.uk",
      subject: "✅ Test Email from MRP System",
      text: "This is a test email sent via the ENV SMTP configuration.",
    },
    "unclassified"
  );
  console.log(ok ? "✅ Email sent via sendMailSafe / ENV SMTP" : "ℹ Email skipped or failed (check SMTP_* / EMAILS_ENABLED)");
}

testMail();
