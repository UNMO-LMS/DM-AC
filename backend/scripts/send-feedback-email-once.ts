import { loadEnv } from "../src/config/loadEnv";
import { sendMailSafe, resolveMailFrom } from "../src/config/mailer";
import { EmailTemplateService } from "../src/services/emailTemplateService";
import { feedbackFormUrl } from "../src/utils/urlHelper";

loadEnv();

async function run() {
  const to = (process.argv[2] || "tabinnoor2@gmail.com").trim();
  const salesOrderNumber = "SO-TEST-FEEDBACK";
  const feedbackUrl = feedbackFormUrl(1);
  if (!feedbackUrl) {
    console.error("No feedback URL for this server. Set APP_URL to this site only.");
    process.exit(1);
  }

  const tpl = EmailTemplateService.buildSalesOrderCompleted({
    customerName: "Tabin Noor",
    salesOrderNumber,
    feedbackUrl,
  });

  console.log(`Sending customer feedback email to: ${to}`);
  console.log(`From: ${resolveMailFrom()}`);
  console.log(`Feedback URL: ${feedbackUrl}`);

  const ok = await sendMailSafe(
    {
      from: resolveMailFrom(),
      to,
      subject: `Your Order is Completed: ${salesOrderNumber}`,
      html: tpl.html,
      attachments: tpl.attachments,
    },
    "sales_order"
  );

  console.log(ok ? "✅ DELIVERED" : "❌ FAILED");
  process.exit(ok ? 0 : 1);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
