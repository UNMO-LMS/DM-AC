import type { ChatMessage } from "../../types/chat.types";

/**
 * The server removes deleted messages for good, so placeholders are kept on the client.
 * A message that was on screen and is missing from the next fetch is treated as deleted.
 * Only who and when are stored, never the original content.
 */
type Tombstone = Pick<
  ChatMessage,
  "id" | "conversationId" | "senderId" | "senderName" | "senderAvatarUrl" | "senderAvatarPresetId" | "createdAt"
>;

const KEEP_PER_ROOM = 100;
const lastSeen = new Map<string, ChatMessage[]>();
const storageKey = (roomId: string) => `tc.deleted.v1.${roomId}`;

function read(roomId: string): Tombstone[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(roomId)) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(roomId: string, list: Tombstone[]) {
  try {
    localStorage.setItem(storageKey(roomId), JSON.stringify(list.slice(-KEEP_PER_ROOM)));
  } catch {
    // Storage full or blocked: placeholders then last until the page is reloaded.
  }
}

const toPlaceholder = (t: Tombstone): ChatMessage => ({
  ...t,
  content: "",
  mentions: [],
  attachments: [],
  reactions: [],
  status: "sent",
  isDeleted: true,
});

export function withDeletedPlaceholders(roomId: string, fetched: ChatMessage[], hasMore: boolean): ChatMessage[] {
  const present = new Set(fetched.map((m) => m.id));
  const oldest = fetched.length ? Date.parse(fetched[0].createdAt) : 0;
  // With more history on the server, anything older than this page has only scrolled out of it.
  const inPage = (createdAt: string) => !hasMore || Date.parse(createdAt) > oldest;

  // A placeholder whose message shows up again (late response) is dropped.
  const stored = read(roomId).filter((t) => !present.has(t.id));
  const known = new Set(stored.map((t) => t.id));
  for (const m of lastSeen.get(roomId) ?? []) {
    if (present.has(m.id) || known.has(m.id) || !inPage(m.createdAt)) continue;
    const { id, conversationId, senderId, senderName, senderAvatarUrl, senderAvatarPresetId, createdAt } = m;
    stored.push({ id, conversationId, senderId, senderName, senderAvatarUrl, senderAvatarPresetId, createdAt });
  }
  lastSeen.set(roomId, fetched);
  write(roomId, stored);

  const placeholders = stored.filter((t) => inPage(t.createdAt)).map(toPlaceholder);
  return [...fetched, ...placeholders].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || Number(a.id) - Number(b.id)
  );
}
