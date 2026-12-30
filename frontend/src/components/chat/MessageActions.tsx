import React, { useState } from "react";
import { Popover } from "antd";
import { ChevronDown, Copy, Forward, Plus, Reply, Trash2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { quoteText } from "./attachments";
import type { ChatMessage } from "../../types/chat.types";

// The server only accepts these reactions.
const QUICK = ["👍", "❤️", "😂", "😮", "🙏"];
const MORE = ["🥳", "😯", "😢", "😊", "😎", "👎", "🔥", "💯", "🎉", "🚀"];

/** One arrow at the end of the name and time line. Every option opens from it on click. */
export const MessageActions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage } = useChat();
  const [open, setOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setShowMore(false);
      setConfirming(false);
    }
  };

  const run = (action: () => void) => () => {
    change(false);
    action();
  };

  const item = (label: string, node: React.ReactNode, onClick: () => void, danger = false) => (
    <button type="button" className={`tc-act ${danger ? "tc-act-danger" : ""}`} onClick={onClick}>
      {node}
      {label}
    </button>
  );

  const content = (
    <div className="tc-actions">
      <div className="grid grid-cols-6 gap-0.5 pb-1.5 mb-1 border-b border-[var(--tc-divider)]">
        {(showMore ? [...QUICK, ...MORE] : QUICK).map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={`React ${emoji}`}
            className={`tc-emoji ${message.myReactions?.includes(emoji) ? "bg-[var(--tc-primary-soft)]" : ""}`}
            onClick={run(() => void reactToMessage(message.id, emoji))}
          >
            {emoji}
          </button>
        ))}
        {!showMore && (
          <button type="button" aria-label="More reactions" className="tc-emoji" onClick={() => setShowMore(true)}>
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {item("Reply", <Reply className="w-3.5 h-3.5" />, run(() =>
        setReplyTo({ messageId: message.id, senderName: message.senderName, content: quoteText(message) })
      ))}
      {item("Copy", <Copy className="w-3.5 h-3.5" />, run(() => void navigator.clipboard?.writeText(message.content || "")))}
      {item("Forward", <Forward className="w-3.5 h-3.5" />, run(() => setForwardModalMessageId(message.id)))}
      {isOwn &&
        (confirming
          ? item("Click again to delete", <Trash2 className="w-3.5 h-3.5" />, run(() => deleteMessage(message.id)), true)
          : item("Delete", <Trash2 className="w-3.5 h-3.5" />, () => setConfirming(true), true))}
    </div>
  );

  return (
    <Popover
      open={open}
      onOpenChange={change}
      trigger="click"
      arrow={false}
      placement={isOwn ? "bottomRight" : "bottomLeft"}
      content={content}
    >
      <button type="button" aria-label="Message options" aria-expanded={open} className="tc-more">
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
    </Popover>
  );
};
