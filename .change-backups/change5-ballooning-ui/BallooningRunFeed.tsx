import React, { useEffect, useRef } from "react";
import {
  AGENT_BUBBLE_CLASS,
  AmpraAgentAvatar,
  AgentBusyIndicator,
  USER_BUBBLE_CLASS,
  UserFileChip,
} from "./ampraAgentChatUi";
import type { RunFeedMessage } from "./ballooningTypes";

type Props = {
  messages: RunFeedMessage[];
  onRetry?: () => void;
  retryBusy?: boolean;
};

export const BallooningRunFeed: React.FC<Props> = ({ messages, onRetry, retryBusy }) => {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = endRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [messages]);

  return (
    <div
      className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 py-3 min-h-0"
      data-testid="ballooning-run-feed"
      aria-live="polite"
    >
      {messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div key={msg.id} className="flex justify-end items-end" data-testid="feed-user-message">
              <div className={`max-w-[85%] text-sm leading-relaxed ${USER_BUBBLE_CLASS}`}>
                <p>{msg.text}</p>
                {msg.fileName ? (
                  <div className="mt-1.5">
                    <UserFileChip fileName={msg.fileName} />
                  </div>
                ) : null}
              </div>
            </div>
          );
        }
        return (
          <div key={msg.id} className="flex justify-start items-end" data-testid="feed-agent-message">
            <AmpraAgentAvatar />
            <div
              className={`max-w-[85%] text-sm leading-relaxed ${AGENT_BUBBLE_CLASS} ${
                msg.kind === "warn" ? "border-l-[3px] border-l-[#b26a00] dark:border-l-[#e0a040]" : ""
              } ${msg.kind === "ok" ? "border-l-[3px] border-l-[#1d7a4d] dark:border-l-[#4cc38a]" : ""}`}
            >
              <span className="inline-flex items-center gap-1.5">
                {msg.kind === "busy" ? <AgentBusyIndicator /> : null}
                <span>{msg.text}</span>
              </span>
              {msg.sub ? (
                <small className="mt-1 block text-[11px] text-[#756f6b] dark:text-[#a39a95]">{msg.sub}</small>
              ) : null}
              {msg.retry && onRetry ? (
                <button
                  type="button"
                  disabled={retryBusy}
                  onClick={onRetry}
                  className="mt-2 rounded-lg border border-[#e6e1dd] bg-white px-2.5 py-1 text-xs font-semibold hover:outline hover:outline-1 hover:outline-[#A00000] disabled:opacity-50 dark:border-[#332e2c] dark:bg-[#161413] dark:text-[#f1ece9]"
                >
                  Retry extraction
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
};
