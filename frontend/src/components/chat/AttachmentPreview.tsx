import React from "react";
import { X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

export const AttachmentPreview: React.FC = () => {
  const { pendingAttachments, removeAttachment } = useChat();
  if (!pendingAttachments.length) return null;

  return (
    <div className="flex flex-wrap gap-2 px-3 lg:px-[17px] pt-[7px]">
      {pendingAttachments.map((a, i) => (
        <div key={i} className="relative flex items-center gap-2 bg-[var(--tc-canvas)] border border-[var(--tc-border)] rounded-[10px] px-2 py-1.5 text-[length:var(--tc-text-small)] font-semibold">
          {a.previewUrl ? (
            <img src={a.previewUrl} alt="" className="w-[25px] h-[25px] rounded-md object-cover" />
          ) : (
            <span>📎</span>
          )}
          <span className="max-w-[120px] truncate text-[var(--tc-heading)]">{a.file.name}</span>
          <button type="button" onClick={() => removeAttachment(i)} className="text-[var(--tc-muted)] hover:text-[var(--tc-heading)]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
