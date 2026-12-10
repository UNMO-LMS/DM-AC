import React from "react";
import { Check, CheckCheck } from "lucide-react";
import { ChatAvatar } from "./ChatAvatar";
import { formatChatTime } from "../../lib/chatUtils";
import { useChat } from "../../contexts/ChatContext";
import type { Conversation } from "../../types/chat.types";

interface Props {
  conversation: Conversation;
  active?: boolean;
  onClick: () => void;
}

export const ConversationListItem: React.FC<Props> = ({ conversation, active, onClick }) => {
  const { currentUserId } = useChat();
  const other = conversation.otherParticipants[0];
  const preview = conversation.lastMessage?.body || "No messages yet";
  const time = conversation.lastMessage ? formatChatTime(conversation.lastMessage.createdAt) : "";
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
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all duration-150 text-left border-b border-[#F0F2F5] last:border-b-0 hover:bg-[#F0F2F5] data-[active=true]:bg-[#E9EDEF]`}
    >
      <ChatAvatar
        name={conversation.displayName}
        src={other?.profileImage}
        avatarPresetId={(other as any)?.avatarPresetId}
        size="sm"
        showPresence={conversation.type === "direct"}
        lastSeenAt={other?.lastSeenAt}
        isGroup={conversation.type === "group"}
        groupMembers={conversation.otherParticipants}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14.5px] font-semibold text-[#111B21] truncate">
            {conversation.displayName}
            {conversation.mentionCount > 0 && (
              <span className="ml-1 text-[#A00000] text-xs font-bold">@</span>
            )}
          </span>
          {time && (
            <span className={`text-xs shrink-0 ${conversation.unreadCount > 0 ? "text-[#00a884] font-semibold" : "text-[#667781]"}`}>
              {time}
            </span>
          )}
        </div>
        
        <div className="flex items-center justify-between gap-1.5 mt-0.5">
          <p className="text-[13px] text-[#667781] truncate flex items-center gap-1 flex-1 m-0">
            {isMine && (
              <span className="shrink-0">
                {status === "sent" && <Check className="w-3.5 h-3.5 text-[#8696A0]" />}
                {status === "delivered" && <CheckCheck className="w-3.5 h-3.5 text-[#8696A0]" />}
                {status === "read" && <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />}
              </span>
            )}
            <span>{preview}</span>
          </p>
          
          {conversation.unreadCount > 0 && (
            <span className="min-w-[19px] h-[19px] px-1 flex items-center justify-center rounded-full bg-[#00a884] text-white text-[10px] font-bold shrink-0 shadow-sm animate-pulse">
              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
