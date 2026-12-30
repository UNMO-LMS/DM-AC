import { api } from "../lib/api";
import { chatDemo, demoLatency, isDemoId, isDemoOn } from "./demo/chatDemo";
import type { ChatMessage, ChatParticipant, ChatUser, Conversation } from "../types/chat.types";

interface ApiRoom {
  id: number;
  name: string | null;
  roomId: string | null;
  displayName: string;
  lastMessage?: {
    id: number;
    body: string;
    senderId: number;
    senderName: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  mentionCount: number;
  otherParticipants: ChatParticipant[];
}

interface ApiMessage {
  id: number;
  roomId: number;
  senderId: number;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderAvatarPresetId?: string | null;
  body: string;
  mentionUserIds?: number[];
  replyToMessageId?: number | null;
  replyToMessageBody?: string | null;
  replyToMessageSenderName?: string | null;
  attachmentUrl?: string | null;
  attachmentFileName?: string | null;
  createdAt: string;
  reactions?: { emoji: string; count: number }[];
  myReactions?: string[];
}

function mapRoom(r: ApiRoom): Conversation {
  const isGroup = Boolean(r.name) || r.otherParticipants.length > 1;
  return {
    id: String(r.id),
    type: isGroup ? "group" : "direct",
    name: r.name ?? undefined,
    displayName: r.displayName,
    participantIds: r.otherParticipants.map((p) => String(p.userId)),
    otherParticipants: r.otherParticipants,
    lastMessage: r.lastMessage ?? null,
    unreadCount: r.unreadCount ?? 0,
    mentionCount: r.mentionCount ?? 0,
    updatedAt: r.lastMessage?.createdAt ?? new Date().toISOString(),
    roomId: r.roomId,
  };
}

function mapMessage(m: ApiMessage): ChatMessage {
  return {
    id: String(m.id),
    conversationId: String(m.roomId),
    senderId: String(m.senderId),
    senderName: m.senderName,
    senderAvatarUrl: m.senderAvatarUrl ?? null,
    senderAvatarPresetId: m.senderAvatarPresetId ?? null,
    content: m.body,
    mentions: [],
    mentionUserIds: m.mentionUserIds ?? [],
    attachments: m.attachmentUrl
      ? [{ url: m.attachmentUrl, fileName: m.attachmentFileName || "attachment" }]
      : [],
    replyToMessageId: m.replyToMessageId ? String(m.replyToMessageId) : undefined,
    replyToMessageBody: m.replyToMessageBody,
    replyToMessageSenderName: m.replyToMessageSenderName,
    reactions: (m.reactions ?? []).map((r) => ({
      emoji: r.emoji,
      userIds: [],
      count: r.count,
    })),
    myReactions: m.myReactions ?? [],
    status: "sent",
    createdAt: m.createdAt,
  };
}

let meRequest: Promise<number> | null = null;
const myId = () => (meRequest ??= machineChatService.getCurrentUser().then((u) => u?.id ?? 0));

export const machineChatService = {
  getRooms: async (): Promise<Conversation[]> => {
    if (isDemoOn()) {
      await demoLatency("rooms");
      return chatDemo.getRooms(await myId());
    }
    const res = await api.get("/api/machine-chat/rooms");
    const rooms: ApiRoom[] = res.data?.rooms ?? [];
    return rooms.map(mapRoom);
  },

  getMessages: async (
    roomId: number | string,
    opts?: { before?: string; limit?: number }
  ): Promise<{ messages: ChatMessage[]; participants: ChatParticipant[]; hasMore: boolean }> => {
    if (isDemoId(roomId)) {
      await demoLatency(String(roomId));
      return chatDemo.getMessages(roomId, await myId());
    }
    const params = new URLSearchParams();
    if (opts?.before) params.set("before", opts.before);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const qs = params.toString();
    const res = await api.get(`/api/machine-chat/rooms/${roomId}/messages${qs ? `?${qs}` : ""}`);
    return {
      messages: (res.data?.messages ?? []).map(mapMessage),
      participants: res.data?.participants ?? [],
      hasMore: Boolean(res.data?.hasMore),
    };
  },

  sendMessage: async (payload: {
    roomId: number | string;
    text: string;
    mentionUserIds?: number[];
    replyToMessageId?: number | string;
    file?: File;
  }): Promise<ChatMessage | null> => {
    if (isDemoId(payload.roomId)) return chatDemo.send(payload, await myId());
    if (payload.file) {
      const form = new FormData();
      form.append("roomId", String(payload.roomId));
      form.append("text", payload.text);
      if (payload.replyToMessageId) form.append("replyToMessageId", String(payload.replyToMessageId));
      if (payload.mentionUserIds?.length) {
        form.append("mentionUserIds", JSON.stringify(payload.mentionUserIds));
      }
      form.append("file", payload.file);
      const res = await api.post("/api/machine-chat/messages", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data?.message ? mapMessage(res.data.message) : null;
    }
    const res = await api.post("/api/machine-chat/messages", {
      roomId: Number(payload.roomId),
      text: payload.text,
      mentionUserIds: payload.mentionUserIds,
      replyToMessageId: payload.replyToMessageId ? Number(payload.replyToMessageId) : undefined,
    });
    return res.data?.message ? mapMessage(res.data.message) : null;
  },

  markSeen: async (roomId: number | string) => {
    if (isDemoId(roomId)) return chatDemo.markSeen(roomId);
    await api.patch(`/api/machine-chat/rooms/${roomId}/seen`);
  },

  searchUsers: async (q: string): Promise<ChatUser[]> => {
    const res = await api.get(`/api/machine-chat/users/search?q=${encodeURIComponent(q)}`);
    return res.data?.users ?? [];
  },

  createRoom: async (payload: {
    participantIds?: number[];
    name?: string;
    roomId?: string;
  }): Promise<{ id: number; name: string | null; roomId: string | null }> => {
    const res = await api.post("/api/machine-chat/rooms", payload);
    return res.data?.room;
  },

  getOrCreateJobRoom: async (jobId: number | string): Promise<{ id: number; name: string | null; roomId: string | null }> => {
    const res = await api.post("/api/machine-chat/job-room", { jobId: Number(jobId) });
    return res.data?.room;
  },

  getOrCreateJobOperationRoom: async (
    jobId: number | string,
    operationId: number | string,
    name?: string
  ): Promise<{ id: number; name: string | null; roomId: string | null }> => {
    const res = await api.post("/api/machine-chat/job-operation-room", {
      jobId: Number(jobId),
      operationId: Number(operationId),
      name,
    });
    return res.data?.room;
  },

  addParticipants: async (roomId: number | string, participantIds: number[]) => {
    const res = await api.post(`/api/machine-chat/rooms/${roomId}/participants`, { participantIds });
    return res.data;
  },

  forwardMessage: async (fromMessageId: number | string, toRoomId: number | string) => {
    if (isDemoId(fromMessageId)) return chatDemo.forward(fromMessageId, toRoomId);
    const res = await api.post("/api/machine-chat/messages/forward", {
      fromMessageId: Number(fromMessageId),
      toRoomId: Number(toRoomId),
    });
    return res.data;
  },

  addReaction: async (messageId: number | string, emoji: string) => {
    if (isDemoId(messageId)) return chatDemo.react(messageId, emoji);
    const res = await api.post(`/api/machine-chat/messages/${messageId}/reactions`, { emoji });
    return res.data;
  },

  deleteMessage: async (messageId: number | string) => {
    if (isDemoId(messageId)) return chatDemo.remove(messageId);
    await api.delete(`/api/machine-chat/messages/${messageId}`);
  },

  leaveRoom: async (roomId: number | string) => {
    if (isDemoId(roomId)) return chatDemo.leave(roomId);
    await api.delete(`/api/machine-chat/rooms/${roomId}`);
  },

  updateRoomName: async (roomId: number | string, name: string) => {
    if (isDemoId(roomId)) return chatDemo.rename(roomId, name);
    const res = await api.patch(`/api/machine-chat/rooms/${roomId}`, { name });
    return res.data;
  },

  getCurrentUser: async (): Promise<{ id: number; fullName?: string } | null> => {
    try {
      const res = await api.get("/api/auth/me");
      if (res.data?.ok && res.data?.user) {
        return { id: res.data.user.id, fullName: res.data.user.fullName };
      }
    } catch {
      /* not logged in */
    }
    return null;
  },
};
