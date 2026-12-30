import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Paperclip, Send, Smile } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { useMentionSearch } from "../../hooks/useMentionSearch";
import { AttachmentPreview } from "./AttachmentPreview";
import { EmojiPicker } from "./EmojiPicker";
import { MentionDropdown } from "./MentionDropdown";
import { MentionToolbar } from "./MentionToolbar";
import { uniquePeople } from "./uniquePeople";
import { ReplyPreviewStrip } from "./ReplyPreviewStrip";
import type { ChatParticipant, MentionResult } from "../../types/chat.types";

export const MessageComposer: React.FC<{ fullPage?: boolean }> = ({ fullPage }) => {
  const {
    sendMessage,
    addAttachment,
    activeConversation,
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

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 96)}px`;
  }, [text, activeConversationId]);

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

  const others = uniquePeople(participants).filter((p) => p.userId !== currentUserId);
  const isDirect = activeConversation?.type === "direct";

  const toggleChip = (people: ChatParticipant[], label: string) => {
    const tag = `@${label}`;
    const ids = people.map((p) => p.userId);
    if (text.includes(tag)) {
      setText((t) => t.split(`${tag} `).join("").split(tag).join(""));
      setMentionUserIds((current) => current.filter((id) => !ids.includes(id)));
    } else {
      setText((t) => `${t}${t && !/\s$/.test(t) ? " " : ""}${tag} `);
      setMentionUserIds((current) => [...new Set([...current, ...ids])]);
    }
    closeMention();
    inputRef.current?.focus();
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
    const idsToSend = mentionUserIds.filter((id) => {
      const person = participants.find((p) => p.userId === id);
      return !!person && (textToSend.includes("@all") || textToSend.includes(`@${person.fullName}`));
    });
    // Clear input immediately for instant feel
    setText("");
    setMentionUserIds([]);
    closeMention();
    await sendMessage(textToSend, { mentionUserIds: idsToSend });
  }, [activeConversationId, sendMessage, text, mentionUserIds, participants]);

  const insertEmoji = (emoji: string) => {
    setText((t) => t + emoji);
    inputRef.current?.focus();
  };

  if (!activeConversationId) return null;

  return (
    <div className={`shrink-0 bg-white border-t border-[#E9EBEF] relative ${fullPage ? "md:pr-[92px]" : ""}`}>
      {!isDirect && <MentionToolbar people={others} text={text} onToggle={toggleChip} />}
      <ReplyPreviewStrip />
      <AttachmentPreview />

      <div className={`min-h-[44px] flex items-end gap-2.5 pl-3 lg:pl-[17px] py-[7px] pr-3 lg:pr-[17px]`}>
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

          <div className="h-[30px] flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className="w-[25px] h-[25px] rounded-md flex items-center justify-center text-[#586273] hover:bg-[#F3F4F6] transition-colors duration-150"
              title="Emojis"
            >
              <Smile className="w-[15px] h-[15px]" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-[25px] h-[25px] rounded-md flex items-center justify-center text-[#586273] hover:bg-[#F3F4F6] transition-colors duration-150"
              title="Attach file"
            >
              <Paperclip className="w-[15px] h-[15px]" strokeWidth={1.8} />
            </button>
          </div>

          <div className="flex-1 min-w-0 relative flex">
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
              placeholder={
                isDirect
                  ? `Message ${activeConversation!.displayName}...`
                  : others[0]
                    ? `Hey @${others[0].fullName.split(" ")[0]}`
                    : "Write a message..."
              }
              rows={1}
              className="block w-full min-h-[30px] max-h-24 resize-none rounded-[18px] border border-[#E9ECF0] bg-[#F3F5F7] px-[13px] py-[6px] text-[11px] leading-4 text-[#303640] placeholder:text-[#697386] outline-none transition-[border-color,box-shadow,background-color] duration-150 focus:bg-white focus:border-[#D6DCE5] focus:shadow-[0_0_0_2px_rgba(169,27,39,0.05)]"
            />
          </div>

          <button
            type="button"
            disabled
            aria-label="Voice message (not available yet)"
            title="Voice messages are not available yet"
            className="w-[25px] h-[30px] shrink-0 flex items-center justify-center text-[#586273] opacity-50 cursor-not-allowed"
          >
            <Mic className="w-[15px] h-[15px]" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={handleSend}
            disabled={!text.trim() && pendingAttachments.length === 0}
            className="w-[29px] h-[29px] mb-px shrink-0 rounded-full bg-[#A8101B] text-white flex items-center justify-center transition-all duration-150 hover:bg-[#8F0E18] hover:scale-[1.04] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] disabled:cursor-not-allowed disabled:hover:scale-100"
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" strokeWidth={1.8} />
          </button>
      </div>
    </div>
  );
};
