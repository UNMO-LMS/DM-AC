import React from "react";
import { Button } from "antd";
import { X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

export const ReplyPreviewStrip: React.FC = () => {
  const { replyTo, setReplyTo } = useChat();
  if (!replyTo) return null;

  return (
    <div className="flex items-center justify-between px-[7px] py-[5px] bg-[var(--tc-input)] border-l-[3px] border-[var(--tc-primary)] mx-3 lg:mx-[17px] mt-[7px] rounded-[3px]">
      <div className="text-[length:var(--tc-text-small)] min-w-0">
        <span className="text-[length:var(--tc-text-meta)] font-bold text-[var(--tc-primary)]">{replyTo.senderName}</span>
        <p className="text-[var(--tc-muted)] truncate max-w-[280px] m-0">{replyTo.content}</p>
      </div>
      <Button type="text" size="small" aria-label="Cancel reply" icon={<X className="w-3.5 h-3.5" />} onClick={() => setReplyTo(null)} />
    </div>
  );
};
