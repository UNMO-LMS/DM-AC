import React, { useState } from "react";
import { Button, Dropdown, Popconfirm, Popover, Tooltip } from "antd";
import { ChevronDown, Copy, Forward, Reply, SmilePlus, Trash2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { quoteText } from "./attachments";
import type { ChatMessage } from "../../types/chat.types";

// The server only accepts these reactions.
const QUICK = ["👍", "❤️", "😂", "😮", "🙏"];
const MORE = ["🥳", "😯", "😢", "😊", "😎", "👎", "🔥", "💯", "🎉", "🚀"];

/** Toolbar under own messages, compact buttons beside incoming ones. Visible on hover, focus or tap. */
export const MessageActions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage } = useChat();
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pinned = moreOpen || menuOpen || confirming;

  const emojiButton = (emoji: string) => (
    <button
      key={emoji}
      type="button"
      aria-label={`React ${emoji}`}
      onClick={() => {
        void reactToMessage(message.id, emoji);
        setMoreOpen(false);
      }}
      className={`w-[21px] h-[21px] rounded-full flex items-center justify-center text-[length:var(--tc-text-title)] hover:bg-[var(--tc-input)] ${
        message.myReactions?.includes(emoji) ? "bg-[var(--tc-primary-soft)]" : ""
      }`}
    >
      {emoji}
    </button>
  );

  const icon = (label: string, node: React.ReactNode, onClick?: () => void) => (
    <Tooltip title={label}>
      <Button type="text" shape="circle" size="small" aria-label={label} icon={node} onClick={onClick} />
    </Tooltip>
  );

  return (
    <div
      className={`absolute z-10 transition-opacity duration-150 ${
        isOwn ? "top-full right-0 pt-1" : "left-full top-1/2 -translate-y-1/2 pl-1.5"
      } ${pinned ? "opacity-100" : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto"}`}
    >
      <div className="h-[27px] flex items-center gap-1 px-1.5 rounded-2xl bg-[var(--tc-surface)] border border-[var(--tc-divider)] shadow-[0_2px_8px_rgba(15,23,42,0.06)] whitespace-nowrap">
        {isOwn && QUICK.map(emojiButton)}
        <Popover
          open={moreOpen}
          onOpenChange={setMoreOpen}
          trigger="click"
          content={<div className="grid grid-cols-5 gap-1">{(isOwn ? MORE : [...QUICK, ...MORE]).map(emojiButton)}</div>}
        >
          <Button type="text" shape="circle" size="small" aria-label="More reactions" icon={<SmilePlus className="w-3 h-3" />} />
        </Popover>
        {icon("Reply", <Reply className="w-3 h-3" />, () =>
          setReplyTo({ messageId: message.id, senderName: message.senderName, content: quoteText(message) })
        )}
        <Dropdown
          open={menuOpen}
          onOpenChange={setMenuOpen}
          trigger={["click"]}
          classNames={{ root: "tc-menu" }}
          menu={{
            items: [
              {
                key: "copy",
                label: "Copy",
                icon: <Copy className="w-3 h-3" />,
                onClick: () => void navigator.clipboard?.writeText(message.content || ""),
              },
              {
                key: "forward",
                label: "Forward",
                icon: <Forward className="w-3 h-3" />,
                onClick: () => setForwardModalMessageId(message.id),
              },
            ],
          }}
        >
          <Button type="text" shape="circle" size="small" aria-label="Message actions" icon={<ChevronDown className="w-3 h-3" />} />
        </Dropdown>
        {isOwn && (
          <Popconfirm
            title="Delete this message?"
            okText="Delete"
            okButtonProps={{ danger: true }}
            onOpenChange={setConfirming}
            onConfirm={() => deleteMessage(message.id)}
          >
            <Button type="text" shape="circle" size="small" danger aria-label="Delete message" icon={<Trash2 className="w-3 h-3" />} />
          </Popconfirm>
        )}
      </div>
    </div>
  );
};
