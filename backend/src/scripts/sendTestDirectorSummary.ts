import { sendMailSafe, resolveMailFrom } from "../config/mailer";
import { EmailTemplateService } from "../services/emailTemplateService";

async function main() {
  console.log("🚀 Starting test Director Summary email send to tabinnoor2@gmail.com...");
  
  try {
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "DIRECTOR SUMMARY",
      title: "Customer Feedback Email Dispatched",
      greeting: "Hello Director,",
      subtitle: "A customer feedback survey has been automatically emailed following order completion.",
      bodyHtml: "",
      details: [
        { label: "Sales Order", value: "SO-79869" },
        { label: "Customer Name", value: "Muhammad Tabin Noor" },
        { label: "Customer Email", value: "tabinnoor2@gmail.com" },
        { label: "Dispatched Date", value: new Date().toLocaleString("en-GB") },
        { label: "Status", value: "Completed & Feedback Requested", isStatus: true },
      ],
    });

    console.log(`📎 Generated ${attachments.length} inline image attachments.`);

    const ok = await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: "tabinnoor2@gmail.com",
        subject: "[Director Summary] Feedback Survey Emailed for Order SO-79869 (With Assets)",
        html,
        attachments,
      },
      "director_summary"
    );

    if (ok) {
      console.log("✅ Test Director Summary Email with embedded image assets successfully sent to tabinnoor2@gmail.com!");
    } else {
      console.error("❌ Failed to send test email. Check SMTP settings / EMAILS_ENABLED in .env.");
    }
  } catch (err) {
    console.error("❌ Error sending test email:", err);
  }
}

main();
