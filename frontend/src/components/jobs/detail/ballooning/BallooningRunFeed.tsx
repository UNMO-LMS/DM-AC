import React, { useEffect, useRef } from "react";
import { FileText } from "lucide-react";
import { AgentBusyIndicator } from "./ampraAgentChatUi";
import type { RunFeedMessage } from "./ballooningTypes";

// change5: run feed rendered as compact status cards with a coloured left accent

type Props = {
  messages: RunFeedMessage[];
  onRetry?: () => void;
  retryBusy?: boolean;
};

const CARD =
  "select-text cursor-text rounded-lg px-2.5 py-2 text-[10px] leading-snug transition-colors";
const TONE: Record<RunFeedMessage["kind"], string> = {
  default: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  ok: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  busy: "bg-[#F3F4F5] text-[#333] hover:bg-[#ECEDEF]",
  warn: "bg-[#FFF7E6] text-[#7A4B00] hover:bg-[#FFEFD0]",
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
      className="flex min-h-0 flex-1 flex-col gap-[7px] overflow-y-auto px-4 pb-3 pt-2.5"
      data-testid="ballooning-run-feed"
      aria-live="polite"
    >
      {messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div
              key={msg.id}
              className={`${CARD} ${TONE.default}`}
              data-testid="feed-user-message"
            >
              <p>{msg.text}</p>
              {msg.fileName ? (
                <span className="mt-1 inline-flex max-w-full items-center gap-1 text-[9px] font-semibold text-[#555]">
                  <FileText className="h-3 w-3 shrink-0 text-[#A30D19]" aria-hidden />
                  <span className="truncate">{msg.fileName}</span>
                </span>
              ) : null}
            </div>
          );
        }
        return (
          <div
            key={msg.id}
            className={`${CARD} ${TONE[msg.kind]}`}
            data-testid="feed-agent-message"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {msg.kind === "busy" ? <AgentBusyIndicator /> : null}
              <span>{msg.text}</span>
            </span>
            {msg.sub ? <small className="mt-0.5 block text-[9px] font-normal text-[#858585]">{msg.sub}</small> : null}
            {msg.retry && onRetry ? (
              <button
                type="button"
                disabled={retryBusy}
                onClick={onRetry}
                className="mt-1.5 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#202124] hover:border-[#A30D19] disabled:opacity-50"
              >
                Retry extraction
              </button>
            ) : null}
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
};
