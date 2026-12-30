import React, { useEffect, useRef, useState } from "react";
import { useChat } from "../../contexts/ChatContext";
import type { ChatMessage } from "../../types/chat.types";

type Reaction = ChatMessage["reactions"][number];

/** Pops when it is added or its count changes, not when the chat is first opened. */
const Chip: React.FC<{ reaction: Reaction; mine: boolean; live: boolean; onClick: () => void }> = ({ reaction, mine, live, onClick }) => {
  const count = reaction.count ?? 1;
  const [first] = useState({ count, live });
  const changed = useRef(false);
  if (count !== first.count) changed.current = true;
  return (
    <button type="button" aria-label={`${reaction.emoji} ${count}`} aria-pressed={mine} onClick={onClick} className="tc-react">
      <span key={count} data-emoji={reaction.emoji} className={`tc-react-emoji ${first.live || changed.current ? "tc-react-pop" : ""}`}>
        {reaction.emoji}
      </span>
      {count > 1 && <span>{count}</span>}
    </button>
  );
};

export const Reactions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { reactToMessage } = useChat();
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
  }, []);

  if (message.reactions.length === 0) return null;

  return (
    <div className={`tc-reacts ${isOwn ? "self-start ml-2" : "self-end mr-2"}`}>
      {message.reactions.map((r) => (
        <Chip
          key={r.emoji}
          reaction={r}
          mine={!!message.myReactions?.includes(r.emoji)}
          live={live.current}
          onClick={() => void reactToMessage(message.id, r.emoji)}
        />
      ))}
    </div>
  );
};
