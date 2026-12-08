import React from "react";
import { X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

export const ReplyPreviewStrip: React.FC = () => {
  const { replyTo, setReplyTo } = useChat();
  if (!replyTo) return null;

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-[#F7F7F8] border-l-2 border-[#A00000] mx-4 mt-2 rounded-r-md">
      <div className="text-sm min-w-0">
        <span className="font-semibold text-[#A00000]">{replyTo.senderName}</span>
        <p className="text-[#6B7280] truncate max-w-[280px]">{replyTo.content}</p>
      </div>
      <button
        type="button"
        onClick={() => setReplyTo(null)}
        className="text-[#6B7280] hover:text-[#1A1A1A] p-1 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
