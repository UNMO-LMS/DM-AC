import type { ChatMessage } from "../types/chat.types";

export function formatChatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Bubble timestamps should always be time-only (date context is handled by date separators).
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatLastSeen(iso: string | null | undefined): string {
  if (!iso) return "Offline";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Offline";
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 120_000) return "Active now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Last seen yesterday";
  if (days < 7) return `Last seen ${days}d ago`;
  return `Last seen ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

export function isUserOnline(lastSeenAt?: string | null): boolean {
  if (!lastSeenAt) return false;
  const d = new Date(lastSeenAt);
  return Date.now() - d.getTime() < 120_000;
}

export function dateSeparatorLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

export function shouldGroupMessages(prev: ChatMessage | null, curr: ChatMessage): boolean {
  if (!prev) return false;
  if (prev.senderId !== curr.senderId) return false;
  const prevT = new Date(prev.createdAt).getTime();
  const currT = new Date(curr.createdAt).getTime();
  return currT - prevT < 2 * 60 * 1000;
}

export function totalUnread(conversations: { unreadCount: number }[]): number {
  return conversations.reduce((s, c) => s + (c.unreadCount || 0), 0);
}

export function conversationSortKey(c: { lastMessage?: { createdAt: string } | null; updatedAt?: string; createdAt?: string }): { messageTime: number; roomTime: number } {
  const messageTime = c.lastMessage?.createdAt ? new Date(c.lastMessage.createdAt).getTime() : 0;
  const roomTime = new Date(c.updatedAt || c.createdAt || 0).getTime();
  return { messageTime, roomTime };
}

export function sortConversationsRecent<T extends { lastMessage?: { createdAt: string } | null; updatedAt?: string; createdAt?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const aKey = conversationSortKey(a);
    const bKey = conversationSortKey(b);
    if (aKey.messageTime !== bKey.messageTime) {
      return bKey.messageTime - aKey.messageTime;
    }
    return bKey.roomTime - aKey.roomTime;
  });
}

