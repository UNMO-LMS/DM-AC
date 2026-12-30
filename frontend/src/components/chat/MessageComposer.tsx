import React, { useCallback, useRef, useState } from "react";
import { Button, Input, Popover, Tooltip } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { Mic, Paperclip, Send, Smile, Square } from "lucide-react";
import { useVoiceRecorder } from "./useVoiceRecorder";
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
  const areaRef = useRef<TextAreaRef>(null);
  const textArea = () => areaRef.current?.resizableTextArea?.textArea;
  const fileRef = useRef<HTMLInputElement>(null);

  const { results, debouncedSearch, sectionLabel } = useMentionSearch(participants, currentUserId);

  const voice = useVoiceRecorder(addAttachment, activeConversationId);

  const closeMention = () => {
    setMentionQuery(null);
    setMentionTrigger(null);
    setMentionStart(-1);
    setHighlightedIndex(0);
  };

  const handleChange = (val: string) => {
    setText(val);
    const el = textArea();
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
    const el = textArea();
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
    textArea()?.focus();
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
    textArea()?.focus();
  };

  if (!activeConversationId) return null;

  return (
    <div className={`shrink-0 bg-white border-t border-[var(--tc-border)] relative ${fullPage ? "md:pr-[92px]" : ""}`}>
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
            <Popover
              open={emojiOpen}
              onOpenChange={setEmojiOpen}
              trigger="click"
              placement="topLeft"
              content={<EmojiPicker onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />}
            >
              <Button type="text" size="small" aria-label="Emojis" icon={<Smile className="w-[15px] h-[15px]" strokeWidth={1.8} />} />
            </Popover>
            <Tooltip title="Attach file">
              <Button
                type="text"
                size="small"
                aria-label="Attach file"
                icon={<Paperclip className="w-[15px] h-[15px]" strokeWidth={1.8} />}
                onClick={() => fileRef.current?.click()}
              />
            </Tooltip>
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
            <Input.TextArea
              ref={areaRef}
              value={text}
              onChange={(e) => handleChange(e.target.value)}
              onKeyDown={handleKeyDown}
              autoSize={{ minRows: 1, maxRows: 5 }}
              aria-label="Message"
              placeholder={
                isDirect
                  ? `Message ${activeConversation!.displayName}...`
                  : others[0]
                    ? `Hey @${others[0].fullName.split(" ")[0]}`
                    : "Write a message..."
              }
              className="!rounded-[18px] !bg-[var(--tc-input)] !px-[13px] !py-[6px] !leading-4 focus:!bg-[var(--tc-surface)]"
            />
          </div>

          <Tooltip title={voice.recording ? "Stop and attach" : "Record voice message"}>
            <Button
              type="text"
              shape="circle"
              danger={voice.recording}
              aria-label={voice.recording ? "Stop recording" : "Record voice message"}
              aria-pressed={voice.recording}
              icon={voice.recording ? <Square className="w-3 h-3 animate-pulse" /> : <Mic className="w-[15px] h-[15px]" strokeWidth={1.8} />}
              onClick={() => void voice.toggle()}
            />
          </Tooltip>

          <Button
            type="primary"
            shape="circle"
            aria-label="Send message"
            icon={<Send className="w-3.5 h-3.5" strokeWidth={1.8} />}
            disabled={!text.trim() && pendingAttachments.length === 0}
            onClick={handleSend}
          />
      </div>
    </div>
  );
};
