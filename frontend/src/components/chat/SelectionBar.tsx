import React, { useEffect, useState } from "react";
import { Button, Input, Modal } from "antd";
import { Copy, Forward, Pencil, Reply, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { useChat } from "../../contexts/ChatContext";
import { machineChatService } from "../../api/machineChatService";
import { quoteText } from "./attachments";
import { hideForMe } from "./hiddenMessages";
import { selectMessage, useSelectedId } from "./messageSelection";

/** Covers the chat header while a message is selected. */
export const SelectionBar: React.FC<{ floating?: boolean }> = ({ floating }) => {
  const { messages, currentUserId, activeConversationId, setReplyTo, setForwardModalMessageId, deleteMessage } = useChat();
  const id = useSelectedId();
  const message = messages.find((m) => m.id === id && !m.isDeleted);
  const [deleting, setDeleting] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => () => selectMessage(null), [activeConversationId]);
  useEffect(() => {
    setDeleting(false);
    setDraft(null);
  }, [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && selectMessage(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!message) return null;

  const isOwn = currentUserId != null && message.senderId === String(currentUserId);
  const canEdit = isOwn && message.attachments.length === 0 && !message.content.startsWith("Forwarded:");
  const done = (action: () => void) => () => {
    action();
    selectMessage(null);
  };

  // There is no edit endpoint: send the new text first, delete the old one only if that worked.
  const saveEdit = async () => {
    const text = draft?.trim();
    if (!text || !activeConversationId || text === message.content) return setDraft(null);
    setSaving(true);
    try {
      await machineChatService.sendMessage({
        roomId: activeConversationId,
        text,
        replyToMessageId: message.replyToMessageId || undefined,
      });
      await deleteMessage(message.id);
      selectMessage(null);
    } catch {
      toast.error("Could not edit the message. The original is unchanged.");
    } finally {
      setSaving(false);
    }
  };

  const action = (label: string, icon: React.ReactNode, onClick: () => void, danger = false) => (
    <Button type="text" size="small" danger={danger} aria-label={label} title={label} icon={icon} onClick={onClick}>
      <span className="hidden xl:inline">{label}</span>
    </Button>
  );
  const icon = "w-4 h-4";

  return (
    <>
      <div className="tc-selbar" role="toolbar" aria-label="Selected message actions">
        <Button type="text" size="small" aria-label="Cancel selection" icon={<X className={icon} />} onClick={() => selectMessage(null)} />
        <span className="flex-1 truncate font-semibold text-[var(--tc-heading)]">
          {deleting ? "Delete this message?" : "1 selected"}
        </span>
        {deleting ? (
          <>
            {isOwn && (
              <Button size="small" type="primary" danger onClick={done(() => void deleteMessage(message.id))}>
                For everyone
              </Button>
            )}
            <Button size="small" danger onClick={done(() => hideForMe(currentUserId, message.id))}>
              For me
            </Button>
            <Button size="small" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            {canEdit && action("Edit", <Pencil className={icon} />, () => setDraft(message.content))}
            {action("Reply", <Reply className={icon} />, done(() =>
              setReplyTo({ messageId: message.id, senderName: message.senderName, content: quoteText(message) })
            ))}
            {action("Copy", <Copy className={icon} />, done(() => void navigator.clipboard?.writeText(message.content || "")))}
            {action("Forward", <Forward className={icon} />, done(() => setForwardModalMessageId(message.id)))}
            {action("Delete", <Trash2 className={icon} />, () => setDeleting(true), true)}
          </>
        )}
      </div>

      <Modal
        open={draft !== null}
        title="Edit message"
        okText="Save"
        confirmLoading={saving}
        okButtonProps={{ disabled: !draft?.trim() }}
        onOk={() => void saveEdit()}
        onCancel={() => setDraft(null)}
        getContainer={floating ? false : undefined}
        width={floating ? 320 : 420}
      >
        <Input.TextArea autoFocus autoSize={{ minRows: 2, maxRows: 8 }} value={draft ?? ""} onChange={(e) => setDraft(e.target.value)} />
        <p className="mt-2 text-xs text-[var(--tc-muted)]">The corrected text is sent as a new message and the old one is deleted.</p>
      </Modal>
    </>
  );
};
