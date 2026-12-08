import type { User } from "../entity/User";
import { resolveMailFrom, sendMailSafe } from "../config/mailer";
import { EmailTemplateService } from "./emailTemplateService";
import type { EmailTypeKey } from "../config/emailTypeRegistry";

function escapeHtml(value: any) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fromAddress() {
  return resolveMailFrom("AmpraCore");
}

/** Send a branded AmpraCore system notice email. */
export async function sendSystemNoticeEmail(params: {
  to: string;
  subject: string;
  title: string;
  bodyHtml?: string;
  typeKey: EmailTypeKey;
  dateLabel?: string;
  mainTitle?: string;
  greeting?: string;
  subtitle?: string;
  details?: Array<{ label: string; value: string; isStatus?: boolean; isPriority?: boolean; isLink?: boolean }>;
}): Promise<boolean> {
  const { html, attachments } = EmailTemplateService.buildSystemNotice({
    title: params.title,
    dateLabel: params.dateLabel,
    bodyHtml: params.bodyHtml || "",
    mainTitle: params.mainTitle,
    greeting: params.greeting,
    subtitle: params.subtitle,
    details: params.details,
    recipientEmail: params.to,
  });
  return sendMailSafe(
    {
      from: fromAddress(),
      to: params.to,
      subject: params.subject,
      html,
      attachments,
    },
    params.typeKey
  );
}

export async function sendLoginLogoutEmail(
  user: Pick<User, "email" | "fullName">,
  action: "login" | "logout",
  meta?: { method?: string }
): Promise<void> {
  if (!user?.email) return;
  const when = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const method = meta?.method ? ` (${escapeHtml(meta.method)})` : "";
  const title = action === "login" ? "Login notification" : "Logout notification";
  const verb = action === "login" ? "signed in to" : "signed out of";
  const bodyHtml = `
    <p style="margin:0 0 12px;">Hello ${escapeHtml(user.fullName || "User")},</p>
    <p style="margin:0 0 12px;">You ${verb} the AmpraCore MRP System${method}.</p>
    <p style="margin:0 0 12px;"><strong>Time:</strong> ${escapeHtml(when)}</p>
    <p style="margin:0;color:#666;font-size:13px;">If this was not you, reset your password and contact an administrator.</p>
  `;
  await sendSystemNoticeEmail({
    to: user.email,
    subject: `${title} - AmpraCore`,
    title,
    mainTitle: "SECURITY NOTICE",
    greeting: `Hello ${user.fullName || "User"},`,
    subtitle: "Account sign-in security notification.",
    bodyHtml,
    typeKey: "login_logout",
  });
}

export { escapeHtml };
