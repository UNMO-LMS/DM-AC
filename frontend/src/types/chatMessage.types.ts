export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string;
  senderAvatarPresetId?: string;
  content: string;
  sentAt: string;
  status: "sent" | "delivered" | "read";
  isOwnMessage: boolean;
}

