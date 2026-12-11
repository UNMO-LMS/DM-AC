export const INTERNAL_NOTE_MAX_WORDS = 500;

function notePlainRaw(htmlOrText: string): string {
  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.innerHTML = htmlOrText;
    return (div.textContent || "").replace(/\u00A0/g, " ");
  }
  return String(htmlOrText || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\u00A0/g, " ");
}

export function plainTextFromNoteContent(htmlOrText: string): string {
  return notePlainRaw(htmlOrText).replace(/\s+/g, " ").trim();
}

export function countInternalNoteWords(content: string): number {
  const plain = plainTextFromNoteContent(content);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

/** Hard-cap content to the first `maxWords` words (plain text when truncating HTML). */
export function clampInternalNoteToMaxWords(
  content: string,
  maxWords: number = INTERNAL_NOTE_MAX_WORDS
): string {
  const plain = plainTextFromNoteContent(content);
  if (!plain) return content;
  const parts = plain.split(/\s+/).filter(Boolean);
  if (parts.length <= maxWords) return content;
  return parts.slice(0, maxWords).join(" ");
}

/**
 * Apply the word cap and, once at the max word count, block any edit that
 * grows the plain text (e.g. extending the last word without adding a new one).
 */
export function restrictInternalNoteInput(
  previous: string,
  next: string,
  maxWords: number = INTERNAL_NOTE_MAX_WORDS
): string {
  const prevSafe = clampInternalNoteToMaxWords(previous, maxWords);
  const nextSafe = clampInternalNoteToMaxWords(next, maxWords);
  if (countInternalNoteWords(prevSafe) < maxWords) return nextSafe;

  const prevLen = notePlainRaw(prevSafe).length;
  const nextLen = notePlainRaw(nextSafe).length;
  if (nextLen > prevLen) return prevSafe;
  return nextSafe;
}

export function internalNoteWordLimitError(content: string): string | null {
  const words = countInternalNoteWords(content);
  if (words <= INTERNAL_NOTE_MAX_WORDS) return null;
  return `Internal notes are limited to ${INTERNAL_NOTE_MAX_WORDS} words per message (this message has ${words}).`;
}

/** True when further insert keystrokes should be blocked (at cap, no selection replace). */
export function shouldBlockInternalNoteInsert(
  content: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined,
  inputType?: string,
  maxWords: number = INTERNAL_NOTE_MAX_WORDS
): boolean {
  if (inputType && (inputType.startsWith("delete") || inputType.startsWith("history"))) {
    return false;
  }
  if (countInternalNoteWords(content) < maxWords) return false;
  if (selectionStart == null || selectionEnd == null) return true;
  return selectionStart === selectionEnd;
}
