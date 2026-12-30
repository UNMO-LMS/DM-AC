import React from "react";
import { Users } from "lucide-react";
import { ChatAvatar } from "./ChatAvatar";
import type { ChatParticipant } from "../../types/chat.types";

interface Props {
  people: ChatParticipant[];
  text: string;
  onToggle: (people: ChatParticipant[], label: string) => void;
}

const chip = "h-[25px] shrink-0 flex items-center gap-1.5 rounded-full pl-1 pr-2.5 text-[10px] font-medium border transition-colors duration-150";
const idle = "bg-white border-[var(--tc-border)] text-[var(--tc-text)] hover:bg-[var(--tc-input)]";
const picked = "bg-[var(--tc-primary-soft)] border-[var(--tc-outgoing-border)] text-[var(--tc-primary)] font-semibold";

export const MentionToolbar: React.FC<Props> = ({ people, text, onToggle }) => (
  <div className="mx-3 lg:mx-[19px] mt-2 h-[37px] flex items-center gap-1.5 px-1.5 overflow-x-auto tc-scroll rounded-[7px] border border-[var(--tc-border)] bg-[var(--tc-canvas)]">
    {people.length === 0 && (
      <span className="px-1 text-[10px] text-[var(--tc-muted)] whitespace-nowrap">No other members to mention yet</span>
    )}
    {people.length > 1 && (
      <button
        type="button"
        aria-pressed={text.includes("@all")}
        onClick={() => onToggle(people, "all")}
        className={`${chip} ${text.includes("@all") ? picked : idle}`}
      >
        <span className="w-[18px] h-[18px] rounded-full bg-[var(--tc-border)] text-[var(--tc-text)] flex items-center justify-center">
          <Users className="w-2.5 h-2.5" />
        </span>
        @all
      </button>
    )}
    {people.map((p) => {
      const on = text.includes(`@${p.fullName}`);
      return (
        <button
          key={p.userId}
          type="button"
          title={p.fullName}
          aria-pressed={on}
          onClick={() => onToggle([p], p.fullName)}
          className={`${chip} ${on ? picked : idle}`}
        >
          <ChatAvatar
            name={p.fullName}
            src={p.profileImage}
            avatarPresetId={p.avatarPresetId}
            size="sm"
            className="[&>:first-child]:!w-[18px] [&>:first-child]:!h-[18px] [&>:first-child]:!text-[8px]"
          />
          @{p.fullName.split(" ")[0]}
        </button>
      );
    })}
  </div>
);
