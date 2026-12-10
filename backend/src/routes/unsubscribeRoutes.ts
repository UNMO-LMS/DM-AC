import { Router, Request, Response } from "express";
import {
  verifyUnsubscribeToken,
  unsubscribeEmail,
  resubscribeEmail,
} from "../services/unsubscribe.service";

const router = Router();

const TOPIC_LABELS: Record<string, string> = {
  new_task: "New Task notifications",
  daily_admin_brief: "Daily Admin Brief",
  weekly_overview: "Weekly Overview Report",
  weekly_team_hours: "Weekly Team Hours report",
  weekly_attendance_email: "Weekly Time & Attendance Report",
};

type PageMode = "confirm-unsubscribe" | "confirm-resubscribe" | "unsubscribed" | "resubscribed";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function topicLabel(topic: string): string {
  return TOPIC_LABELS[topic] || topic;
}

function readField(req: Request, key: string): string {
  const body = req.body as Record<string, unknown> | undefined;
  const fromBody = body && typeof body === "object" ? body[key] : undefined;
  const fromQuery = req.query[key];
  const raw = fromBody !== undefined && fromBody !== null && String(fromBody).trim() !== ""
    ? fromBody
    : fromQuery;
  return String(raw ?? "").trim();
}

function readVerifiedRequest(
  req: Request
): { ok: true; email: string; topic: string; token: string } | { ok: false; status: number; message: string } {
  const email = readField(req, "email");
  const topic = readField(req, "topic") || "weekly_attendance_email";
  const token = readField(req, "token");

  if (!email) {
    return { ok: false, status: 400, message: "Invalid request: Email parameter is required." };
  }
  if (!token || !verifyUnsubscribeToken(email, token, topic)) {
    return { ok: false, status: 403, message: "Invalid or expired unsubscribe link." };
  }
  return { ok: true, email, topic, token };
}

