export type FeedbackPayload = {
    name?: string;
    email?: string;
    position?: string;
    company?: string;
    comments?: string;
    ratings?: Record<string, string | number | null | undefined>;
};

const ratingLabels: Record<string, string> = {
    "1": "Poor",
    "2": "Below Average",
    "3": "Average",
    "4": "Above Average",
    "5": "Good",
    "6": "Exceptional",
};

function formatRatingValue(value: string | number | null | undefined) {
    if (value === null || value === undefined || value === "") {
        return "(not provided)";
    }

    const stringValue = String(value).trim();
    return ratingLabels[stringValue] ?? stringValue;
}

export function buildFeedbackMailBody(payload: FeedbackPayload & { orderId: number }) {
    const ratingRows = Object.entries(payload.ratings || {})
        .map(([key, value]) => `\n${key}: ${formatRatingValue(value)}`)
        .join("");

    return `New sales order feedback received:\n\nOrder ID: ${payload.orderId}\nName: ${payload.name || "(not provided)"}\nEmail: ${payload.email || "(not provided)"}\nPosition: ${payload.position || "(not provided)"}\nCompany: ${payload.company || "(not provided)"}\n\nRatings:${ratingRows}\n\nComments:\n${payload.comments || "(none)"}`;
}

export function buildFeedbackEmailHtml(payload: FeedbackPayload & { orderId: number }) {
    const ratingRows = Object.entries(payload.ratings || {})
        .map(([key, value]) => `<div style="margin: 6px 0; color:#1f2937;"><strong style="display:inline-block; min-width:150px; color:#111827;">${key}:</strong> ${formatRatingValue(value)}</div>`)
        .join("");

    return `
    <div style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:700px;margin:0 auto;padding:24px 12px;">
        <div style="background:#fff;border-radius:24px;overflow:hidden;box-shadow:0 16px 48px rgba(17,24,39,0.08);border:1px solid #e5e7eb;">
          <div style="background:#d91f26;padding:24px 30px;color:#fff;">
            <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;opacity:0.9;">Sales Order Feedback</div>
            <div style="font-size:30px;line-height:1.2;font-weight:700;margin-top:10px;">Order ${payload.orderId}</div>
          </div>
          <div style="padding:28px 30px 30px;color:#1f2937;">
            <div style="font-size:22px;font-weight:700;margin-bottom:18px;">New sales order feedback received</div>
            <div style="display:grid;gap:10px;line-height:1.6;">
              <div><strong>Order ID:</strong> ${payload.orderId}</div>
              <div><strong>Name:</strong> ${payload.name || "(not provided)"}</div>
              <div><strong>Email:</strong> ${payload.email || "(not provided)"}</div>
              <div><strong>Position:</strong> ${payload.position || "(not provided)"}</div>
              <div><strong>Company:</strong> ${payload.company || "(not provided)"}</div>
            </div>

            <div style="margin-top:24px;">
              <div style="font-size:16px;font-weight:700;margin-bottom:10px;color:#111827;">Ratings</div>
              ${ratingRows || '<div style="color:#6b7280;">(none)</div>'}
            </div>

            <div style="margin-top:24px;">
              <div style="font-size:16px;font-weight:700;margin-bottom:10px;color:#111827;">Comments</div>
              <div style="padding:14px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#f8fafc;color:#374151;white-space:pre-wrap;">${payload.comments || "(none)"}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function handleFeedbackSubmission(
    orderId: number,
    payload: FeedbackPayload,
    deps: {
        saveSubmission: (submission: any) => Promise<void>;
        sendMail: (body: string, htmlBody?: string) => Promise<boolean>;
    }
) {
    const submission = {
        orderId,
        submittedAt: new Date().toISOString(),
        payload,
    };

    await deps.saveSubmission(submission);

    const feedbackData = {
        orderId,
        name: payload.name,
        email: payload.email,
        position: payload.position,
        company: payload.company,
        comments: payload.comments,
        ratings: payload.ratings,
    };

    const mailBody = buildFeedbackMailBody(feedbackData);
    const htmlBody = buildFeedbackEmailHtml(feedbackData);

    let emailSent = false;
    try {
        emailSent = await deps.sendMail(mailBody, htmlBody);
    } catch (error) {
        console.warn("Feedback email dispatch failed, but submission was saved:", error);
    }

    return {
        ok: true,
        message: "Feedback submitted successfully",
        emailSent,
    };
}
