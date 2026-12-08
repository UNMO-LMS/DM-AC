import { sendSystemNoticeEmail, escapeHtml } from "./systemEmailService";
import { resolveListRecipients, writeEmailLog } from "./emailPolicy.service";
import type { NewTaskCreatedData } from "./emailTemplateService";

export type DirectorSummaryDetail = { label: string; value: string | number | null | undefined };

export type DirectorSummaryInput = {
  module: string;
  action: string;
  title: string;
  details?: DirectorSummaryDetail[];
};

function formatDetailValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const s = String(value).trim();
  return s || "—";
}

function buildBodyHtml(input: DirectorSummaryInput): string {
  const rows = (input.details || [])
    .filter((d) => d.label && formatDetailValue(d.value) !== "—")
    .map(
      (d) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;font-weight:500;width:35%;vertical-align:top;background:#f8fafc;">${escapeHtml(d.label)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:13px;font-weight:600;vertical-align:top;background:#ffffff;">${escapeHtml(formatDetailValue(d.value))}</td>
      </tr>`
    )
    .join("");

  return `
    <p style="margin:0 0 14px;color:#334155;font-size:14px;line-height:1.5;">A <strong>${escapeHtml(input.module)}</strong> activity requires executive attention.</p>
    <p style="margin:0 0 20px;color:#0f172a;font-size:14px;line-height:1.5;"><strong>Action:</strong> <span style="display:inline-block;padding:3px 10px;background:#f1f5f9;border-radius:6px;color:#0f172a;font-weight:600;font-size:13px;">${escapeHtml(input.action)}</span></p>
    ${
      rows
        ? `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden;margin-bottom:20px;">${rows}</table>`
        : ""
    }
    <p style="margin:20px 0 0;color:#94a3b8;font-size:12px;border-top:1px solid #f1f5f9;padding-top:14px;">This is an AmpraCore director summary. Customer and vendor notification emails are dispatched separately.</p>
  `;
}

export async function sendDirectorSummary(input: DirectorSummaryInput): Promise<void> {
  try {
    const resolved = await resolveListRecipients("director_summary");
    const recipients = resolved.to;
    if (!recipients.length) {
      console.log("[DirectorSummary] no_recipients — skipped.");
      await writeEmailLog({
        typeKey: "director_summary",
        to: [],
        status: "skipped",
        skipReason: "no_recipients",
        subject: `Director summary – ${input.module} ${input.action} – ${input.title}`,
      });
      return;
    }

    const subject = `Director summary – ${input.module} ${input.action} – ${input.title}`;
    const title = `${input.module} ${input.action}`;
    const subtitle = `A ${input.module} activity requires executive attention (${input.action}).`;
    const details = (input.details || [])
      .filter((d) => d.label && formatDetailValue(d.value) !== "—")
      .map((d) => ({
        label: d.label,
        value: formatDetailValue(d.value),
        isStatus: String(d.label).toLowerCase().includes("status"),
        isLink: String(d.value).includes("@"),
      }));

    console.log(`[DirectorSummary] Sending "${subject}" to ${recipients.length} director(s).`);

    await Promise.allSettled(
      recipients.map((to) =>
        sendSystemNoticeEmail({
          to,
          subject,
          mainTitle: "DIRECTOR SUMMARY",
          title,
          greeting: "Dear Director,",
          subtitle,
          details,
          typeKey: "director_summary",
        })
      )
    );
  } catch (err) {
    console.error("[DirectorSummary] failed:", err);
  }
}

/** Fire-and-forget so Save / Send is not blocked by SMTP. */
export function scheduleDirectorSummary(input: DirectorSummaryInput): void {
  void sendDirectorSummary(input).catch((err) => {
    console.error("[DirectorSummary] background send failed:", err);
  });
}

export function formatGbp(n: number | string | null | undefined): string {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return "—";
  return `£${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Create-flow summary from the existing New Task payload. */
export function scheduleDirectorSummaryFromNewTask(data: NewTaskCreatedData): void {
  const details: DirectorSummaryDetail[] = [
    { label: "Title", value: data.taskTitle },
    { label: "Priority", value: data.priority },
    { label: "Department", value: data.department },
    { label: "Created by", value: data.createdBy },
    { label: "Assigned to", value: data.assignedTo },
    { label: "Due date", value: data.dueDate },
    { label: "Status", value: data.status },
    { label: "Description", value: data.description },
  ];
  for (const ref of data.relatedReferences || []) {
    details.push({ label: ref.type, value: ref.label });
  }
  scheduleDirectorSummary({
    module: data.department || "Task",
    action: "Created",
    title: data.taskTitle,
    details,
  });
}
