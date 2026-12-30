import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CheckCheck, Download, FileText } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { formatChatTime } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { VoiceMessage } from "./VoiceMessage";
import { MessageActions } from "./MessageActions";
import { DeletedMessage } from "./DeletedMessage";
import { fileUrl, isAudio, quoteText } from "./attachments";
import { api } from "../../lib/api";
import type { ChatMessage } from "../../types/chat.types";

interface Props {
  message: ChatMessage;
  isOwn: boolean;
  showHeader: boolean;
  onJumpTo?: (id: string) => void;
}

function ReadReceipt({ status }: { status?: ChatMessage["status"] | null }) {
  if (status === "delivered") return <CheckCheck className="w-3 h-3 text-[var(--tc-muted)]" />;
  if (status === "read") return <CheckCheck className="w-3 h-3 text-[var(--tc-read)]" />;
  return <Check className="w-3 h-3 text-[var(--tc-muted)]" />;
}

export const MessageBubble: React.FC<Props> = ({ message, isOwn, showHeader, onJumpTo }) => {
  const navigate = useNavigate();
  const { reactToMessage, participants, messages } = useChat();
  const senderRole = participants.find((p) => String(p.userId) === message.senderId)?.role;
  const target = messages.find((m) => m.id === message.replyToMessageId);
  const quoted = target?.isDeleted ? "This message was deleted" : message.replyToMessageBody || quoteText(target);
  const [resolving, setResolving] = useState(false);

  const isForwarded = message.content.startsWith("Forwarded:");

  const navigateHashtag = async (ref: string) => {
    if (resolving) return;
    const upper = ref.toUpperCase();
    setResolving(true);
    try {
      if (upper.startsWith("PO")) {
        const res = await api.get("/api/purchase-order/all");
        const list = res.data?.data ?? [];
        const match = list.find((x: any) => String(x.poNumber || "").toUpperCase() === upper);
        if (match?.id) navigate(`/purchase-orders/edit/${match.id}`);
        else navigate("/purchase-orders");
      } else if (upper.startsWith("SO")) {
        const res = await api.get("/api/sales-orders/all");
        const list = res.data?.orders ?? res.data?.data ?? [];
        const match = list.find(
          (x: any) => String(x.sales_order_number || x.salesOrderNumber || "").toUpperCase() === upper
        );
        if (match?.id) navigate(`/sales-orders/edit/${match.id}`);
        else navigate("/sales-orders");
      } else if (upper.startsWith("QT")) {
        const res = await api.get("/api/quotations/all");
        const list = res.data?.quotations ?? res.data?.data ?? [];
        const match = list.find((x: any) => String(x.quotation_number || "").toUpperCase() === upper);
        if (match?.id) navigate(`/quotations/edit/${match.id}`);
        else navigate("/quotations");
      } else if (upper.startsWith("JOB")) {
        const res = await api.get("/api/jobs/all");
        const list = res.data?.jobs ?? res.data?.data ?? [];
        const match = list.find((x: any) => String(x.job_number || "").toUpperCase() === upper);
        if (match?.id) navigate(`/jobs/edit/${match.id}`);
        else navigate("/jobs");
      }
    } catch {
      // ignore
    } finally {
      setResolving(false);
    }
  };

  const highlightMentions = (text: string) => {
    const names = [...participants.map((p) => p.fullName), "All"]
      .sort((a, b) => b.length - a.length)
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const mention = new RegExp(`(^|\\s)(@(?:${names.join("|")}|[\\w-]+))`, "g");
    // split() with two groups yields [text, space, mention, text, ...]
    return text.split(mention).map((piece, i) =>
      i % 3 === 2 ? (
        <span key={i} className="inline-block text-[length:var(--tc-text-small)] leading-[14px] font-bold text-[var(--tc-primary)] bg-[var(--tc-primary-soft)] rounded-[3px] px-1">
          {piece}
        </span>
      ) : (
        piece
      )
    );
  };

  const renderContent = (content: string) => {
    // Matches #PO-12345, #SO-12345, #QT-12345, #JOB-12345 case-insensitively
    const regex = /(#(?:po|so|qt|job)-[a-z0-9-]+)/gi;
    const parts = content.split(regex);
    return parts.map((part, i) => {
      if (part.match(regex)) {
        const cleanRef = part.replace("#", "");
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigateHashtag(cleanRef);
            }}
            className="inline-flex items-center font-semibold text-[var(--tc-sender)] hover:underline cursor-pointer align-baseline"
          >
            {part.trim()}
          </button>
        );
      }
      return <React.Fragment key={i}>{highlightMentions(part)}</React.Fragment>;
    });
  };

  return (
    <div
      className={`tc-msg flex gap-2 group relative w-full ${
        isOwn ? "flex-row-reverse justify-end" : "justify-start"
      } ${showHeader ? "mt-3" : "mt-1"}`}
    >
      {!isOwn && showHeader && (
        <ChatAvatar
          name={message.senderName}
          src={message.senderAvatarUrl}
          avatarPresetId={message.senderAvatarPresetId}
          size="sm"
          className="h-fit [&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px] [&>:first-child]:!text-[length:var(--tc-text-meta)]"
        />
      )}
      {!isOwn && !showHeader && <div className="w-[22px] shrink-0" />}

      <div className={`relative max-w-[88%] md:max-w-[85%] lg:max-w-[75%] ${isOwn ? "ml-auto" : ""}`}>
        {isForwarded && <p className="text-[length:var(--tc-text-meta)] italic text-[var(--tc-muted)] mb-0.5 ml-1">Forwarded</p>}

        <div tabIndex={0} className={`group relative flex outline-none ${isOwn ? "justify-end" : "justify-start"}`}>
          {message.isDeleted ? (
            <DeletedMessage
              createdAt={message.createdAt}
              isOwn={isOwn}
              senderName={showHeader ? message.senderName : undefined}
            />
          ) : (
          <>
          <div
            className={`relative min-w-0 ${
              isOwn
                ? "bg-[var(--tc-outgoing)] border border-[var(--tc-outgoing-border)] rounded-[10px_10px_3px_10px] px-3 py-2.5"
                : "bg-white border border-[var(--tc-border)] rounded-[9px_9px_9px_2px] px-[11px] py-[9px] min-w-[180px]"
            }`}
          >
            {showHeader && !isOwn && (
              <div className="flex items-baseline gap-1.5 mb-0.5">
                <span className="text-[length:var(--tc-text-body)] leading-[14px] font-bold text-[var(--tc-sender)]">{message.senderName}</span>
                {senderRole && <span className="text-[length:var(--tc-text-meta)] leading-3 capitalize text-[var(--tc-muted)]">{senderRole}</span>}
              </div>
            )}

            {message.replyToMessageId && quoted && (
              <button
                type="button"
                onClick={() => onJumpTo?.(message.replyToMessageId!)}
                className="mt-[5px] mb-[7px] w-full block text-left px-[7px] py-[5px] rounded-[3px] border-l-[3px] border-[var(--tc-primary)] bg-[var(--tc-input)] hover:bg-[var(--tc-border)] transition-colors"
              >
                <span className="block text-[length:var(--tc-text-meta)] font-bold text-[var(--tc-primary)]">{message.replyToMessageSenderName || target?.senderName}</span>
                <span className="block text-[length:var(--tc-text-small)] text-[var(--tc-muted)] truncate">{quoted}</span>
              </button>
            )}

            <div className="text-[length:var(--tc-text-body)] leading-4 text-[var(--tc-text)] whitespace-pre-wrap break-words">
              {renderContent(isForwarded ? message.content.replace(/^Forwarded:\s*/, "") : message.content)}
            </div>

            {message.attachments.map((a, i) => (
              <div key={i} className="mt-2 w-full min-w-[220px]">
                {isAudio(a.fileName, a.url) ? (
                  <VoiceMessage src={fileUrl(a.url)} name={a.fileName} />
                ) : a.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                  <a href={a.url.startsWith("/") ? a.url : `/${a.url}`} target="_blank" rel="noreferrer">
                    <img
                      src={a.url.startsWith("/") ? a.url : `/${a.url}`}
                      alt="attachment"
                      className="max-w-full max-h-72 object-cover rounded-[10px] border border-[var(--tc-border)]"
                    />
                  </a>
                ) : (
                  <a
                    href={a.url.startsWith("/") ? a.url : `/${a.url}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`h-[43px] flex items-center gap-2 px-2 rounded-[9px] ${isOwn ? "bg-white" : "bg-[var(--tc-canvas)]"} border border-[var(--tc-border)] hover:bg-white hover:border-[var(--tc-wave)] transition-colors duration-150`}
                  >
                    <span className="w-[25px] h-[25px] shrink-0 rounded-md bg-[var(--tc-primary-soft)] text-[var(--tc-primary)] flex items-center justify-center">
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[length:var(--tc-text-small)] leading-[13px] font-semibold text-[var(--tc-text)]">{a.fileName}</span>
                      <span className="block text-[length:var(--tc-text-meta)] leading-[10px] text-[var(--tc-muted)]">
                        {a.size ? `${(a.size / 1048576).toFixed(1)} MB \u00b7 ` : ""}
                        {a.fileName.includes(".") ? a.fileName.split(".").pop()!.toUpperCase() : "FILE"}
                      </span>
                    </span>
                    <span className="w-[26px] h-[26px] shrink-0 rounded-full border border-[var(--tc-border)] text-[var(--tc-text)] flex items-center justify-center">
                      <Download className="w-[13px] h-[13px]" strokeWidth={1.8} />
                    </span>
                  </a>
                )}
              </div>
            ))}

            <div className="flex items-center justify-end gap-1 mt-0.5 select-none">
              <span className="text-[length:var(--tc-text-meta)] leading-[11px] text-[var(--tc-muted)]">
                {formatChatTime(message.createdAt)}
              </span>
              {isOwn && <ReadReceipt status={message.status} />}
            </div>
          </div>

          <MessageActions message={message} isOwn={isOwn} />
          </>
          )}
        </div>

        {message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1 ml-1">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => reactToMessage(message.id, r.emoji)}
                className={`h-[18px] flex items-center gap-1 text-[length:var(--tc-text-meta)] px-1.5 rounded-[10px] border transition-colors duration-150 ${
                  message.myReactions?.includes(r.emoji)
                    ? "border-[color-mix(in_srgb,var(--tc-primary)_30%,transparent)] bg-[color-mix(in_srgb,var(--tc-primary)_10%,transparent)] text-[var(--tc-primary)]"
                    : "border-[var(--tc-border)] bg-[var(--tc-chip)] text-[var(--tc-text)]"
                }`}
              >
                {r.emoji} {r.count}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
