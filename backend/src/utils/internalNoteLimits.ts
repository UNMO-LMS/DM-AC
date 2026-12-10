export const INTERNAL_NOTE_MAX_WORDS = 500;

/** Strip lightweight HTML / entities before counting words. */
export function plainTextForInternalNoteWordCount(content: string): string {
  return String(content || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function countInternalNoteWords(content: string): number {
  const plain = plainTextForInternalNoteWordCount(content);
  if (!plain) return 0;
  return plain.split(" ").filter(Boolean).length;
}

export function internalNoteWordLimitMessage(content: string): string | null {
  const words = countInternalNoteWords(content);
  if (words <= INTERNAL_NOTE_MAX_WORDS) return null;
  return `Internal notes are limited to ${INTERNAL_NOTE_MAX_WORDS} words per message (this message has ${words}).`;
}
