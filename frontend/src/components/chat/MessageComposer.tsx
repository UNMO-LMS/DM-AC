import React, { useCallback, useRef, useState } from "react";
import { Paperclip, Send, Smile } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { useMentionSearch } from "../../hooks/useMentionSearch";
import { AttachmentPreview } from "./AttachmentPreview";
import { EmojiPicker } from "./EmojiPicker";
import { MentionDropdown } from "./MentionDropdown";
import { ReplyPreviewStrip } from "./ReplyPreviewStrip";
import type { MentionResult } from "../../types/chat.types";

export const MessageComposer: React.FC = () => {
  const {
    sendMessage,
    addAttachment,
    activeConversationId,
    participants,
    pendingAttachments,
    currentUserId,
  } = useChat();
  const [text, setText] = useState("");
  const [mentionUserIds, setMentionUserIds] = useState<number[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [_mentionTrigger, setMentionTrigger] = useState<"@" | "#" | null>(null);
  const [mentionStart, setMentionStart] = useState(-1);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { results, debouncedSearch, sectionLabel } = useMentionSearch(participants, currentUserId);

  const closeMention = () => {
    setMentionQuery(null);
    setMentionTrigger(null);
    setMentionStart(-1);
    setHighlightedIndex(0);
  };

  const handleChange = (val: string) => {
    setText(val);
    const el = inputRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const atMatch = before.match(/@([\w-]*)$/);
    const hashMatch = before.match(/#([\w-]*)$/);

    if (atMatch) {
      setMentionStart(pos - atMatch[0].length);
      setMentionTrigger("@");
      setMentionQuery(atMatch[1]);
      debouncedSearch(atMatch[1], "@");
      setHighlightedIndex(0);
    } else if (hashMatch) {
      setMentionStart(pos - hashMatch[0].length);
      setMentionTrigger("#");
      setMentionQuery(hashMatch[1]);
      debouncedSearch(hashMatch[1], "#");
      setHighlightedIndex(0);
    } else {
      closeMention();
    }
  };

  const insertMention = (item: MentionResult) => {
    if (mentionStart < 0) return;
    const el = inputRef.current;
    const pos = el?.selectionStart ?? text.length;
    const before = text.slice(0, mentionStart);
    const after = text.slice(pos);
    let insert = "";
    if (item.type === "user") {
      insert = `@${item.label} `;
      if (item.userId) setMentionUserIds((ids) => [...new Set([...ids, item.userId!])]);
    } else {
      insert = `#${item.label} `;
    }
    const next = before + insert + after;
    setText(next);
    closeMention();
    requestAnimationFrame(() => {
      el?.focus();
      const caret = before.length + insert.length;
      el?.setSelectionRange(caret, caret);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mentionQuery !== null && results.length) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.min(i + 1, results.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(results[highlightedIndex]);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = useCallback(async () => {
    if (!activeConversationId) return;
    const textToSend = text;
    // Clear input immediately for instant feel
    setText("");
    setMentionUserIds([]);
    closeMention();
    await sendMessage(textToSend, { mentionUserIds });
  }, [activeConversationId, sendMessage, text, mentionUserIds]);

  const insertEmoji = (emoji: string) => {
    setText((t) => t + emoji);
    inputRef.current?.focus();
  };

  if (!activeConversationId) return null;

  return (
    <div className="bg-slate-50/70 px-4 pb-3.5 pt-1.5 relative">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm px-2.5 py-2 flex flex-col gap-1.5 focus-within:border-slate-300 focus-within:ring-2 focus-within:ring-[#A00000]/10 transition-all">
        <ReplyPreviewStrip />
        <AttachmentPreview />
        
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              files.forEach((f) => addAttachment(f));
              e.target.value = "";
            }}
          />

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-700 active:scale-95 transition-all duration-150"
              title="Emojis"
            >
              <Smile className="w-5 h-5" />
            </button>
            
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-700 active:scale-95 transition-all duration-150"
              title="Attach file"
            >
              <Paperclip className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 relative">
            {mentionQuery !== null && (
              <MentionDropdown
                results={results}
                highlightedIndex={highlightedIndex}
                onSelect={insertMention}
                sectionLabel={sectionLabel}
              />
            )}
            {emojiOpen && (
              <div className="absolute bottom-full left-0 mb-2 z-[100]">
                <EmojiPicker onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />
              </div>
            )}
            
            <textarea
              ref={inputRef}
              value={text}
              onChange={(e) => handleChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Write a message…"
              rows={1}
              className="w-full bg-transparent text-slate-900 text-[14px] outline-none placeholder:text-slate-400 px-1.5 py-2 resize-none max-h-32"
              style={{ minHeight: "38px" }}
            />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!text.trim() && pendingAttachments.length === 0}
            className="w-9 h-9 rounded-xl bg-[#A00000] hover:bg-[#8A0000] active:scale-95 flex items-center justify-center transition-all duration-150 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:scale-100 shrink-0 shadow-xs text-white"
            aria-label="Send message"
          >
            <Send className="w-4 h-4 ml-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
