export type MentionEntityType = "user" | "purchase_order" | "item" | "vendor" | "sales_order" | "quotation" | "job";

export interface MentionResult {
  type: MentionEntityType;
  id: string;
  label: string;
  sublabel?: string;
  avatarUrl?: string;
  /** For user mentions */
  userId?: number;
}

export interface Attachment {
  id?: string;
  url: string;
  fileName: string;
  mimeType?: string;
  size?: number;
}

export type MessageStatus = "sent" | "delivered" | "read";

export interface ChatReaction {
  emoji: string;
  userIds: string[];
  count?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderAvatarPresetId?: string | null;
  content: string;
  mentions: MentionResult[];
  mentionUserIds?: number[];
  attachments: Attachment[];
  replyToMessageId?: string;
  replyToMessageBody?: string | null;
  replyToMessageSenderName?: string | null;
  forwardedFromMessageId?: string;
  reactions: ChatReaction[];
  myReactions?: string[];
  status: MessageStatus;
  createdAt: string;
  /** Client-side placeholder for a message removed on the server. */
  isDeleted?: boolean;
}

export interface ChatParticipant {
  userId: number;
  fullName: string;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  role?: string | null;
  /** Global presence (User.lastSeenAt) — used for online indicators. */
  lastSeenAt?: string | null;
  /** Room-level read cursor (ChatRoomParticipant.lastSeenAt) — used for ticks. */
  roomLastSeenAt?: string | null;
}

export interface Conversation {
  id: string;
  type: "direct" | "group";
  name?: string;
  displayName: string;
  avatarUrl?: string;
  participantIds: string[];
  otherParticipants: ChatParticipant[];
  lastMessage?: {
    id: number;
    body: string;
    senderId: number;
    senderName: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  mentionCount: number;
  updatedAt: string;
  roomId?: string | null;
}

export interface UserPresence {
  userId: string;
  status: "online" | "offline";
  lastSeenAt: string | null;
}

export interface ChatUser {
  id: number;
  fullName: string;
  email?: string;
  profileImage?: string | null;
  role?: string | null;
}

export type ConversationFilter = "all" | "unread" | "groups";

export interface ReplyTarget {
  messageId: string;
  senderName: string;
  content: string;
}

export interface PendingAttachment {
  file: File;
  previewUrl?: string;
}
