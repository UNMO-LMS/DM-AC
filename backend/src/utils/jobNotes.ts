/** Stay under MySQL TEXT (65,535 bytes); utf8mb4-safe char budget. */
export const JOB_NOTES_MAX_CHARS = 60_000;

export function appendJobNotes(
  existing: string | null | undefined,
  line: string,
  maxChars: number = JOB_NOTES_MAX_CHARS
): string {
  const trimmedLine = line.trim();
  if (!trimmedLine) return (existing || "").trim();

  const base = (existing || "").trim();
  const next = base ? `${base}\n${trimmedLine}` : trimmedLine;
  if (next.length <= maxChars) return next;

  const overflow = next.length - maxChars;
  const truncated = next.slice(overflow);
  const firstNewline = truncated.indexOf("\n");
  const tail = firstNewline >= 0 ? truncated.slice(firstNewline + 1) : truncated;
  return `…[older notes truncated]\n${tail}`;
}

export function jobNotesContainsMarker(notes: string | null | undefined, marker: string): boolean {
  if (!marker) return false;
  return (notes || "").includes(marker);
}

/** Remove consecutive duplicate lines (ignoring date stamps) to shrink bloated audit trails. */
export function dedupeJobNoteLines(notes: string | null | undefined): string {
  const text = (notes || "").trim();
  if (!text) return "";

  const lines = text.split("\n");
  const seen = new Set<string>();
  const deduped: string[] = [];

  for (const line of lines) {
    const normalized = line.replace(/\[\d{1,2}\/\d{1,2}\/\d{4}[^\]]*\]/g, "[DATE]").trim();
    if (normalized && seen.has(normalized)) continue;
    if (normalized) seen.add(normalized);
    deduped.push(line);
  }

  return deduped.join("\n");
}
