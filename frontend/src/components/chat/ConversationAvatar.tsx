import React from "react";
import { BriefcaseBusiness, Users } from "lucide-react";
import { ChatAvatar } from "./ChatAvatar";
import type { Conversation } from "../../types/chat.types";

interface Props {
  conversation: Conversation;
  size?: 30 | 32 | 34;
}

export const ConversationAvatar: React.FC<Props> = ({ conversation, size = 30 }) => {
  const box = size === 34 ? "w-[34px] h-[34px]" : "w-[30px] h-[30px]";

  if (conversation.type === "group") {
    const Icon = /^job\b/i.test(conversation.displayName) ? BriefcaseBusiness : Users;
    return (
      <span className={`${box} shrink-0 rounded-full bg-[var(--tc-primary)] text-white flex items-center justify-center`}>
        <Icon className="w-[15px] h-[15px]" strokeWidth={1.8} />
      </span>
    );
  }

  const other = conversation.otherParticipants[0];
  return (
    <ChatAvatar
      name={conversation.displayName}
      src={other?.profileImage}
      avatarPresetId={other?.avatarPresetId}
      showPresence
      lastSeenAt={other?.lastSeenAt}
      className={
        size === 34
          ? "[&>:first-child]:!w-[34px] [&>:first-child]:!h-[34px]"
          : size === 32
          ? "[&>:first-child]:!w-8 [&>:first-child]:!h-8"
          : "[&>:first-child]:!w-[30px] [&>:first-child]:!h-[30px]"
      }
    />
  );
};
