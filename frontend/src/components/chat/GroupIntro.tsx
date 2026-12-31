import React from "react";
import { Info, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { uniquePeople } from "./uniquePeople";

const pill = "max-w-[85%] text-center leading-snug text-[length:var(--tc-text-body)] bg-[var(--tc-surface)] border border-[var(--tc-divider)] rounded-xl px-3 py-1.5 shadow-xs";

/** Notice at the top of a group thread: the group, its members, and where to read more. */
export const GroupIntro: React.FC<{ onShowInfo?: () => void }> = ({ onShowInfo }) => {
  const { activeConversation, participants, currentUserId } = useChat();
  if (activeConversation?.type !== "group") return null;

  const others = uniquePeople(participants).filter((p) => String(p.userId) !== String(currentUserId));
  const names = ["You", ...others.map((p) => p.fullName)];

  return (
    <div className="flex flex-col items-center gap-2 mb-4">
      <div className={`${pill} text-[var(--tc-heading)] font-semibold`}>
        <Users className="inline w-3.5 h-3.5 mr-1.5 align-[-3px] text-[var(--tc-primary)]" />
        Group &ldquo;{activeConversation.displayName}&rdquo; was created
      </div>
      {others.length > 0 && (
        <div className={`${pill} text-[var(--tc-muted)]`}>
          Members added ({names.length}): {names.join(", ")}
        </div>
      )}
      <div className={`${pill} text-[var(--tc-muted)]`}>
        <Info className="inline w-3.5 h-3.5 mr-1.5 align-[-3px]" />
        Only members of this group can chat here.
        {onShowInfo && (
          <button type="button" onClick={onShowInfo} className="ml-1 font-semibold text-[var(--tc-primary)] cursor-pointer hover:underline">
            Tap to learn more
          </button>
        )}
      </div>
    </div>
  );
};
