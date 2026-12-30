import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CheckCheck, ChevronDown, Copy, Download, FileText, Forward, Reply, SmilePlus, Trash2 } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { useChat } from "../../contexts/ChatContext";
import { formatChatTime } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { VoiceMessage } from "./VoiceMessage";
import { api } from "../../lib/api";
import type { ChatMessage } from "../../types/chat.types";

interface Props {
  message: ChatMessage;
  isOwn: boolean;
  showHeader: boolean;
  onJumpTo?: (id: string) => void;
}

function ReadReceipt({ status }: { status?: ChatMessage["status"] | null }) {
  if (status === "delivered") return <CheckCheck className="w-3 h-3 text-[#737B87]" />;
  if (status === "read") return <CheckCheck className="w-3 h-3 text-[#3693C2]" />;
  return <Check className="w-3 h-3 text-[#737B87]" />;
}

export const MessageBubble: React.FC<Props> = ({ message, isOwn, showHeader, onJumpTo }) => {
  const navigate = useNavigate();
  const { setReplyTo, setForwardModalMessageId, reactToMessage, deleteMessage, participants } = useChat();
  const senderRole = participants.find((p) => String(p.userId) === message.senderId)?.role;
  const startReply = () =>
    setReplyTo({ messageId: message.id, senderName: message.senderName, content: message.content });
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

  const highlightMentions = (text: string) => {
    const names = [...participants.map((p) => p.fullName), "All"]
      .sort((a, b) => b.length - a.length)
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const mention = new RegExp(`(^|\\s)(@(?:${names.join("|")}|[\\w-]+))`, "g");
    // split() with two groups yields [text, space, mention, text, ...]
    return text.split(mention).map((piece, i) =>
      i % 3 === 2 ? (
        <span key={i} className="inline-block text-[10px] leading-[14px] font-bold text-[#A91B27] bg-[#FCEBEC] rounded-[3px] px-1">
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
            className="inline-flex items-center font-semibold text-[#0369A1] hover:underline cursor-pointer align-baseline"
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
          className="h-fit [&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px] [&>:first-child]:!text-[9px]"
        />
      )}
      {!isOwn && !showHeader && <div className="w-[22px] shrink-0" />}

      <div className={`relative max-w-[88%] md:max-w-[85%] lg:max-w-[75%] ${isOwn ? "ml-auto" : ""} ${menuOpen ? "z-[60]" : ""}`}>
        {isForwarded && <p className="text-[9px] italic text-[#737B87] mb-0.5 ml-1">Forwarded</p>}

        <div className={`flex items-start gap-1.5 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
          <div
            className={`relative min-w-0 ${
              isOwn
                ? "bg-[#FFF4F3] border border-[#F1DDDC] rounded-[10px_10px_3px_10px] px-3 py-2.5"
                : "bg-white border border-[#E9EBEF] rounded-[9px_9px_9px_2px] px-[11px] py-[9px] min-w-[180px]"
            }`}
          >
            {showHeader && !isOwn && (
              <div className="flex items-baseline gap-1.5 mb-0.5">
                <span className="text-[10.5px] leading-[14px] font-bold text-[#255A9B]">{message.senderName}</span>
                {senderRole && <span className="text-[9px] leading-3 capitalize text-[#667085]">{senderRole}</span>}
              </div>
            )}

            {message.replyToMessageId && message.replyToMessageBody && (
              <button
                type="button"
                onClick={() => onJumpTo?.(message.replyToMessageId!)}
                className="mt-[5px] mb-[7px] w-full block text-left px-[7px] py-[5px] rounded-[3px] border-l-[3px] border-[#A91B27] bg-[#F3F5F8] hover:bg-[#EBEEF2] transition-colors"
              >
                <span className="block text-[9px] font-bold text-[#A91B27]">{message.replyToMessageSenderName}</span>
                <span className="block text-[9.5px] text-[#525B68] truncate">{message.replyToMessageBody}</span>
              </button>
            )}

            <div className="text-[10.5px] leading-4 text-[#303640] whitespace-pre-wrap break-words">
              {renderContent(isForwarded ? message.content.replace(/^Forwarded:\s*/, "") : message.content)}
            </div>

            {message.attachments.map((a, i) => (
              <div key={i} className="mt-2 w-full min-w-[220px]">
                {a.url.match(/\.(mp3|m4a|wav|ogg|aac|opus)$/i) ? (
                  <VoiceMessage src={a.url.startsWith("/") ? a.url : `/${a.url}`} name={a.fileName} />
                ) : a.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                  <a href={a.url.startsWith("/") ? a.url : `/${a.url}`} target="_blank" rel="noreferrer">
                    <img
                      src={a.url.startsWith("/") ? a.url : `/${a.url}`}
                      alt="attachment"
                      className="max-w-full max-h-72 object-cover rounded-[10px] border border-[#EEEEF0]"
                    />
                  </a>
                ) : (
                  <a
                    href={a.url.startsWith("/") ? a.url : `/${a.url}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`h-[43px] flex items-center gap-2 px-2 rounded-[9px] ${isOwn ? "bg-white" : "bg-[#FAFAFA]"} border border-[#ECEDEF] hover:bg-white hover:border-[#D6DCE5] transition-colors duration-150`}
                  >
                    <span className="w-[25px] h-[25px] shrink-0 rounded-md bg-[#FCE9E8] text-[#A91B27] flex items-center justify-center">
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10px] leading-[13px] font-semibold text-[#343A46]">{a.fileName}</span>
                      <span className="block text-[8px] leading-[10px] text-[#777E89]">
                        {a.size ? `${(a.size / 1048576).toFixed(1)} MB \u00b7 ` : ""}
                        {a.fileName.includes(".") ? a.fileName.split(".").pop()!.toUpperCase() : "FILE"}
                      </span>
                    </span>
                    <span className="w-[26px] h-[26px] shrink-0 rounded-full border border-[#E9EAEC] text-[#4B5563] flex items-center justify-center">
                      <Download className="w-[13px] h-[13px]" strokeWidth={1.8} />
                    </span>
                  </a>
                )}
              </div>
            ))}

            <div className="flex items-center justify-end gap-1 mt-0.5 select-none">
              <span className="text-[8px] leading-[11px] text-[#737B87]">
                {formatChatTime(message.createdAt)}
              </span>
              {isOwn && <ReadReceipt status={message.status} />}
            </div>
          </div>

          <div
            className={`self-center flex items-center gap-[5px] shrink-0 transition-opacity duration-150 ${
              hover || menuOpen || reactOpen ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <Popover.Root open={reactOpen} onOpenChange={setReactOpen}>
              <Popover.Trigger
                aria-label="React to message"
                title="React"
                className="w-[25px] h-[25px] rounded-full bg-white hover:bg-[#F3F4F6] shadow-[0_1px_3px_rgba(15,23,42,0.05)] flex items-center justify-center text-[#697386] border border-[#ECEEF1] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#A8101B]/30"
              >
                <SmilePlus className="w-3 h-3" />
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
                          message.myReactions?.includes(emoji) ? "bg-[#FDF2F2] ring-1 ring-[#A8101B]/25" : ""
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            <button
              type="button"
              onClick={startReply}
              aria-label="Reply to message"
              title="Reply"
              className="w-[25px] h-[25px] rounded-full bg-white hover:bg-[#F3F4F6] shadow-[0_1px_3px_rgba(15,23,42,0.05)] flex items-center justify-center text-[#697386] border border-[#ECEEF1] cursor-pointer"
            >
              <Reply className="w-3 h-3" />
            </button>

            <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
              <Menu.Trigger
                aria-label="Message actions"
                title="More actions"
                className="w-[25px] h-[25px] rounded-full bg-white hover:bg-[#F3F4F6] shadow-[0_1px_3px_rgba(15,23,42,0.05)] flex items-center justify-center text-[#697386] border border-[#ECEEF1] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#A8101B]/30"
              >
                <ChevronDown className="w-3 h-3" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom" align={isOwn ? "end" : "start"} sideOffset={6} className="z-[110]">
                  <Menu.Popup className="w-40 bg-white border border-slate-200/90 py-1 rounded-xl shadow-lg outline-none text-xs">
                    <Menu.Item
                      onClick={startReply}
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
                        className="w-full text-left px-3 py-2 data-[highlighted]:bg-red-50 font-medium text-[#A8101B] flex items-center gap-2.5 border-t border-slate-100 mt-0.5 pt-2 cursor-pointer outline-none"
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
          <div className="flex flex-wrap gap-1 mt-1 ml-1">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => reactToMessage(message.id, r.emoji)}
                className={`h-[18px] flex items-center gap-1 text-[9px] px-1.5 rounded-[10px] border transition-colors duration-150 ${
                  message.myReactions?.includes(r.emoji)
                    ? "border-[#A8101B]/30 bg-[#A8101B]/10 text-[#A8101B]"
                    : "border-[#ECEEF1] bg-[#F7F8FA] text-[#4B5563]"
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
