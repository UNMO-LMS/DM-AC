import React, { useMemo, useState } from "react";
import { Plus, Search, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";
import type { ConversationFilter } from "../../types/chat.types";
import { sortConversationsRecent } from "../../lib/chatUtils";

interface Props {
  compact?: boolean;
  onNewChat?: () => void;
  onSelectConversation?: (id: string) => void;
}

const FILTERS: { id: ConversationFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
];

export const ConversationList: React.FC<Props> = ({ compact, onNewChat, onSelectConversation }) => {
  const { conversations, activeConversationId, selectConversation, filter, setFilter, setNewGroupOpen } =
    useChat();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = q
      ? conversations.filter(
          (c) =>
            c.displayName.toLowerCase().includes(q) ||
            (c.lastMessage?.body || "").toLowerCase().includes(q)
        )
      : conversations;
    return sortConversationsRecent(list);
  }, [conversations, search]);

  return (
    <div className="flex flex-col h-full bg-white border-r border-[#EEEEEF]">
      <div className="p-4 border-b border-[#EEEEEF] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Recent conversations</h2>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setNewGroupOpen(true)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B7280] hover:bg-[#F7F7F8]"
              title="New group"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[#A00000] text-white hover:bg-[#8A0000]"
              title="New chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations…"
            className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-[length:var(--tc-text-title)] outline-none placeholder:text-[#6B7280]"
          />
        </div>
        {!compact && (
          <div className="flex gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1 rounded-full text-[length:var(--tc-text-body)] font-semibold transition-colors ${
                  filter === f.id
                    ? "bg-[#A00000] text-white"
                    : "bg-[#F7F7F8] text-[#6B7280] hover:bg-[#FCEAEA]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-2 px-2">
        {filtered.length === 0 ? (
          <div className="text-center py-12 px-4 text-[length:var(--tc-text-title)] text-[#6B7280]">
            <p className="font-medium mb-1">No conversations</p>
            <p className="text-[length:var(--tc-text-body)]">Start a conversation to see it here.</p>
          </div>
        ) : (
          filtered.map((c) => (
            <ConversationListItem
              key={c.id}
              conversation={c}
              active={c.id === activeConversationId}
              onClick={() => (onSelectConversation ? onSelectConversation(c.id) : selectConversation(c.id))}
            />
          ))
        )}
      </div>
    </div>
  );
};
