import React from "react";
import { isUserOnline } from "../../lib/chatUtils";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { useChatOptional } from "../../contexts/ChatContext";

interface Props {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  showPresence?: boolean;
  lastSeenAt?: string | null;
  avatarPresetId?: string | null;
  className?: string;
  isGroup?: boolean;
  groupMembers?: any[];
}

const SIZES = { sm: "sm", md: "md", lg: "md" } as const;
const DOT = { sm: "w-2 h-2", md: "w-2.5 h-2.5", lg: "w-3 h-3" };

export const ChatAvatar: React.FC<Props> = ({
  src,
  name,
  size = "md",
  showPresence,
  lastSeenAt,
  avatarPresetId,
  className = "",
  isGroup,
  groupMembers = [],
}) => {
  const chat = useChatOptional();
  const currentUser = chat?.currentUser;
  const online = isUserOnline(lastSeenAt);

  if (isGroup) {
    const membersWithMe = currentUser
      ? [currentUser, ...groupMembers.filter(m => String(m.userId) !== String(currentUser.id))]
      : groupMembers;
    const displayMembers = membersWithMe.slice(0, 3);
    const containerSize = size === "sm" ? "w-8 h-8" : "w-10 h-10";

    const renderCollageItem = (member: any, sizeClass: string) => {
      if (!member) return null;
      const mName = member.fullName || member.name || "U";
      const avatarUrl = member.profileImage ?? member.avatarUrl ?? undefined;
      const avatarPresetId = member.avatarPresetId ?? null;
      return (
        <EmployeeAvatar
          name={mName}
          avatarUrl={avatarUrl}
          avatarPresetId={avatarPresetId}
          size="xs"
          className={`${sizeClass} rounded-full overflow-hidden`}
        />
      );
    };

    return (
      <span className={`relative inline-block shrink-0 ${containerSize} ${className}`}>
        {size === "sm" ? (
          <>
            <div className="absolute left-[8px] top-0 w-[16px] h-[16px] rounded-full border border-white z-30 overflow-hidden shadow-sm flex">
              {renderCollageItem(displayMembers[0], "w-full h-full")}
            </div>
            {displayMembers.length > 1 && (
              <div className="absolute left-0 bottom-0 w-[16px] h-[16px] rounded-full border border-white z-20 overflow-hidden shadow-sm flex">
                {renderCollageItem(displayMembers[1], "w-full h-full")}
              </div>
            )}
            {displayMembers.length > 2 && (
              <div className="absolute right-0 bottom-0 w-[16px] h-[16px] rounded-full border border-white z-10 overflow-hidden shadow-sm flex">
                {renderCollageItem(displayMembers[2], "w-full h-full")}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="absolute left-[10px] top-0 w-[20px] h-[20px] rounded-full border border-white z-30 overflow-hidden shadow-sm flex">
              {renderCollageItem(displayMembers[0], "w-full h-full")}
            </div>
            {displayMembers.length > 1 && (
              <div className="absolute left-0 bottom-0 w-[20px] h-[20px] rounded-full border border-white z-20 overflow-hidden shadow-sm flex">
                {renderCollageItem(displayMembers[1], "w-full h-full")}
              </div>
            )}
            {displayMembers.length > 2 && (
              <div className="absolute right-0 bottom-0 w-[20px] h-[20px] rounded-full border border-white z-10 overflow-hidden shadow-sm flex">
                {renderCollageItem(displayMembers[2], "w-full h-full")}
              </div>
            )}
          </>
        )}
      </span>
    );
  }

  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      <EmployeeAvatar
        name={name}
        size={SIZES[size]}
        avatarUrl={src}
        avatarPresetId={avatarPresetId}
        className="ring-0"
      />
      {showPresence && (
        <span
          className={`absolute bottom-0 right-0 ${DOT[size]} rounded-full ring-2 ring-white ${online ? "bg-[#22C55E]" : "bg-[#9CA3AF]"
            }`}
        />
      )}
    </span>
  );
};

export const PresenceDot: React.FC<{ online?: boolean; className?: string }> = ({
  online,
  className = "",
}) => (
  <span
    className={`inline-block w-2.5 h-2.5 rounded-full ring-2 ring-white ${online ? "bg-[#22C55E]" : "bg-[#9CA3AF]"
      } ${className}`}
  />
);
