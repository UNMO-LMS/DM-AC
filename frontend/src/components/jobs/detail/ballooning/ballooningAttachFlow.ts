/** Whether attach should open the file picker synchronously (fork/upload deferred until after file choice). */
export function shouldDeferForkUntilUpload(isFinal: boolean): boolean {
  return isFinal;
}

export function shouldPromptExtractionReplace(rowCount: number): boolean {
  return rowCount > 0;
}

export const EXTRACTION_REPLACE_TITLE = "Replace measurement rows?";
export const EXTRACTION_REPLACE_MESSAGE =
  "Re-running extraction will replace unlocked rows, including manual balloon moves, renumbering, and click-added balloons. Continue?";

export const EXTRACTION_REPLACE_CONFIRM = "Replace rows";
export const EXTRACTION_REPLACE_CANCEL = "Cancel";

/** Locked rows called out when extraction replace is confirmed (feed / toast). */
export function formatLockedRowsPreservedMessage(lockedCount: number): string | null {
  if (lockedCount <= 0) return null;
  return `${lockedCount} locked row${lockedCount === 1 ? "" : "s"} will be kept.`;
}
