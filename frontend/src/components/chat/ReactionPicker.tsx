import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { selectMessage } from "./messageSelection";
import type { ChatMessage } from "../../types/chat.types";

// The server only accepts these reactions.
const QUICK = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F64F}"];
const MORE = ["\u{1F973}", "\u{1F62F}", "\u{1F622}", "\u{1F60A}", "\u{1F60E}", "\u{1F44E}", "\u{1F525}", "\u{1F4AF}", "\u{1F389}", "\u{1F680}"];

/** Emoji bar over the selected message. */
export const ReactionPicker: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { reactToMessage } = useChat();
  const [more, setMore] = useState(false);

  return (
    <div
      className={`tc-picker ${isOwn ? "right-0" : "left-0"}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {(more ? [...QUICK, ...MORE] : QUICK).map((emoji, i) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React ${emoji}`}
          aria-pressed={!!message.myReactions?.includes(emoji)}
          style={{ animationDelay: `${i * 30}ms` }}
          onClick={() => {
            void reactToMessage(message.id, emoji);
            selectMessage(null);
          }}
        >
          {emoji}
        </button>
      ))}
      {!more && (
        <button type="button" aria-label="More reactions" onClick={() => setMore(true)}>
          <Plus className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
