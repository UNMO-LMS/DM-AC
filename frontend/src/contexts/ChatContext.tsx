import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import toast from "react-hot-toast";
import { machineChatService } from "../api/machineChatService";
import { sortConversationsRecent, totalUnread } from "../lib/chatUtils";
import { withDeletedPlaceholders } from "../components/chat/deletedMessages";
import type {
  ChatMessage,
  ChatParticipant,
  ChatUser,
  Conversation,
  ConversationFilter,
  PendingAttachment,
  ReplyTarget,
} from "../types/chat.types";

function computeMyMessageStatus(
  m: ChatMessage,
  meId: number | null,
  participants: ChatParticipant[]
): ChatMessage["status"] {
  if (meId == null) return m.status ?? "sent";
  const isMine = String(meId) === m.senderId;
  if (!isMine) return m.status ?? "sent";

  const others = participants.filter((p) => String(p.userId) !== String(meId));
  if (others.length === 0) return "read";

  const t = new Date(m.createdAt).getTime();
  const seenTimes = others.map((p) => {
    const raw = p.roomLastSeenAt || p.lastSeenAt;
    return raw ? new Date(raw).getTime() : 0;
  });
  const allRead = seenTimes.every((st) => st >= t && st > 0);
  if (allRead) return "read";
  const anyDelivered = seenTimes.some((st) => st >= t && st > 0);
  if (anyDelivered) return "delivered";
  return "sent";
}

function applyStatuses(
  msgs: ChatMessage[],
  meId: number | null,
  participants: ChatParticipant[]
): ChatMessage[] {
  return msgs.map((m) => ({ ...m, status: computeMyMessageStatus(m, meId, participants) }));
}

