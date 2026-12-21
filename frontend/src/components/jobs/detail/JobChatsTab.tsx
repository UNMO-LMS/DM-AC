import React, { useEffect, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { useChat } from "../../../contexts/ChatContext";
import { machineChatService } from "../../../api/machineChatService";
import type { ChatMessage } from "../../../types/chat.types";
import type { JobOperationJob } from "../../../types/job.types";
import "./JobChatsTab.css";

/* change81: chat workspace (conversation list + history + composer) */
interface Props {
  jobId: number | string;
  operations: JobOperationJob[];
  itemName?: string;
  /** true jab header wala chat popup khula ho (dono ek hi chat context use karte hain) */
  paused?: boolean;
  /** Operation row ke chat icon se aane par us operation ki chat pehle se select */
  initialOpId?: number | string | null;
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
  });

const fileHref = (url: string) => (/^(https?:|\/)/.test(url) ? url : `/${url}`);

/** Ek hi sender ke lagataar messages ek group mein */
function groupBySender(messages: ChatMessage[]): ChatMessage[][] {
  const groups: ChatMessage[][] = [];
  for (const m of messages) {
    const last = groups[groups.length - 1];
    if (last && last[0].senderId === m.senderId) last.push(m);
    else groups.push([m]);
  }
  return groups;
}

const operationChatKey = (jobId: number | string, opId: number | string) => `job:${jobId}:op:${opId}`;

const ChatWorkspace: React.FC<Omit<Props, "paused">> = ({ jobId, operations, itemName, initialOpId }) => {
  const {
    allConversations, messages, currentUserId, selectConversation, sendMessage,
    pendingAttachments, addAttachment, removeAttachment, clearAttachments,
  } = useChat();

  const items = operations.map((op) => ({
    key: operationChatKey(jobId, op.id),
    name: op.operation_name || "Operation",
    opId: op.id,
  }));

  const matchedInitial =
    initialOpId != null && operations.some((op) => String(op.id) === String(initialOpId))
      ? operationChatKey(jobId, initialOpId)
      : items[0]?.key || "";

  const [activeKey, setActiveKey] = useState(matchedInitial);
  const [room, setRoom] = useState<{ key: string; id: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef(selectConversation);
  selectRef.current = selectConversation;
  const activeItem = items.find((i) => i.key === activeKey);
  const activeName = activeItem?.name || "Operation";

  const appliedInitialRef = useRef<string | null>(null);
  useEffect(() => {
    const initialKey =
      initialOpId != null && operations.some((op) => String(op.id) === String(initialOpId))
        ? operationChatKey(jobId, initialOpId)
        : null;
    const initialToken = initialKey ? `${jobId}:${initialOpId}` : null;
    if (initialKey && appliedInitialRef.current !== initialToken) {
      appliedInitialRef.current = initialToken;
      setActiveKey(initialKey);
      return;
    }
    setActiveKey((current) => (items.some((item) => item.key === current) ? current : items[0]?.key || ""));
    // items is derived from operations; only reset when the selected operation changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpId, jobId, operations]);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setText("");
    clearAttachments();
    if (!activeKey || !activeItem) {
      setRoom(null);
      return;
    }
    (async () => {
      try {
        const res = await machineChatService.getOrCreateJobOperationRoom(
          jobId,
          activeItem.opId,
          `Job #${jobId} - ${activeName}`
        );
        if (cancelled || !res?.id) return;
        setRoom({ key: activeKey, id: String(res.id) });
        await selectRef.current(String(res.id));
      } catch (err) {
        console.error("Failed to open chat room:", err);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
    // activeName sirf naye room ke naam ke liye hai
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, activeItem?.opId, jobId, clearAttachments]);

  useEffect(() => () => { selectRef.current(null); clearAttachments(); }, [clearAttachments]);

  const ready = room?.key === activeKey;
  const visible = ready ? messages.filter((m) => m.conversationId === room.id) : [];
  const lastId = visible[visible.length - 1]?.id;

  useEffect(() => {
    const el = historyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId, activeKey]);

  const canSend = ready && !sending && (text.trim().length > 0 || pendingAttachments.length > 0);

  const send = async () => {
    if (!canSend) return;
    const body = text;
    setText("");
    setSending(true);
    try {
      await sendMessage(body);
    } finally {
      setSending(false);
    }
  };

  if (items.length === 0) {
    return <p className="jc-note">No operation chats yet</p>;
  }

  return (
    <div className="jc-layout">
      <ul className="jc-list">
        {/* Shared Job Chat is replaced by one room per operation.
        <li>
          <button type="button" className="jc-item">
            <span className="jc-item__row"><span className="jc-item__name">Job Chat</span></span>
          </button>
        </li>
        */}
        {items.map((item) => {
          const unread = allConversations.find((c) => c.roomId === item.key)?.unreadCount ?? 0;
          return (
            <li key={item.key}>
              <button
                type="button"
                className={`jc-item ${item.key === activeKey ? "is-active" : ""}`}
                aria-current={item.key === activeKey ? "true" : undefined}
                onClick={() => setActiveKey(item.key)}
              >
                <span className="jc-item__row">
                  <span className="jc-item__name">{item.name}</span>
                  <span aria-label={`${unread} unread`}>{unread}</span>
                </span>
                <span className="jc-item__sub">{itemName || `Job ${jobId}`}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="jc-main">
        <div className="jc-history" ref={historyRef}>
          <div className="jc-history__inner">
            {failed && <p className="jc-note">Chat load nahi hui. Dobara conversation par click karo ya page refresh karo.</p>}
            {!failed && !ready && <p className="jc-note">Loading messages...</p>}
            {ready && visible.length === 0 && <p className="jc-note">No messages yet</p>}
            {groupBySender(visible).map((group) => {
              const first = group[0];
              const mine = first.senderId === String(currentUserId);
              const name = first.senderName || "User";
              return (
                <div key={first.id} className="jc-group">
                  <span className={`jc-avatar ${mine ? "is-mine" : ""}`} aria-hidden="true">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <div className="jc-group__body">
                    <div className="jc-head">
                      <strong>{name}</strong>
                      <time dateTime={first.createdAt}>{formatTime(first.createdAt)}</time>
                    </div>
                    {group.map((m) => (
                      <React.Fragment key={m.id}>
                        {m.content && <div className="jc-bubble">{m.content}</div>}
                        {m.attachments.map((a) => (
                          <a key={a.url} className="jc-bubble jc-file" href={fileHref(a.url)} target="_blank" rel="noreferrer">
                            <Paperclip size={12} /> {a.fileName}
                          </a>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="jc-composer">
          <textarea
            className="jc-input"
            aria-label="Message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="jc-actions">
            <div className="jc-pending">
              {pendingAttachments.map((p, i) => (
                <button key={`${p.file.name}-${i}`} type="button" onClick={() => removeAttachment(i)} title="Remove attachment">
                  <span>{p.file.name}</span> <X size={11} />
                </button>
              ))}
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                Array.from(e.target.files ?? []).forEach(addAttachment);
                e.target.value = "";
              }}
            />
            <button type="button" className="jc-attach" aria-label="Attach file" onClick={() => fileRef.current?.click()}>
              <Paperclip size={14} />
            </button>
            <button type="button" className="jc-send" disabled={!canSend} onClick={() => void send()}>
              {sending ? "Sending" : "Send"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const JobChatsTab: React.FC<Props> = ({ paused = false, ...props }) =>
  paused ? <p className="jc-note">Chat popup khula hai.</p> : <ChatWorkspace key={props.jobId} {...props} />;
