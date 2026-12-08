import type { UnifiedJobAttachment } from "../JobAttachmentsTab";

/** Job unified attachments that are PDFs (ballooning source candidates). */
export function filterJobPdfAttachments(attachments: UnifiedJobAttachment[]): UnifiedJobAttachment[] {
  return attachments.filter((a) => a.previewKind === "pdf");
}
