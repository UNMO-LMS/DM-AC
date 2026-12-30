import React from "react";
import { useChat } from "../../contexts/ChatContext";
import { formatLastSeen, isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";

export const ChatDetailsPanel: React.FC = () => {
  const { activeConversation, participants, detailsOpen } = useChat();
  if (!detailsOpen || !activeConversation) return null;

  const allParticipants = [
    ...participants,
    ...activeConversation.otherParticipants.filter(
      (o) => !participants.some((p) => p.userId === o.userId)
    ),
  ];

  return (
    <div className="w-[320px] shrink-0 bg-white border-l border-[#EEEEEF] flex flex-col h-full">
      <div className="p-6 border-b border-[#EEEEEF] text-center">
        <ChatAvatar
          name={activeConversation.displayName}
          src={activeConversation.otherParticipants[0]?.profileImage}
          avatarPresetId={activeConversation.otherParticipants[0]?.avatarPresetId}
          size="lg"
          className="mx-auto"
        />
        <h3 className="mt-3 font-semibold text-[#1A1A1A]">{activeConversation.displayName}</h3>
        {activeConversation.type === "group" && (
          <p className="text-[length:var(--tc-text-body)] text-[#6B7280] mt-1">{allParticipants.length} members</p>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <h4 className="text-[length:var(--tc-text-body)] font-semibold text-[#6B7280] uppercase tracking-wide mb-3">
          Participants
        </h4>
        <ul className="space-y-2">
          {allParticipants.map((p) => {
            const presenceAt = (p as any).presenceLastSeenAt || p.lastSeenAt;
            return (
            <li key={p.userId} className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#FCEAEA]">
              <ChatAvatar
                name={p.fullName}
                src={p.profileImage}
                avatarPresetId={p.avatarPresetId}
                size="sm"
                showPresence
                lastSeenAt={presenceAt}
              />
              <div className="min-w-0">
                <div className="text-[length:var(--tc-text-title)] font-medium text-[#1A1A1A] truncate">{p.fullName}</div>
                <div className="text-[length:var(--tc-text-body)] text-[#6B7280]">
                  {isUserOnline(presenceAt) ? "Active now" : formatLastSeen(presenceAt)}
                </div>
              </div>
            </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
