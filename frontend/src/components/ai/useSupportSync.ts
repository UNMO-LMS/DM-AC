import { useEffect } from "react";
import { isEndedChat } from "./supportChats";
import type { Dispatch, SetStateAction } from "react";
import { supportApiService } from "../../api/supportApiService";
import type { SupportMessageItem } from "../../api/supportApiService";

const POLL_MS = 2500;

export const supportFileUrl = (path?: string | null) =>
  !path ? null : path.startsWith("http") ? path : `/api/support-system${path.startsWith("/") ? "" : "/"}${path}`;

interface ThreadMessage {
  id?: string | number;
  role: "user" | "assistant" | "support" | "system";
  senderName?: string;
  content: string;
  timestamp: string;
  createdAt?: string;
  fileUrl?: string | null;
  fileName?: string | null;
}

export const toThreadMessage = (m: SupportMessageItem): ThreadMessage => ({
  id: `support-${m.id}`,
  role: m.senderType === "user" ? "user" : "support",
  senderName: m.senderType === "user" ? undefined : m.senderName || "Support Specialist",
  content: m.message || m.body || "",
  timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  createdAt: m.createdAt,
  fileUrl: supportFileUrl(m.fileUrl),
  fileName: m.fileName || null,
});

interface Options<T> {
  active: boolean;
  conversationId: number | null;
  email?: string;
  setConversationId: (id: number) => void;
  setMessages: Dispatch<SetStateAction<T[]>>;
  setClosed: (closed: boolean) => void;
  setTyping: (typing: boolean) => void;
}

/** Admin replies are fetched over REST, so they arrive even without a WebSocket. */
export function useSupportSync<T extends ThreadMessage>({
  active,
  conversationId,
  email,
  setConversationId,
  setMessages,
  setClosed,
  setTyping,
}: Options<T>) {
  useEffect(() => {
    if (!active || (!conversationId && !email)) return;
    let cancelled = false;
    let busy = false;

    const sync = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await supportApiService.getMessages(conversationId, email);
        if (cancelled || !res.ok) return;
        if (!conversationId && res.conversationId && isEndedChat(email, res.conversationId)) return;
        setTyping(!!res.adminTyping);
        if (!conversationId && res.conversationId) setConversationId(res.conversationId);

        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          // Empty thread (panel reopened): restore everything. Otherwise only add team replies.
          const restore = !prev.some((m) => m.role === "user");
          const fresh = res.messages.filter(
            (m) =>
              m.senderType !== "system" &&
              (restore || m.senderType !== "user") &&
              !known.has(`support-${m.id}`),
          );
          return fresh.length ? [...prev, ...fresh.map((m) => toThreadMessage(m) as T)] : prev;
        });

        if (email && conversationId) {
          const list = await supportApiService.getConversations(email);
          const ticket = list.conversations.find((c) => c.id === conversationId);
          if (!cancelled && ticket?.status === "closed") setClosed(true);
        }
      } finally {
        busy = false;
      }
    };

    void sync();
    const timer = window.setInterval(sync, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      setTyping(false);
    };
  }, [active, conversationId, email, setConversationId, setMessages, setClosed, setTyping]);
}
