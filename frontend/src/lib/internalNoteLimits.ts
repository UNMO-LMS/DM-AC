export const INTERNAL_NOTE_MAX_WORDS = 500;

export function plainTextFromNoteContent(htmlOrText: string): string {
  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.innerHTML = htmlOrText;
    return (div.textContent || "").replace(/\u00A0/g, " ").trim();
  }
  return String(htmlOrText || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function countInternalNoteWords(content: string): number {
  const plain = plainTextFromNoteContent(content);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function internalNoteWordLimitError(content: string): string | null {
  const words = countInternalNoteWords(content);
  if (words <= INTERNAL_NOTE_MAX_WORDS) return null;
  return `Internal notes are limited to ${INTERNAL_NOTE_MAX_WORDS} words per message (this message has ${words}).`;
}
