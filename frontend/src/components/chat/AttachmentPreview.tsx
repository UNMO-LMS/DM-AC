import React from "react";
import { X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

export const AttachmentPreview: React.FC = () => {
  const { pendingAttachments, removeAttachment } = useChat();
  if (!pendingAttachments.length) return null;

  return (
    <div className="flex flex-wrap gap-2 px-4 pt-2">
      {pendingAttachments.map((a, i) => (
        <div key={i} className="relative flex items-center gap-2 bg-[#F7F7F8] rounded-xl px-3 py-2 text-sm">
          {a.previewUrl ? (
            <img src={a.previewUrl} alt="" className="w-10 h-10 rounded-lg object-cover" />
          ) : (
            <span>📎</span>
          )}
          <span className="max-w-[120px] truncate text-[#1A1A1A]">{a.file.name}</span>
          <button type="button" onClick={() => removeAttachment(i)} className="text-[#6B7280] hover:text-[#1A1A1A]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
