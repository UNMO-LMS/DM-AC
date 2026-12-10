import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CheckCheck, ChevronDown, Forward, Reply, Smile, Trash2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { formatChatTime } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { api } from "../../lib/api";
import type { ChatMessage } from "../../types/chat.types";

interface Props {
  message: ChatMessage;
  isOwn: boolean;
  showHeader: boolean;
  onJumpTo?: (id: string) => void;
}

function ReadReceipt({ status }: { status?: ChatMessage["status"] | null }) {
  if (status === "delivered") return <CheckCheck className="w-4 h-4 text-[#8696A0]" />;
  if (status === "read") return <CheckCheck className="w-4 h-4 text-[#53BDEB]" />;
  return <Check className="w-4 h-4 text-[#8696A0]" />;
}

export const MessageBubble: React.FC<Props> = ({ message, isOwn, showHeader, onJumpTo }) => {
  const navigate = useNavigate();
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage } = useChat();
  const [hover, setHover] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactMenuOpen, setReactMenuOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleGlobalClick = () => {
      setMenuOpen(false);
      setReactMenuOpen(false);
    };
    // Use timeout to prevent the current click from instantly closing the menu
    const t = setTimeout(() => {
      document.addEventListener("click", handleGlobalClick);
    }, 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("click", handleGlobalClick);
    };
  }, [menuOpen]);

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
            className="inline-flex items-center text-[#027eb5] font-semibold hover:underline cursor-pointer align-baseline"
          >
            {part.trim()}
          </button>
        );
      }
      if (part.startsWith("@")) {
        return (
          <span
            key={i}
            className="inline-flex items-center text-[#027eb5] font-semibold hover:underline cursor-pointer"
          >
            {part.trim()}
          </span>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div
      className={`flex gap-2 group relative w-full mb-1.5 ${
        isOwn ? "flex-row-reverse justify-end" : "justify-start"
      } ${showHeader ? "mt-3" : "mt-0.5"}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => {
        setHover(false);
      }}
    >
{!isOwn && showHeader && (
        <ChatAvatar
          name={message.senderName}
          src={message.senderAvatarUrl}
          avatarPresetId={message.senderAvatarPresetId}
          size="sm"
          className="mt-1 shrink-0"
        />
      )}
      {!isOwn && !showHeader && <div className="w-8 shrink-0" />}

      <div className={`relative max-w-[70%] ${isOwn ? "ml-auto" : ""} ${menuOpen ? "z-[60]" : ""}`}>
        {showHeader && !isOwn && (
          <div className="text-xs font-semibold text-[#128C7E] mb-1 ml-1.5">{message.senderName}</div>
        )}

        {message.replyToMessageId && message.replyToMessageBody && (
          <button
            type="button"
            onClick={() => onJumpTo?.(message.replyToMessageId!)}
            className="mb-1 px-3 py-2 rounded-lg text-xs border-l-4 border-[#00a884] bg-[rgba(0,0,0,0.05)] text-left w-full block transition-colors hover:bg-[rgba(0,0,0,0.08)]"
          >
            <span className="font-semibold text-[#00a884] block mb-0.5">
              {message.replyToMessageSenderName}
            </span>
            <p className="text-[#54656F] truncate m-0">{message.replyToMessageBody}</p>
          </button>
        )}

        {isForwarded && <p className="text-[11px] italic text-[#8696A0] mb-0.5 ml-1.5">Forwarded</p>}

        <div
          ref={bubbleRef}
          className={`relative px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.12)] ${
            isOwn
              ? "bg-[#D9FDD3] text-[#111B21] rounded-2xl rounded-tr-none"
              : "bg-white text-[#111B21] rounded-2xl rounded-tl-none border border-[#E9EDEF]"
          }`}
        >
          {hover && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!menuOpen && bubbleRef.current) {
                  const rect = bubbleRef.current.getBoundingClientRect();
                  const spaceBelow = window.innerHeight - rect.bottom;
                  setOpenUpward(spaceBelow < 220);
                }
                setMenuOpen(!menuOpen);
              }}
              className="absolute right-2 top-2 w-[22px] h-[22px] rounded-full bg-white/90 hover:bg-white shadow flex items-center justify-center text-[#54656F] transition-all z-40 border border-[#E9EDEF] focus:outline-none"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}

          {menuOpen && (
            <div
              className={`absolute right-2 bg-white border border-[#E9EDEF] py-1 rounded-lg shadow-[0_4px_16px_rgba(0,0,0,0.12)] z-[100] min-w-[145px] animate-in fade-in duration-100 ${
                openUpward ? "bottom-8 mb-1" : "top-8 mt-1"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setReplyTo({
                    messageId: message.id,
                    senderName: message.senderName,
                    content: message.content,
                  });
                  setMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#F0F2F5] text-xs font-semibold text-[#111B21] flex items-center gap-2"
              >
                <Reply className="w-3.5 h-3.5" /> Reply
              </button>
              <button
                type="button"
                onClick={() => {
                  setForwardModalMessageId(message.id);
                  setMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#F0F2F5] text-xs font-semibold text-[#111B21] flex items-center gap-2"
              >
                <Forward className="w-3.5 h-3.5" /> Forward
              </button>
              
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReactMenuOpen(!reactMenuOpen);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[#F0F2F5] text-xs font-semibold text-[#111B21] flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Smile className="w-3.5 h-3.5" /> React
                  </span>
                  <span className="text-[10px] text-gray-400">▶</span>
                </button>
                
                {reactMenuOpen && (
                  <div className={`absolute top-0 py-1.5 px-2.5 bg-white border border-[#E9EDEF] rounded-full shadow-[0_4px_16px_rgba(0,0,0,0.12)] z-[110] flex items-center gap-2 ${
                    isOwn ? "right-full mr-1" : "left-full ml-1"
                  }`}>
                    {["👍", "❤️", "😂", "😮", "🙏"].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          reactToMessage(message.id, emoji);
                          setReactMenuOpen(false);
                          setMenuOpen(false);
                        }}
                        className="text-base hover:scale-125 transition-transform duration-100 active:scale-95"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isOwn && (
                <button
                  type="button"
                  onClick={() => {
                    deleteMessage(message.id);
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-red-50 text-xs font-semibold text-red-500 flex items-center gap-2 border-t border-[#F0F2F5]"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
            </div>
          )}

          <div className="text-[14.5px] leading-[1.45] whitespace-pre-wrap break-words pr-2">
            {renderContent(isForwarded ? message.content.replace(/^Forwarded:\s*/, "") : message.content)}
          </div>

          {message.attachments.map((a, i) => (
            <div key={i} className="mt-2.5 rounded-lg overflow-hidden border border-black/5 bg-black/5">
              {a.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                <a href={a.url.startsWith("/") ? a.url : `/${a.url}`} target="_blank" rel="noreferrer">
                  <img
                    src={a.url.startsWith("/") ? a.url : `/${a.url}`}
                    alt="attachment"
                    className="max-w-full max-h-72 object-cover"
                  />
                </a>
              ) : (
                <a
                  href={a.url.startsWith("/") ? a.url : `/${a.url}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 p-3 text-sm font-medium hover:bg-black/5 transition-colors"
                >
                  <span className="text-xl">📄</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[#111B21] m-0">{a.fileName}</p>
                  </div>
                </a>
              )}
            </div>
          ))}

          <div className="flex items-center justify-end gap-1.5 mt-1 -mr-1.5 -mb-1 text-right select-none">
            <span className="text-[10px] text-[#667781] font-normal">
              {formatChatTime(message.createdAt)}
            </span>
            {isOwn && <ReadReceipt status={message.status} />}
          </div>
        </div>

        {message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5 ml-1">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => reactToMessage(message.id, r.emoji)}
                className={`text-xs px-2.5 py-1 rounded-full border shadow-sm transition-all hover:scale-105 active:scale-95 ${
                  message.myReactions?.includes(r.emoji)
                    ? "border-[#00a884]/30 bg-[#E8F9F3] text-[#00a884]"
                    : "border-[#E9EDEF] bg-white text-[#111B21]"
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
