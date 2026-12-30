import React from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Mic, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { fileUrl } from "./attachments";
import { useHidden } from "./hiddenMessages";
import { uniquePeople } from "./uniquePeople";
import { PanelSkeleton, Words, fx, usePanelReady } from "./panelFx";

const heading = "flex items-center justify-between mb-2 text-[length:var(--tc-text-meta)] font-medium uppercase text-[var(--tc-muted)]";
const empty = "m-0 text-[length:var(--tc-text-small)] text-[var(--tc-subtle)]";

export const GroupPanel: React.FC<{ onClose: () => void; leaving?: boolean }> = ({ onClose, leaving }) => {
  const navigate = useNavigate();
  const { activeConversation, messages, participants, currentUserId } = useChat();
  const hidden = useHidden(currentUserId);
  const ready = usePanelReady(activeConversation?.id);
  if (!activeConversation) return null;

  const members = uniquePeople(participants).filter((p) => String(p.userId) !== String(currentUserId));
  const all = messages.filter((m) => !hidden.has(m.id)).flatMap((m) => m.attachments.map((a) => ({ ...a, key: `${m.id}-${a.url}` }))).reverse();
  const images = all.filter((a) => a.mimeType?.startsWith("image/"));
  const voice = all.filter((a) => a.mimeType?.startsWith("audio/"));
  const files = all.filter((a) => !images.includes(a) && !voice.includes(a));
  const rows = [
    { title: "Files", list: files, Icon: FileText },
    { title: "Voice messages", list: voice, Icon: Mic },
  ];

  return (
    <aside aria-label="Group information" className={`${leaving ? "is-leaving " : ""}tc-panel tc-group absolute inset-y-0 right-0 z-30 w-full sm:w-[260px] lg:static lg:z-auto lg:w-[240px] shrink-0 flex flex-col min-h-0 border-l border-[var(--tc-border)] overflow-y-auto tc-scroll pb-24`}>
      {!ready ? <PanelSkeleton /> : <>
      <div className="relative flex flex-col items-center gap-1.5 px-4 pt-5 pb-4">
        <button type="button" onClick={onClose} aria-label="Close group information" className="absolute right-2 top-2 p-1 rounded-md hover:bg-[#fadadd]">
          <X className="w-3.5 h-3.5" />
        </button>
        <span className="tc-pop-avatar my-3">
          <span className="block scale-[1.7]">
            <ConversationAvatar conversation={activeConversation} size={34} />
          </span>
        </span>
        <div className="text-[length:var(--tc-text-title)] font-bold text-[var(--tc-heading)] text-center"><Words text={activeConversation.displayName} delay={80} /></div>
        <div className="text-[length:var(--tc-text-small)] text-[var(--tc-muted)]"><Words text="Group" delay={140} /> &middot; {members.length + 1} members</div>
      </div>

      <section className="tc-card" {...fx(200)}>
        <div className={heading}><span>Members</span><span>{members.length + 1}</span></div>
        <p className="m-0 py-1 text-[length:var(--tc-text-small)] font-semibold"><Words text="You" delay={300} /></p>
        {members.map((p, i) => (
          <button key={p.userId} {...fx(360 + i * 80, "tc-fx")} type="button" onClick={() => navigate(`/employees/${p.userId}`)} className="tc-fx w-full flex items-center gap-2 py-1.5 px-1 rounded-lg text-left hover:bg-[#fff5f5]">
            <ChatAvatar name={p.fullName} src={p.profileImage} avatarPresetId={p.avatarPresetId} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[length:var(--tc-text-small)] font-semibold text-[var(--tc-heading)]">{p.fullName}</span>
              <span className="block truncate capitalize text-[length:var(--tc-text-meta)] text-[var(--tc-muted)]">{p.role || "member"}</span>
            </span>
            {isUserOnline(p.lastSeenAt) && <span className="w-2 h-2 rounded-full bg-[var(--tc-online)]" title="Online" />}
          </button>
        ))}
      </section>

      <section className="tc-card" {...fx(320)}>
        <div className={heading}><span>Media</span><span>{images.length}</span></div>
        {images.length === 0 && <p className={empty}><Words text="No photos shared yet" delay={480} /></p>}
        <div className="grid grid-cols-3 gap-1">
          {images.map((a) => (
            <a key={a.key} href={fileUrl(a.url)} target="_blank" rel="noreferrer" title={a.fileName}>
              <img src={fileUrl(a.url)} alt={a.fileName} className="w-full aspect-square object-cover rounded-md" />
            </a>
          ))}
        </div>
      </section>

      {rows.map(({ title, list, Icon }, i) => (
        <section key={title} className="tc-card" {...fx(440 + i * 120)}>
          <div className={heading}><span>{title}</span><span>{list.length}</span></div>
          {list.length === 0 && <p className={empty}><Words text="Nothing shared yet" delay={600 + i * 120} /></p>}
          {list.map((a) => (
            <a key={a.key} href={fileUrl(a.url)} target="_blank" rel="noreferrer" className="flex items-center gap-2 py-1 px-1 rounded-md hover:bg-[#fff5f5]">
              <Icon className="w-[13px] h-[13px] shrink-0 text-[var(--tc-primary)]" />
              <span className="truncate text-[length:var(--tc-text-meta)] font-semibold text-[var(--tc-text)]">{a.fileName}</span>
            </a>
          ))}
        </section>
      ))}
      </>}
    </aside>
  );
};