interface ChatContextValue {
  conversations: Conversation[];
  allConversations: Conversation[];
  activeConversation: Conversation | null;
  activeConversationId: string | null;
  messages: ChatMessage[];
  participants: ChatParticipant[];
  currentUserId: number | null;
  loading: boolean;
  messagesLoading: boolean;
  /** True until the first fetch for the open conversation has finished. */
  messagesPending: boolean;
  filter: ConversationFilter;
  setFilter: (f: ConversationFilter) => void;
  detailsOpen: boolean;
  setDetailsOpen: (v: boolean) => void;
  replyTo: ReplyTarget | null;
  setReplyTo: (r: ReplyTarget | null) => void;
  totalUnreadCount: number;
  selectConversation: (id: string | null) => Promise<void>;
  refreshConversations: () => Promise<void>;
  sendMessage: (text: string, opts?: { mentionUserIds?: number[] }) => Promise<void>;
  pendingAttachments: PendingAttachment[];
  addAttachment: (file: File) => void;
  removeAttachment: (index: number) => void;
  clearAttachments: () => void;
  reactToMessage: (messageId: string, emoji: string) => Promise<void>;
  forwardMessage: (messageId: string, toRoomId: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  searchUsers: (q: string) => Promise<ChatUser[]>;
  startDirectChat: (userId: number) => Promise<string | null>;
  createGroup: (name: string, participantIds: number[]) => Promise<string | null>;
  updateRoomName: (roomId: string, name: string) => Promise<void>;
  leaveRoom: (roomId: string) => Promise<void>;
  forwardModalMessageId: string | null;
  setForwardModalMessageId: (id: string | null) => void;
  newGroupOpen: boolean;
  setNewGroupOpen: (v: boolean) => void;
  newChatOpen: boolean;
  setNewChatOpen: (v: boolean) => void;
  currentUser: ChatUser | null;
  chatExpanded: boolean;
  setChatExpanded: (v: boolean) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

const ROOM_POLL_MS = 4000;
const MESSAGE_POLL_MS = 5000;

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [participants, setParticipants] = useState<ChatParticipant[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUser, setCurrentUser] = useState<ChatUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadedRoomId, setLoadedRoomId] = useState<string | null>(null);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [forwardModalMessageId, setForwardModalMessageId] = useState<string | null>(null);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    machineChatService.getCurrentUser().then((u) => {
      if (mountedRef.current && u) {
        setCurrentUserId(u.id);
        setCurrentUser({
          id: u.id,
          fullName: u.fullName || "Me",
          profileImage: (u as any).profileImage || null,
          role: (u as any).role || null,
        });
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      const rooms = await machineChatService.getRooms();
      // Always keep most-recent conversations at the top (WhatsApp-style).
      const sorted = sortConversationsRecent(rooms);
      if (mountedRef.current) setConversations(sorted);
    } catch {
      /* silent on poll */
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (roomId: string, silent = false) => {
    if (!silent) setMessagesLoading(true);
    try {
      const data = await machineChatService.getMessages(roomId);
      if (mountedRef.current) {
        setParticipants(data.participants);
        const merged = withDeletedPlaceholders(roomId, data.messages, data.hasMore);
        setMessages(applyStatuses(merged, currentUserId, data.participants));
      }
      await machineChatService.markSeen(roomId);
      // Keep sidebar unread/order in sync when opening a conversation (not on silent poll).
      if (!silent) await refreshConversations();
    } catch (err: any) {
      if (!silent) {
        toast.error(err?.response?.data?.message || "Failed to load messages");
      }
    } finally {
      if (mountedRef.current && !silent) setMessagesLoading(false);
      if (mountedRef.current) setLoadedRoomId(roomId);
    }
  }, [currentUserId, refreshConversations]);

  const selectConversation = useCallback(
    async (id: string | null) => {
      setActiveConversationId(id);
      setReplyTo(null);
      if (id) await loadMessages(id);
      else {
        setMessages([]);
        setParticipants([]);
        setLoadedRoomId(null);
      }
    },
    [loadMessages]
  );

  useEffect(() => {
    refreshConversations();
    const t = setInterval(refreshConversations, ROOM_POLL_MS);
    return () => clearInterval(t);
  }, [refreshConversations]);

  useEffect(() => {
    if (!activeConversationId) return;
    const t = setInterval(() => loadMessages(activeConversationId, true), MESSAGE_POLL_MS);
    return () => clearInterval(t);
  }, [activeConversationId, loadMessages]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const filteredConversations = useMemo(() => {
    if (filter === "unread") return conversations.filter((c) => c.unreadCount > 0);
    if (filter === "groups") return conversations.filter((c) => c.type === "group");
    return conversations;
  }, [conversations, filter]);

  const addAttachment = useCallback((file: File) => {
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
    setPendingAttachments((prev) => [...prev, { file, previewUrl }]);
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setPendingAttachments((prev) => {
      const next = [...prev];
      const item = next[index];
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      next.splice(index, 1);
      return next;
    });
  }, []);

  const clearAttachments = useCallback(() => {
    setPendingAttachments((prev) => {
      prev.forEach((p) => p.previewUrl && URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  }, []);

  const bumpConversationToTop = useCallback(
    (roomId: string, preview?: { body: string; createdAt?: string }) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === roomId);
        if (idx < 0) return prev;
        const now = preview?.createdAt || new Date().toISOString();
        const current = prev[idx];
        const updated: Conversation = {
          ...current,
          updatedAt: now,
          lastMessage: {
            id: current.lastMessage?.id ?? 0,
            body: preview?.body ?? current.lastMessage?.body ?? "",
            senderId: currentUserId ?? current.lastMessage?.senderId ?? 0,
            senderName: current.lastMessage?.senderName || "You",
            createdAt: now,
          },
        };
        const next = prev.filter((_, i) => i !== idx);
        next.unshift(updated);
        return next;
      });
    },
    [currentUserId]
  );

  const sendMessage = useCallback(
    async (text: string, opts?: { mentionUserIds?: number[] }) => {
      if (!activeConversationId) return;
      const trimmed = text.trim();
      const attachmentsSnapshot = [...pendingAttachments];
      const hasAttachments = attachmentsSnapshot.length > 0;
      if (!trimmed && !hasAttachments) return;

      // Snapshot reply before clearing so it isn't lost
      const replyToId = replyTo?.messageId;

      // Clear reply and attachments immediately so UI feels instant
      setReplyTo(null);
      clearAttachments();

      // Instantly float this chat to the top of Recent conversations
      bumpConversationToTop(activeConversationId, {
        body: trimmed || (hasAttachments ? "📎 Attachment" : ""),
      });

      try {
        if (hasAttachments) {
          // Send text message first (if any), then each attachment separately
          if (trimmed) {
            await machineChatService.sendMessage({
              roomId: activeConversationId,
              text: trimmed,
              mentionUserIds: opts?.mentionUserIds,
              replyToMessageId: replyToId,
            });
          }
          for (const att of attachmentsSnapshot) {
            await machineChatService.sendMessage({
              roomId: activeConversationId,
              text: "",
              replyToMessageId: replyToId,
              file: att.file,
            });
          }
        } else {
          await machineChatService.sendMessage({
            roomId: activeConversationId,
            text: trimmed,
            mentionUserIds: opts?.mentionUserIds,
            replyToMessageId: replyToId,
          });
        }
        await loadMessages(activeConversationId);
        await refreshConversations();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to send message");
        await refreshConversations();
      }
    },
    [
      activeConversationId,
      pendingAttachments,
      replyTo,
      loadMessages,
      refreshConversations,
      clearAttachments,
      bumpConversationToTop,
    ]
  );


  const reactToMessage = useCallback(
    async (messageId: string, emoji: string) => {
      try {
        await machineChatService.addReaction(messageId, emoji);
        if (activeConversationId) await loadMessages(activeConversationId);
      } catch {
        toast.error("Failed to add reaction");
      }
    },
    [activeConversationId, loadMessages]
  );

  const forwardMessage = useCallback(
    async (messageId: string, toRoomId: string) => {
      try {
        await machineChatService.forwardMessage(messageId, toRoomId);
        toast.success("Message forwarded");
        setForwardModalMessageId(null);
        await refreshConversations();
      } catch {
        toast.error("Failed to forward message");
      }
    },
    [refreshConversations]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      try {
        await machineChatService.deleteMessage(messageId);
        if (activeConversationId) await loadMessages(activeConversationId);
      } catch {
        toast.error("Failed to delete message");
      }
    },
    [activeConversationId, loadMessages]
  );

  const searchUsers = useCallback((q: string) => machineChatService.searchUsers(q), []);

  const startDirectChat = useCallback(
    async (userId: number) => {
      try {
        const room = await machineChatService.createRoom({ participantIds: [userId] });
        await refreshConversations();
        const id = String(room.id);
        await selectConversation(id);
        return id;
      } catch {
        toast.error("Failed to start chat");
        return null;
      }
    },
    [refreshConversations, selectConversation]
  );

  const createGroup = useCallback(
    async (name: string, participantIds: number[]) => {
      try {
        const room = await machineChatService.createRoom({ name, participantIds });
        await refreshConversations();
        const id = String(room.id);
        await selectConversation(id);
        return id;
      } catch {
        toast.error("Failed to create group");
        return null;
      }
    },
    [refreshConversations, selectConversation]
  );

  const updateRoomName = useCallback(
    async (roomId: string, name: string) => {
      try {
        await machineChatService.updateRoomName(roomId, name);
        toast.success("Group name updated");
        await refreshConversations();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to update group name");
      }
    },
    [refreshConversations]
  );

  const leaveRoom = useCallback(
    async (roomId: string) => {
      try {
        await machineChatService.leaveRoom(roomId);
        toast.success("Left conversation");
        await refreshConversations();
        if (activeConversationId === roomId) {
          selectConversation(null);
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to leave conversation");
      }
    },
    [activeConversationId, refreshConversations, selectConversation]
  );

  const value: ChatContextValue = {
    conversations: filteredConversations,
    allConversations: conversations,
    activeConversation,
    activeConversationId,
    messages,
    participants,
    currentUserId,
    loading,
    messagesLoading,
    messagesPending: activeConversationId !== null && loadedRoomId !== activeConversationId,
    filter,
    setFilter,
    detailsOpen,
    setDetailsOpen,
    replyTo,
    setReplyTo,
    totalUnreadCount: totalUnread(conversations),
    selectConversation,
    refreshConversations,
    sendMessage,
    pendingAttachments,
    addAttachment,
    removeAttachment,
    clearAttachments,
    reactToMessage,
    forwardMessage,
    deleteMessage,
    searchUsers,
    startDirectChat,
    createGroup,
    updateRoomName,
    leaveRoom,
    forwardModalMessageId,
    setForwardModalMessageId,
    newGroupOpen,
    setNewGroupOpen,
    newChatOpen,
    setNewChatOpen,
    currentUser,
    chatExpanded,
    setChatExpanded,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used within ChatProvider");
  return ctx;
}

/** Safe hook for floating widget when provider may not wrap auth pages */
export function useChatOptional(): ChatContextValue | null {
  return useContext(ChatContext);
}
