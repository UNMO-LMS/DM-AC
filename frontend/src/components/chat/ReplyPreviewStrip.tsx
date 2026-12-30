import React from "react";
import { X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

export const ReplyPreviewStrip: React.FC = () => {
  const { replyTo, setReplyTo } = useChat();
  if (!replyTo) return null;

  return (
    <div className="flex items-center justify-between px-[7px] py-[5px] bg-[#F3F5F8] border-l-[3px] border-[#A91B27] mx-3 lg:mx-[17px] mt-[7px] rounded-[3px]">
      <div className="text-[9.5px] min-w-0">
        <span className="text-[9px] font-bold text-[#A91B27]">{replyTo.senderName}</span>
        <p className="text-[#525B68] truncate max-w-[280px] m-0">{replyTo.content}</p>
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
