import React, { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { dateSeparatorLabel, shouldGroupMessages } from "../../lib/chatUtils";
import { MessageBubble } from "./MessageBubble";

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

export const MessageList: React.FC = () => {
  const { messages, messagesLoading, currentUserId } = useChat();
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  // Track last seen message ID to detect genuinely new messages vs. silent poll re-renders
  const lastMsgIdRef = useRef<string | null>(null);
  const isInitialLoadRef = useRef(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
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
  }, [messages]);

  if (messagesLoading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  let lastDate = "";

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto px-5 py-5 relative bg-[#F4F5F7] custom-scrollbar"
    >
      {messages.length === 0 ? (
        <div className="h-full flex items-center justify-center text-xs text-slate-500">
          No messages yet. Say hello!
        </div>
      ) : (
        messages.map((msg, idx) => {
          const prev = idx > 0 ? messages[idx - 1] : null;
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
                  <div className="flex justify-center my-4">
                    <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider bg-white px-3.5 py-1 rounded-full border border-slate-200 shadow-xs">
                      {dateSeparatorLabel(msg.createdAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-center my-2.5">
                  <span className="text-[11px] text-slate-600 bg-white/90 px-3 py-1 rounded-full border border-slate-200/80 max-w-[85%] text-center leading-snug">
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
                <div className="flex justify-center my-4">
                  <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider bg-white px-3.5 py-1 rounded-full border border-slate-200 shadow-xs">
                    {dateSeparatorLabel(msg.createdAt)}
                  </span>
                </div>
              )}
              <MessageBubble
                message={msg}
                isOwn={isOwn}
                showHeader={showHeader}
                onJumpTo={(id) => {
                  document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              />
              <div id={`msg-${msg.id}`} />
            </React.Fragment>
          );
        })
      )}
      <div ref={bottomRef} />
    </div>
  );
};
