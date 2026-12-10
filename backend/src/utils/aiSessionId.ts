/** Server-issued ai_chat_sessions.id values are UUIDs. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Legacy client IDs like session_1710000000000 from localStorage. */
const LEGACY_LOCAL_RE = /^session_\d+$/i;

export function isValidAiSessionId(sessionId: string | null | undefined): boolean {
  if (!sessionId || typeof sessionId !== "string") return false;
  const trimmed = sessionId.trim();
  if (!trimmed || LEGACY_LOCAL_RE.test(trimmed)) return false;
  return UUID_RE.test(trimmed);
}
