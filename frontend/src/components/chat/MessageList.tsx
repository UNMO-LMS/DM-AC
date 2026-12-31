import React, { useEffect, useRef } from "react";
import { useChat } from "../../contexts/ChatContext";
import { dateSeparatorLabel, shouldGroupMessages } from "../../lib/chatUtils";
import { MessageBubble } from "./MessageBubble";
import { MessagesSkeleton } from "./ChatSkeleton";
import { TypingIndicator } from "./TypingIndicator";
import { useTyper } from "../../lib/chatTyping";
import { useHidden } from "./hiddenMessages";
import { GroupIntro } from "./GroupIntro";

/** Detect system/event messages that should render as a centered pill, not a bubble */
function isSystemMessage(content: string): boolean {
  return (
    / added .+ to the group\.?$/.test(content) ||
    / left the group\.?$/.test(content) ||
    / removed .+ from the group\.?$/.test(content) ||
    / renamed the group to .+\.?$/.test(content) ||
    / created (this )?group\.?$/.test(content)
  );
}

export const MessageList: React.FC<{ query?: string; onShowInfo?: () => void }> = ({ query = "", onShowInfo }) => {
  const { messages, messagesPending, currentUserId, activeConversationId } = useChat();
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  // Track last seen message ID to detect genuinely new messages vs. silent poll re-renders
  const lastMsgIdRef = useRef<string | null>(null);
  const isInitialLoadRef = useRef(true);
  // Only the first paint of a chat (right after the shimmer) is staggered.
  const poppedRoomRef = useRef<string | null>(null);
  useEffect(() => {
    if (!messagesPending) poppedRoomRef.current = activeConversationId;
  }, [messagesPending, activeConversationId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, [messagesPending]);

  useEffect(() => {
    if (messagesPending) {
      isInitialLoadRef.current = true;
      return;
    }
    if (messages.length === 0) return;

    const lastMsg = messages[messages.length - 1];
    const newLastId = lastMsg?.id ?? null;
    const hasNewMessages = newLastId !== lastMsgIdRef.current;

    lastMsgIdRef.current = newLastId;

    if (isInitialLoadRef.current) {
      // Always scroll on first load
      isInitialLoadRef.current = false;
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
    } else if (hasNewMessages && nearBottomRef.current) {
      // Only scroll on subsequent updates if user is near the bottom
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, messagesPending]);

  const typer = useTyper(activeConversationId);
  const hidden = useHidden(currentUserId);
  const showTyping = !!typer && !messages.some((m) => m.id === typer.untilMessageId);
  useEffect(() => {
    if (showTyping && nearBottomRef.current) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [showTyping]);

  if (messagesPending) return <MessagesSkeleton />;

  const needle = query.trim().toLowerCase();
  const shown = messages.filter((m) => !hidden.has(m.id));
  const visible = needle
    ? shown.filter((m) => [m.content, ...m.attachments.map((a) => a.fileName)].join(" ").toLowerCase().includes(needle))
    : shown;

  let lastDate = "";

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto px-3 lg:px-[18px] pt-4 pb-10 relative tc-scroll"
    >
      {!needle && <GroupIntro onShowInfo={onShowInfo} />}
      {needle && visible.length === 0 ? (
        <div className="h-full flex items-center justify-center text-[length:var(--tc-text-body)] text-[var(--tc-muted)]">No matching messages</div>
      ) : shown.length === 0 ? (
        <div className="py-10 flex items-center justify-center text-[length:var(--tc-text-body)] text-slate-500">
          No messages yet. Say hello!
        </div>
      ) : (
        visible.map((msg, idx) => {
          const prev = idx > 0 ? visible[idx - 1] : null;
          const d = new Date(msg.createdAt).toDateString();
          const showDate = d !== lastDate;
          if (showDate) lastDate = d;
          const showHeader = !shouldGroupMessages(prev, msg);
          const currentUserKey = currentUserId != null ? String(currentUserId) : null;
          const isOwn = currentUserKey !== null && msg.senderId === currentUserKey;

          // System event messages render as centered pill, not a chat bubble
          if (isSystemMessage(msg.content)) {
            return (
              <React.Fragment key={msg.id}>
                {showDate && (
                  <div className="flex justify-center mb-[15px] first:mt-0 mt-3">
                    <span className="h-[21px] flex items-center text-[length:var(--tc-text-meta)] font-medium text-[var(--tc-muted)] uppercase bg-white px-2.5 rounded-xl border border-[var(--tc-divider)]">
                      {dateSeparatorLabel(msg.createdAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-center my-2.5">
                  <span className="text-[length:var(--tc-text-meta)] text-[var(--tc-muted)] bg-white px-2.5 py-1 rounded-xl border border-[var(--tc-divider)] max-w-[85%] text-center leading-snug">
                    {msg.content}
                  </span>
                </div>
                <div id={`msg-${msg.id}`} />
              </React.Fragment>
            );
          }

          return (
            <React.Fragment key={msg.id}>
              {showDate && (
                <div className="flex justify-center mb-[15px] first:mt-0 mt-3">
                  <span className="h-[21px] flex items-center text-[length:var(--tc-text-meta)] font-medium text-[var(--tc-muted)] uppercase bg-white px-2.5 rounded-xl border border-[var(--tc-divider)]">
                    {dateSeparatorLabel(msg.createdAt)}
                  </span>
                </div>
              )}
              <MessageBubble
                message={msg}
                isOwn={isOwn}
                showHeader={showHeader}
                enterDelay={poppedRoomRef.current === activeConversationId ? 0 : Math.max(0, idx - Math.max(0, visible.length - 6)) * 90}
                onJumpTo={(id) => {
                  document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              />
              <div id={`msg-${msg.id}`} />
            </React.Fragment>
          );
        })
      )}
      {showTyping && !needle && <TypingIndicator name={typer!.name} />}
      <div ref={bottomRef} />
    </div>
  );
};
