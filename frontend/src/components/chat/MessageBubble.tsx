import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CheckCheck, ChevronDown, Copy, Forward, Reply, Smile, Trash2 } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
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
  if (status === "delivered") return <CheckCheck className="w-3.5 h-3.5 text-slate-500" />;
  if (status === "read") return <CheckCheck className="w-3.5 h-3.5 text-[#0284C7]" />;
  return <Check className="w-3.5 h-3.5 text-slate-500" />;
}

export const MessageBubble: React.FC<Props> = ({ message, isOwn, showHeader, onJumpTo }) => {
  const navigate = useNavigate();
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage } = useChat();
  const [hover, setHover] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);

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
            className="inline-flex items-center font-semibold text-[#0369A1] hover:underline cursor-pointer align-baseline"
          >
            {part.trim()}
          </button>
        );
      }
      if (part.startsWith("@")) {
        return (
          <span
            key={i}
            className="inline-flex items-center font-semibold text-[#0369A1] hover:underline cursor-pointer"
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
      className={`flex gap-2.5 group relative w-full ${
        isOwn ? "flex-row-reverse justify-end" : "justify-start"
      } ${showHeader ? "mt-3.5" : "mt-1"}`}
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

      <div className={`relative max-w-[82%] sm:max-w-[68%] ${isOwn ? "ml-auto" : ""} ${menuOpen ? "z-[60]" : ""}`}>
        {showHeader && !isOwn && (
          <div className="text-[11.5px] font-semibold text-[#A00000] mb-1 ml-1">{message.senderName}</div>
        )}

        {message.replyToMessageId && message.replyToMessageBody && (
          <button
            type="button"
            onClick={() => onJumpTo?.(message.replyToMessageId!)}
            className={`mb-1 px-3 py-2 rounded-xl text-xs border-l-4 text-left w-full block transition-colors ${
              isOwn
                ? "border-[#A00000] bg-white/80 hover:bg-white text-slate-800"
                : "border-[#A00000] bg-slate-100 hover:bg-slate-200/70 text-slate-800"
            }`}
          >
            <span className="font-semibold text-[#A00000] block mb-0.5">
              {message.replyToMessageSenderName}
            </span>
            <p className="text-slate-600 truncate m-0">{message.replyToMessageBody}</p>
          </button>
        )}

        {isForwarded && <p className="text-[11px] italic text-slate-500 mb-0.5 ml-1">Forwarded</p>}

        <div className={`flex items-start gap-1.5 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
          <div
            className={`relative px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.05)] ${
              isOwn
                ? "bg-[#FDF2F2] text-slate-900 rounded-2xl rounded-tr-sm border border-[#F3D1D1]"
                : "bg-white text-slate-900 rounded-2xl rounded-tl-sm border border-slate-200"
            }`}
          >
            <div className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
              {renderContent(isForwarded ? message.content.replace(/^Forwarded:\s*/, "") : message.content)}
            </div>

            {message.attachments.map((a, i) => (
              <div key={i} className="mt-2.5 rounded-xl overflow-hidden border border-slate-200/80 bg-white">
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
                    className="flex items-center gap-3 p-3 text-sm font-medium hover:bg-slate-50 text-slate-900 transition-colors"
                  >
                    <span className="text-xl">📄</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate m-0">{a.fileName}</p>
                    </div>
                  </a>
                )}
              </div>
            ))}

            <div className="flex items-center justify-end gap-1.5 mt-1.5 -mr-1 -mb-0.5 text-right select-none">
              <span className="text-[10.5px] text-slate-500 font-normal">
                {formatChatTime(message.createdAt)}
              </span>
              {isOwn && <ReadReceipt status={message.status} />}
            </div>
          </div>

          <div
            className={`mt-1 flex items-center gap-1 shrink-0 transition-opacity duration-150 ${
              hover || menuOpen || reactOpen ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <Popover.Root open={reactOpen} onOpenChange={setReactOpen}>
              <Popover.Trigger
                aria-label="React to message"
                title="React"
                className="w-7 h-7 rounded-full bg-white hover:bg-slate-100 shadow-xs flex items-center justify-center text-slate-500 hover:text-slate-800 border border-slate-200/90 cursor-pointer outline-none"
              >
                <Smile className="w-3.5 h-3.5" />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner side="top" align={isOwn ? "end" : "start"} sideOffset={6} className="z-[110]">
                  <Popover.Popup className="py-1.5 px-2.5 bg-white border border-slate-200/90 rounded-full shadow-lg flex items-center gap-1.5 outline-none">
                    {["👍", "❤️", "😂", "😮", "😢", "🙏"].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          reactToMessage(message.id, emoji);
                          setReactOpen(false);
                        }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-base hover:bg-slate-100 hover:scale-115 transition-transform duration-100 active:scale-95 ${
                          message.myReactions?.includes(emoji) ? "bg-[#FDF2F2] ring-1 ring-[#A00000]/25" : ""
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
              <Menu.Trigger
                aria-label="Message actions"
                title="More actions"
                className="w-7 h-7 rounded-full bg-white hover:bg-slate-100 shadow-xs flex items-center justify-center text-slate-500 hover:text-slate-800 border border-slate-200/90 cursor-pointer outline-none"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom" align={isOwn ? "end" : "start"} sideOffset={6} className="z-[110]">
                  <Menu.Popup className="w-40 bg-white border border-slate-200/90 py-1 rounded-xl shadow-lg outline-none text-xs">
                    <Menu.Item
                      onClick={() => {
                        setReplyTo({
                          messageId: message.id,
                          senderName: message.senderName,
                          content: message.content,
                        });
                      }}
                      className="w-full text-left px-3 py-2 data-[highlighted]:bg-slate-100 font-medium text-slate-700 flex items-center gap-2.5 cursor-pointer outline-none"
                    >
                      <Reply className="w-3.5 h-3.5 text-slate-500" /> Reply
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => {
                        void navigator.clipboard?.writeText(message.content || "");
                      }}
                      className="w-full text-left px-3 py-2 data-[highlighted]:bg-slate-100 font-medium text-slate-700 flex items-center gap-2.5 cursor-pointer outline-none"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-500" /> Copy
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => {
                        setForwardModalMessageId(message.id);
                      }}
                      className="w-full text-left px-3 py-2 data-[highlighted]:bg-slate-100 font-medium text-slate-700 flex items-center gap-2.5 cursor-pointer outline-none"
                    >
                      <Forward className="w-3.5 h-3.5 text-slate-500" /> Forward
                    </Menu.Item>
                    {isOwn && (
                      <Menu.Item
                        onClick={() => {
                          deleteMessage(message.id);
                        }}
                        className="w-full text-left px-3 py-2 data-[highlighted]:bg-red-50 font-medium text-[#A00000] flex items-center gap-2.5 border-t border-slate-100 mt-0.5 pt-2 cursor-pointer outline-none"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </Menu.Item>
                    )}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </div>

        {message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5 ml-1">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => reactToMessage(message.id, r.emoji)}
                className={`text-xs px-2.5 py-0.5 rounded-full border shadow-xs transition-all hover:scale-105 active:scale-95 ${
                  message.myReactions?.includes(r.emoji)
                    ? "border-[#A00000]/30 bg-[#A00000]/10 text-[#A00000]"
                    : "border-slate-200 bg-white text-slate-700"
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
