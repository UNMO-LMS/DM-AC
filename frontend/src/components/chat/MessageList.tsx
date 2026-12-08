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
      className="flex-1 overflow-y-auto px-6 py-4 relative"
      style={{
        backgroundColor: "#efeae2",
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Cg fill='%23b4a79e' fill-opacity='0.08'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm48 25c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm-43-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm63 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM34 90c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm1-61c3.16 0 5.83-2.1 6.7-5H27.3c.87 2.9 3.54 5 6.7 5zm29 57c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM25 54c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm52-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-52 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm23-17c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-6-24c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm34-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM57 9c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-32 8c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm40 15c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-27-2c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm11 11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm12-4c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm5-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM6 68c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm57-36c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-26 1c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-9 9c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm25-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm16-4c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-32 9c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm18 36c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM25 81c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm14-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm13 13c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-27-2c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm11 11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm12-4c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm16-36c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM5 8c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm36 57c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm10 22c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-25 1c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-9 9c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm25-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm16-4c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-32 9c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm-6-24c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm34-11c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3z'/%3E%3C/g%3E%3C/svg%3E")`,
        backgroundRepeat: "repeat",
      }}
    >
      {messages.length === 0 ? (
        <div className="h-full flex items-center justify-center text-sm text-[#6B7280]">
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
                    <span className="text-xs font-medium text-[#6B7280] uppercase tracking-wide bg-white px-3 py-1 rounded-full border border-[#EEEEEF]">
                      {dateSeparatorLabel(msg.createdAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-center my-2">
                  <span className="text-[11px] text-[#6B7280] bg-white/70 backdrop-blur-sm px-3 py-1.5 rounded-full border border-[#EEEEEF] shadow-sm max-w-[85%] text-center leading-snug">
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
                  <span className="text-xs font-medium text-[#6B7280] uppercase tracking-wide bg-white px-3 py-1 rounded-full border border-[#EEEEEF]">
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
