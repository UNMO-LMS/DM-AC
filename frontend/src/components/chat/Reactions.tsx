import React, { useEffect, useRef, useState } from "react";
import { Popover } from "antd";
import { useChat } from "../../contexts/ChatContext";
import type { ChatMessage } from "../../types/chat.types";

type Reaction = ChatMessage["reactions"][number];

/** Pops when it is added or its count changes, not when the chat is first opened. */
const Chip: React.FC<{ reaction: Reaction; live: boolean }> = ({ reaction, live }) => {
  const count = reaction.count ?? 1;
  const [first] = useState({ count, live });
  const changed = useRef(false);
  if (count !== first.count) changed.current = true;
  return (
    <span className="tc-react">
      <span key={count} data-emoji={reaction.emoji} className={`tc-react-emoji ${first.live || changed.current ? "tc-react-pop" : ""}`}>
        {reaction.emoji}
      </span>
      {count > 1 && <span>{count}</span>}
    </span>
  );
};

/** A click on the pill lists who reacted. Only your own row can remove a reaction. */
export const Reactions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { reactToMessage, activeConversation } = useChat();
  const [open, setOpen] = useState(false);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
  }, []);

  if (message.reactions.length === 0) return null;

  // The server sends counts only, so another person can be named in a direct chat alone.
  const directName = activeConversation?.type === "group" ? undefined : activeConversation?.otherParticipants[0]?.fullName;

  const list = (
    <div className="tc-who" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      {message.reactions.map((r) => {
        const mine = !!message.myReactions?.includes(r.emoji);
        const others = (r.count ?? 1) - (mine ? 1 : 0);
        return (
          <React.Fragment key={r.emoji}>
            {mine && (
              <button
                type="button"
                className="tc-who-row tc-who-mine"
                onClick={() => {
                  setOpen(false);
                  void reactToMessage(message.id, r.emoji);
                }}
              >
                <span>{r.emoji}</span>
                <span className="flex-1 font-semibold">You</span>
                <span className="text-[var(--tc-primary)]">Remove</span>
              </button>
            )}
            {others > 0 && (
              <div className="tc-who-row">
                <span>{r.emoji}</span>
                <span className="flex-1 truncate">{directName ?? (others === 1 ? "1 other person" : `${others} others`)}</span>
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen} trigger="click" arrow={false} placement={isOwn ? "bottomLeft" : "bottomRight"} content={list}>
      <button type="button" aria-label="See reactions" aria-expanded={open} className={`tc-reacts ${isOwn ? "self-start ml-2" : "self-end mr-2"}`}>
        {message.reactions.map((r) => (
          <Chip key={r.emoji} reaction={r} live={live.current} />
        ))}
      </button>
    </Popover>
  );
};
