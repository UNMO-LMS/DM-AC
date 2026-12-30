import React from "react";
import { BellOff, FileText, Star, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { uniquePeople } from "./uniquePeople";

const fileUrl = (url: string) => (url.startsWith("/") ? url : `/${url}`);
const heading = "flex items-center justify-between mb-2 text-[9px] font-medium uppercase text-[#737B87]";
const soon = "h-5 px-[9px] flex items-center gap-1 rounded-[5px] bg-[#F3F5F7] text-[8.5px] text-[#525B68] opacity-60 cursor-not-allowed";

export const ContactPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { activeConversation, conversations, messages, participants, selectConversation } = useChat();
  const contact = activeConversation?.otherParticipants[0];
  if (!activeConversation || !contact) return null;
  const role = participants.find((p) => p.userId === contact.userId)?.role ?? contact.role;

  const files = messages.flatMap((m) => m.attachments.map((a) => ({ ...a, key: `${m.id}-${a.url}` }))).reverse();
  const groups = conversations.filter(
    (c) => c.type === "group" && c.otherParticipants.some((p) => p.userId === contact.userId)
  );

  return (
    <aside
      aria-label="Contact information"
      className="absolute inset-y-0 right-0 z-30 w-full sm:w-[260px] md:shadow-[0_2px_8px_rgba(15,23,42,0.05)] lg:static lg:z-auto lg:shadow-none lg:w-[216px] shrink-0 flex flex-col min-h-0 bg-white border-l border-[#E9EBEF] overflow-y-auto tc-scroll pb-24"
    >
      <div className="relative flex flex-col items-center px-4 pt-5 pb-4 border-b border-[#F0F0F0]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close contact information"
          className="absolute right-2 top-2 p-1 rounded-md text-[#657080] hover:bg-[#F3F4F6]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <ChatAvatar
          name={activeConversation.displayName}
          src={contact.profileImage}
          avatarPresetId={contact.avatarPresetId}
          className="[&>:first-child]:!w-16 [&>:first-child]:!h-16"
        />
        <div className="mt-2 text-[13px] font-bold text-[#202633] text-center">{activeConversation.displayName}</div>
        {role && <div className="text-[10px] capitalize text-[#737B87]">{role}</div>}
        <div className="mt-2.5 flex gap-1.5">
          <button type="button" disabled title="Mute is not available yet" className={soon}>
            <BellOff className="w-2.5 h-2.5" /> Mute
          </button>
          <button type="button" disabled title="Starred messages are not available yet" className={soon}>
            <Star className="w-2.5 h-2.5" /> Starred
          </button>
        </div>
      </div>

      <section className="px-4 pt-3">
        <div className={heading}>
          <span>Shared Files</span>
          <span className="font-semibold">{files.length}</span>
        </div>
        {files.length === 0 && <p className="m-0 text-[9.5px] text-[#9CA3AF]">No files shared yet</p>}
        <div className="flex flex-col gap-[5px]">
          {files.map((f) => (
            <a
              key={f.key}
              href={fileUrl(f.url)}
              target="_blank"
              rel="noreferrer"
              className="min-h-[35px] flex items-center gap-2 px-2 py-1.5 rounded-[7px] bg-[#F3F5F7] hover:bg-[#ECEEF1]"
            >
              <FileText className="w-[13px] h-[13px] shrink-0 text-[#A8101B]" />
              <span className="min-w-0">
                <span className="block truncate text-[8.5px] font-semibold text-[#343A46]">{f.fileName}</span>
                {f.size ? (
                  <span className="block text-[8px] text-[#737B87]">{(f.size / 1024).toFixed(0)} KB</span>
                ) : null}
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="px-4 pt-4">
        <div className={heading}>
          <span>Groups in Common</span>
          <span className="font-semibold">{groups.length}</span>
        </div>
        {groups.length === 0 && <p className="m-0 text-[9.5px] text-[#9CA3AF]">No groups in common</p>}
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => selectConversation(g.id)}
            className="w-full flex items-center gap-2 py-1 px-1 -mx-1 rounded-md text-left hover:bg-[#F5F6F8]"
          >
            <ConversationAvatar conversation={g} />
            <span className="min-w-0">
              <span className="block truncate text-[9.5px] font-semibold text-[#303640]">{g.displayName}</span>
              <span className="block text-[8px] text-[#737B87]">
                {uniquePeople(g.otherParticipants).length + 1} members
              </span>
            </span>
          </button>
        ))}
      </section>
    </aside>
  );
};