function renderActionPage(
  mode: PageMode,
  email: string,
  topic: string,
  token: string
): string {
  const label = topicLabel(topic);
  const safeEmail = escapeHtml(email);
  const safeLabel = escapeHtml(label);
  const safeTopic = escapeHtml(topic);
  const safeToken = escapeHtml(token);

  const confirming = mode === "confirm-unsubscribe" || mode === "confirm-resubscribe";
  const unsubscribed = mode === "confirm-resubscribe" || mode === "unsubscribed";
  const actionPath = mode === "confirm-unsubscribe" || mode === "resubscribed"
    ? "/api/unsubscribe"
    : "/api/unsubscribe/resubscribe";

  const title =
    mode === "confirm-unsubscribe"
      ? "Confirm unsubscribe"
      : mode === "confirm-resubscribe"
        ? "Confirm resubscribe"
        : mode === "unsubscribed"
          ? "Unsubscribed Successfully"
          : "Resubscribed Successfully";

  const message = confirming
    ? mode === "confirm-unsubscribe"
      ? `Unsubscribe <span class="email-highlight">${safeEmail}</span> from ${safeLabel} emails?`
      : `Resubscribe <span class="email-highlight">${safeEmail}</span> to ${safeLabel} emails?`
    : mode === "unsubscribed"
      ? `You have unsubscribed <span class="email-highlight">${safeEmail}</span> from ${safeLabel} emails.`
      : `You have resubscribed <span class="email-highlight">${safeEmail}</span> to ${safeLabel} emails.`;

  const buttonText = unsubscribed ? `Resubscribe to ${label}` : `Unsubscribe from ${label}`;
  const safeButton = escapeHtml(buttonText);
  const safeTitle = escapeHtml(title);
  const statusBadgeColor = unsubscribed && !confirming ? "#A00000" : confirming ? "#374151" : "#10B981";
  const badgeText = confirming ? "CONFIRM" : unsubscribed ? "UNSUBSCRIBED" : "SUBSCRIBED";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle} — Strategic Innovations</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f4f5f8;
      font-family: 'Inter', Helvetica, Arial, sans-serif;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      color: #1f2937;
    }
    .card {
      background: #ffffff;
      width: 100%;
      max-width: 520px;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(0,0,0,0.08);
      border: 1px solid #e5e7eb;
      margin: 20px;
    }
    .header {
      background-color: #0b0c10;
      padding: 24px 32px;
      text-align: center;
    }
    .header img {
      height: 36px;
      margin: 0 auto;
      display: block;
    }
    .body-content {
      padding: 36px 32px 32px 32px;
      text-align: center;
    }
    .status-badge {
      display: inline-block;
      padding: 6px 14px;
      border-radius: 20px;
      background-color: ${statusBadgeColor};
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      margin-bottom: 16px;
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      color: #111827;
      margin: 0 0 12px 0;
    }
    p {
      font-size: 15px;
      color: #4b5563;
      line-height: 1.5;
      margin: 0 0 24px 0;
    }
    .email-highlight {
      font-weight: 600;
      color: #111827;
    }
    form {
      margin: 0;
    }
    .btn {
      display: inline-block;
      padding: 12px 28px;
      background-color: #000000;
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      font-family: inherit;
      border: none;
      border-radius: 8px;
      text-decoration: none;
      cursor: pointer;
      transition: background-color 0.2s ease;
    }
    .btn:hover {
      background-color: #374151;
    }
    .footer {
      padding: 16px 32px;
      background-color: #f9fafb;
      border-top: 1px solid #f3f4f6;
      text-align: center;
      font-size: 12px;
      color: #9ca3af;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <img src="https://strategic-innovations.co.uk/wp-content/uploads/2022/01/logo.png" alt="Strategic Innovations" onError="this.style.display='none'" />
      <div style="color: #ffffff; font-family: Oswald, sans-serif; font-size: 18px; font-weight: 700; letter-spacing: 1px; margin-top: 8px;">STRATEGIC INNOVATIONS</div>
    </div>
    <div class="body-content">
      <div class="status-badge">${badgeText}</div>
      <h1>${safeTitle}</h1>
      <p>${message}</p>
      <form method="POST" action="${actionPath}">
        <input type="hidden" name="email" value="${safeEmail}" />
        <input type="hidden" name="topic" value="${safeTopic}" />
        <input type="hidden" name="token" value="${safeToken}" />
        <button type="submit" class="btn">${safeButton}</button>
      </form>
    </div>
    <div class="footer">
      Strategic Innovations &copy; ${new Date().getFullYear()} &bull; Email Preferences
    </div>
  </div>
</body>
</html>`;
}

function sendHtml(res: Response, status: number, html: string): void {
  res.setHeader("Content-Type", "text/html");
  res.status(status).send(html);
}

// GET /api/unsubscribe — confirm only; does not write
router.get("/unsubscribe", (req: Request, res: Response): void => {
  const parsed = readVerifiedRequest(req);
  if (parsed.ok === false) {
    res.status(parsed.status).send(parsed.message);
    return;
  }
  sendHtml(res, 200, renderActionPage("confirm-unsubscribe", parsed.email, parsed.topic, parsed.token));
});

// POST /api/unsubscribe — verify, then unsubscribe
router.post("/unsubscribe", async (req: Request, res: Response): Promise<void> => {
  const parsed = readVerifiedRequest(req);
  if (parsed.ok === false) {
    res.status(parsed.status).send(parsed.message);
    return;
  }
  await unsubscribeEmail(parsed.email, parsed.topic, parsed.token);
  // List-backed types: disable on recipient list (audited); keep email_unsubscribes row for rollback
  try {
    const { disableListRecipientFromUnsubscribe } = await import("../services/emailPolicy.service");
    await disableListRecipientFromUnsubscribe(parsed.topic, parsed.email);
  } catch (err) {
    console.warn("[Unsubscribe] list disable failed:", err);
  }
  sendHtml(res, 200, renderActionPage("unsubscribed", parsed.email, parsed.topic, parsed.token));
});

// GET /api/unsubscribe/resubscribe — confirm only; does not write
router.get("/unsubscribe/resubscribe", (req: Request, res: Response): void => {
  const parsed = readVerifiedRequest(req);
  if (parsed.ok === false) {
    res.status(parsed.status).send(parsed.message);
    return;
  }
  sendHtml(res, 200, renderActionPage("confirm-resubscribe", parsed.email, parsed.topic, parsed.token));
});

// POST /api/unsubscribe/resubscribe — verify, then resubscribe
router.post("/unsubscribe/resubscribe", async (req: Request, res: Response): Promise<void> => {
  const parsed = readVerifiedRequest(req);
  if (parsed.ok === false) {
    res.status(parsed.status).send(parsed.message);
    return;
  }
  await resubscribeEmail(parsed.email, parsed.topic);
  try {
    const { legacyTopicToTypeKey } = await import("../config/emailTypeRegistry");
    const { setRecipientEnabled } = await import("../services/emailPolicy.service");
    const typeKey = legacyTopicToTypeKey(parsed.topic);
    if (typeKey) await setRecipientEnabled(typeKey, parsed.email, true, null, "to");
  } catch (err) {
    console.warn("[Unsubscribe] list re-enable failed:", err);
  }
  sendHtml(res, 200, renderActionPage("resubscribed", parsed.email, parsed.topic, parsed.token));
});

export default router;
