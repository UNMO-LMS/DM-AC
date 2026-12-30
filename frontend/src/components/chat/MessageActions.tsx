import React, { useRef, useState } from "react";
import { Button, Modal, Popover } from "antd";
import { ChevronDown, CircleCheck, Copy, Forward, Plus, Reply, Trash2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { quoteText } from "./attachments";
import { hideForMe } from "./hiddenMessages";
import { selectMessage } from "./messageSelection";
import type { ChatMessage } from "../../types/chat.types";

// The server only accepts these reactions.
const QUICK = ["👍", "❤️", "😂", "😮", "🙏"];
const MORE = ["🥳", "😯", "😢", "😊", "😎", "👎", "🔥", "💯", "🎉", "🚀"];

/** One arrow at the end of the name and time line. Every option opens from it on click. */
export const MessageActions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage, currentUserId } = useChat();
  const [open, setOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const arrowRef = useRef<HTMLButtonElement>(null);
  // Inside the floating widget the alert must stay in it, or the outside-click handler closes the chat.
  const alertContainer = () => arrowRef.current?.closest<HTMLElement>(".tc-floating") ?? document.body;

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setShowMore(false);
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

      {item("Select", <CircleCheck className="w-3.5 h-3.5" />, run(() => selectMessage(message.id)))}
      {item("Reply", <Reply className="w-3.5 h-3.5" />, run(() =>
        setReplyTo({ messageId: message.id, senderName: message.senderName, content: quoteText(message) })
      ))}
      {item("Copy", <Copy className="w-3.5 h-3.5" />, run(() => void navigator.clipboard?.writeText(message.content || "")))}
      {item("Forward", <Forward className="w-3.5 h-3.5" />, run(() => setForwardModalMessageId(message.id)))}
      {item("Delete", <Trash2 className="w-3.5 h-3.5" />, run(() => setConfirming(true)), true)}
    </div>
  );

  const choose = (action: () => void) => () => {
    setConfirming(false);
    action();
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={change}
        trigger="click"
        arrow={false}
        placement={isOwn ? "bottomRight" : "bottomLeft"}
        content={content}
      >
        <button ref={arrowRef} type="button" aria-label="Message options" aria-expanded={open} className="tc-more">
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </Popover>

      <Modal
        open={confirming}
        title="Delete message?"
        width={300}
        centered
        footer={null}
        closable={false}
        getContainer={alertContainer}
        onCancel={() => setConfirming(false)}
      >
        <div className="flex flex-col gap-2 pt-1">
          {isOwn && (
            <Button type="primary" danger block onClick={choose(() => void deleteMessage(message.id))}>
              Delete for everyone
            </Button>
          )}
          <Button danger block onClick={choose(() => hideForMe(currentUserId, message.id))}>
            Delete for me
          </Button>
          <Button block onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  );
};
