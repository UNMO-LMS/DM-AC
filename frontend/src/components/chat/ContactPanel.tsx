import React from "react";
import { Button } from "antd";
import { BellOff, FileText, Star, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { fileUrl } from "./attachments";
import { uniquePeople } from "./uniquePeople";
import { useHidden } from "./hiddenMessages";
import { PanelSkeleton, Words, fx, usePanelReady } from "./panelFx";

const heading = "flex items-center justify-between mb-2 text-[length:var(--tc-text-meta)] font-medium uppercase text-[var(--tc-muted)]";

export const ContactPanel: React.FC<{ onClose: () => void; leaving?: boolean }> = ({ onClose, leaving }) => {
  const { activeConversation, conversations, messages, participants, selectConversation, currentUserId } = useChat();
  const hidden = useHidden(currentUserId);
  const ready = usePanelReady(activeConversation?.id);
  const contact = activeConversation?.otherParticipants[0];
  if (!activeConversation || !contact) return null;
  const role = participants.find((p) => p.userId === contact.userId)?.role ?? contact.role;

  const files = messages.filter((m) => !hidden.has(m.id)).flatMap((m) => m.attachments.map((a) => ({ ...a, key: `${m.id}-${a.url}` }))).reverse();
  const groups = conversations.filter(
    (c) => c.type === "group" && c.otherParticipants.some((p) => p.userId === contact.userId)
  );

  return (
    <aside
      aria-label="Contact information"
      className={`${leaving ? "is-leaving " : ""}tc-panel absolute inset-y-0 right-0 z-30 w-full sm:w-[260px] md:shadow-[0_2px_8px_rgba(15,23,42,0.05)] lg:static lg:z-auto lg:shadow-none lg:w-[216px] shrink-0 flex flex-col min-h-0 bg-white border-l border-[var(--tc-border)] overflow-y-auto tc-scroll pb-24`}
    >
      {!ready ? <PanelSkeleton /> : <>
      <div className="relative flex flex-col items-center px-4 pt-5 pb-4 border-b border-[var(--tc-divider)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close contact information"
          className="absolute right-2 top-2 p-1 rounded-md text-[var(--tc-icon)] hover:bg-[var(--tc-input)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <span className="tc-pop-avatar">
          <ChatAvatar
            name={activeConversation.displayName}
            src={contact.profileImage}
            avatarPresetId={contact.avatarPresetId}
            className="[&>:first-child]:!w-16 [&>:first-child]:!h-16"
          />
        </span>
        <div className="mt-2 text-[length:var(--tc-text-title)] font-bold text-[var(--tc-heading)] text-center"><Words text={activeConversation.displayName} delay={80} /></div>
        {role && <div className="text-[length:var(--tc-text-small)] capitalize text-[var(--tc-muted)]"><Words text={String(role)} delay={180} /></div>}
        <div className="tc-fx mt-2.5 flex gap-1.5" style={fx(260).style}>
          <Button size="small" disabled title="Mute is not available yet" icon={<BellOff className="w-2.5 h-2.5" />}>
            Mute
          </Button>
          <Button size="small" disabled title="Starred messages are not available yet" icon={<Star className="w-2.5 h-2.5" />}>
            Starred
          </Button>
        </div>
      </div>

      <section className="tc-fx px-4 pt-3" style={fx(340).style}>
        <div className={heading}>
          <span>Shared Files</span>
          <span className="font-semibold">{files.length}</span>
        </div>
        {files.length === 0 && <p className="m-0 text-[length:var(--tc-text-small)] text-[var(--tc-subtle)]"><Words text="No files shared yet" delay={440} /></p>}
        <div className="flex flex-col gap-[5px]">
          {files.map((f) => (
            <a
              key={f.key}
              href={fileUrl(f.url)}
              target="_blank"
              rel="noreferrer"
              className="min-h-[35px] flex items-center gap-2 px-2 py-1.5 rounded-[7px] bg-[var(--tc-input)] hover:bg-[var(--tc-border)]"
            >
              <FileText className="w-[13px] h-[13px] shrink-0 text-[var(--tc-primary)]" />
              <span className="min-w-0">
                <span className="block truncate text-[length:var(--tc-text-meta)] font-semibold text-[var(--tc-text)]">{f.fileName}</span>
                {f.size ? (
                  <span className="block text-[length:var(--tc-text-meta)] text-[var(--tc-muted)]">{(f.size / 1024).toFixed(0)} KB</span>
                ) : null}
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="tc-fx px-4 pt-4" style={fx(460).style}>
        <div className={heading}>
          <span>Groups in Common</span>
          <span className="font-semibold">{groups.length}</span>
        </div>
        {groups.length === 0 && <p className="m-0 text-[length:var(--tc-text-small)] text-[var(--tc-subtle)]"><Words text="No groups in common" delay={560} /></p>}
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => selectConversation(g.id)}
            className="w-full flex items-center gap-2 py-1 px-1 -mx-1 rounded-md text-left hover:bg-[var(--tc-chip)]"
          >
            <ConversationAvatar conversation={g} />
            <span className="min-w-0">
              <span className="block truncate text-[length:var(--tc-text-small)] font-semibold text-[var(--tc-text)]">{g.displayName}</span>
              <span className="block text-[length:var(--tc-text-meta)] text-[var(--tc-muted)]">
                {uniquePeople(g.otherParticipants).length + 1} members
              </span>
            </span>
          </button>
        ))}
      </section>
      </>}
    </aside>
  );
};
