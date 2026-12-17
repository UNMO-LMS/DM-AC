import { sendMailSafe, resolveMailFrom, isOutboundEmailConfigured } from "../config/mailer";
import { isEmailTypeEnabled, resolveListRecipients } from "./emailPolicy.service";
import { generateDespatchNotePDF } from "../utils/pdfGenerator";
import { buildDespatchNotePdfDataForNote } from "./despatchNotePdfData.service";

function parseNotifyRecipients(): string[] {
  const raw = String(process.env.DISPATCH_NOTE_NOTIFY_EMAIL || "").trim();
  if (!raw) return [];
  return raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.includes("@"));
}

export type DespatchRaisedEmailParams = {
  salesOrderId: number;
  salesOrderNumber: string;
  despatchNoteId: number;
  despatchNumber: string;
  invoiceNumber?: string | null;
};

export async function sendDespatchNoteRaisedEmail(params: DespatchRaisedEmailParams): Promise<void> {
  if (!isOutboundEmailConfigured()) {
    console.warn("[DespatchNoteEmail] Outbound email not configured — skip");
    return;
  }

  const gate = await isEmailTypeEnabled("despatch_note_raised");
  if (!gate.enabled) {
    console.info(`[DespatchNoteEmail] skipped (${gate.reason})`);
    return;
  }

  const resolved = await resolveListRecipients("despatch_note_raised");
  const recipients = resolved.to.length > 0 ? resolved.to : parseNotifyRecipients();
  if (!recipients.length) {
    console.info(
      "[DespatchNoteEmail] No recipients configured for despatch_note_raised — skipping DN",
      params.despatchNoteId
    );
    return;
  }

  const soLabel = params.salesOrderNumber?.trim() || `SO-${params.salesOrderId}`;
  const dnLabel = params.despatchNumber?.trim() || `DN-${params.despatchNoteId}`;
  const invLabel = params.invoiceNumber?.trim() || "(pending)";

  const subject = `Dispatch note raised – ${soLabel} (${dnLabel})`;
  const text = [
    `A dispatch note has been raised for Sales Order ${soLabel}.`,
    ``,
    `Dispatch Note ID: ${params.despatchNoteId}`,
    `Dispatch Note number: ${dnLabel}`,
    `Invoice ID: ${invLabel}`,
  ].join("\n");

  const html = `
    <p>A dispatch note has been raised for <strong>${soLabel}</strong>.</p>
    <ul>
      <li><strong>Dispatch Note ID:</strong> ${params.despatchNoteId}</li>
      <li><strong>Dispatch Note number:</strong> ${dnLabel}</li>
      <li><strong>Invoice ID:</strong> ${invLabel}</li>
    </ul>`;

  const attachments: { filename: string; content: Buffer; contentType?: string }[] = [];
  try {
    const pdfData = await buildDespatchNotePdfDataForNote(params.salesOrderId, params.despatchNoteId);
    if (pdfData) {
      const pdf = await generateDespatchNotePDF(pdfData);
      const safeName = dnLabel.replace(/[^\w.-]+/g, "_");
      attachments.push({
        filename: `DispatchNote_${safeName}.pdf`,
        content: pdf,
        contentType: "application/pdf",
      });
    }
  } catch (pdfErr) {
    console.warn("[DespatchNoteEmail] PDF attachment failed; sending email without attachment:", pdfErr);
  }

  const ok = await sendMailSafe(
    {
      from: resolveMailFrom("Strategic Innovations"),
      to: recipients.join(", "),
      subject,
      text,
      html,
      attachments,
    },
    "sales_order"
  );

  if (!ok) {
    console.warn("[DespatchNoteEmail] sendMailSafe returned false for DN", params.despatchNoteId);
  }
}

export function queueDespatchNoteRaisedEmail(params: DespatchRaisedEmailParams): void {
  setImmediate(() => {
    sendDespatchNoteRaisedEmail(params).catch((err) => {
      console.error("[DespatchNoteEmail] Failed to send dispatch raised email:", err);
    });
  });
}
