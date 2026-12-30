import React from "react";
import { Check, CheckCheck } from "lucide-react";
import { ConversationAvatar } from "./ConversationAvatar";
import { dateSeparatorLabel, formatChatTime } from "../../lib/chatUtils";
import { useChat } from "../../contexts/ChatContext";
import type { Conversation } from "../../types/chat.types";

interface Props {
  conversation: Conversation;
  active?: boolean;
  onClick: () => void;
}

export const ConversationListItem: React.FC<Props> = ({ conversation, active, onClick }) => {
  const { currentUserId } = useChat();
  const preview = conversation.lastMessage?.body || "No messages yet";
  const sentAt = conversation.lastMessage?.createdAt;
  const day = sentAt ? dateSeparatorLabel(sentAt) : "";
  const time = !sentAt
    ? ""
    : day === "Today"
      ? formatChatTime(sentAt)
      : day === "Yesterday"
        ? day
        : new Date(sentAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const isMine = conversation.lastMessage && String(conversation.lastMessage.senderId) === String(currentUserId);

  const getStatus = (): "sent" | "delivered" | "read" => {
    if (!conversation.lastMessage || !currentUserId) return "sent";
    const others = conversation.otherParticipants;
    if (others.length === 0) return "read";
    const t = new Date(conversation.lastMessage.createdAt).getTime();
    const seenTimes = others.map((p) => {
      const raw = (p as any).roomLastSeenAt || p.lastSeenAt;
      return raw ? new Date(raw).getTime() : 0;
    });
    const allRead = seenTimes.every((st) => st >= t && st > 0);
    if (allRead) return "read";
    const anyDelivered = seenTimes.some((st) => st >= t && st > 0);
    if (anyDelivered) return "delivered";
    return "sent";
  };

  const status = getStatus();

  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active}
      className="tc-item w-full h-14 flex items-center gap-2.5 px-3 py-2 rounded-[9px] cursor-pointer transition-colors duration-150 text-left hover:bg-[var(--tc-chip)] data-[active=true]:bg-[var(--tc-selected)]"
    >
      <ConversationAvatar conversation={conversation} />
      <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[length:var(--tc-text-title)] leading-[15px] font-semibold text-[var(--tc-heading)] truncate">
            {conversation.displayName}
            {conversation.mentionCount > 0 && <span className="ml-1 text-[var(--tc-primary)] font-bold">@</span>}
          </span>
          {time && <span className="text-[length:var(--tc-text-meta)] leading-[11px] shrink-0 text-[var(--tc-muted)]">{time}</span>}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[length:var(--tc-text-small)] leading-[13px] text-[var(--tc-muted)] truncate flex items-center gap-1 flex-1 m-0">
            {isMine && (
              <span className="shrink-0">
                {status === "sent" && <Check className="w-3 h-3 text-[var(--tc-subtle)]" />}
                {status === "delivered" && <CheckCheck className="w-3 h-3 text-[var(--tc-subtle)]" />}
                {status === "read" && <CheckCheck className="w-3 h-3 text-[var(--tc-read)]" />}
              </span>
            )}
            <span key={preview} className="tc-fade truncate">
              {conversation.type === "group" && conversation.lastMessage?.senderName && !isMine
                ? `${conversation.lastMessage.senderName.split(" ")[0]}: ${preview}`
                : preview}
            </span>
          </p>

          {conversation.unreadCount > 0 && (
            <span className="min-w-[14px] h-[14px] px-1 flex items-center justify-center rounded-full bg-[var(--tc-primary)] text-white text-[length:var(--tc-text-meta)] font-bold shrink-0">
              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
