import React, { useMemo, useState } from "react";
import { Search, Plus, MessageCircle, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";
import { sortConversationsRecent } from "../../lib/chatUtils";

export const ConversationSidebar: React.FC = () => {
  const { conversations, activeConversationId, selectConversation, setNewGroupOpen, setNewChatOpen } =
    useChat();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "unread" | "direct" | "group">("all");
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  // Single WhatsApp-style list: whatever got the newest message floats to the top,
  // whether it's a direct chat or a group.
  const filtered = useMemo(() => {
    let list = conversations;

    if (activeTab === "unread") {
      list = list.filter((c) => c.unreadCount > 0);
    } else if (activeTab === "direct") {
      list = list.filter((c) => c.type === "direct");
    } else if (activeTab === "group") {
      list = list.filter((c) => c.type === "group");
    }

    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (c) =>
          c.displayName.toLowerCase().includes(q) ||
          (c.lastMessage?.body || "").toLowerCase().includes(q)
      );
    }

    return sortConversationsRecent(list);
  }, [conversations, search, activeTab]);

  const sectionLabel =
    activeTab === "all"
      ? "Recent conversations"
      : activeTab === "unread"
        ? "Unread"
        : activeTab === "direct"
          ? "Direct"
          : "Groups";

  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-white">
      <div className="p-4 border-b border-[#EEEEEF] space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversation…"
            className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-sm outline-none placeholder:text-[#6B7280]"
          />
        </div>

        <div className="flex items-center justify-between gap-1 bg-[#F7F7F8] p-1 rounded-xl">
          {(["all", "unread", "direct", "group"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg capitalize transition-all duration-150 ${
                activeTab === tab
                  ? "bg-white text-[#A00000] shadow-sm"
                  : "text-[#6B7280] hover:text-[#1A1A1A]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2 px-2 mr-0.5 custom-scrollbar">
        <div className="px-3 pt-2 pb-1 flex items-center justify-between text-xs font-semibold text-[#6B7280] uppercase tracking-wide">
          <span>{sectionLabel}</span>
          <div className="relative shrink-0 normal-case tracking-normal">
            <button
              type="button"
              onClick={() => setPlusMenuOpen((prev) => !prev)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#00a884] hover:bg-[#00a884]/10 hover:text-[#008069] font-bold transition-colors"
              title="New conversation"
              aria-label="New conversation"
              aria-expanded={plusMenuOpen}
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>
            {plusMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-[60] cursor-default"
                  onClick={() => setPlusMenuOpen(false)}
                />
                <div className="absolute right-0 top-8 z-[61] w-36 bg-white rounded-xl shadow-lg border border-gray-100 py-1 animate-in fade-in zoom-in-95 font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setNewChatOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-emerald-50 hover:text-[#00a884] flex items-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#00a884]" />
                    New chat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setNewGroupOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-emerald-50 hover:text-[#00a884] flex items-center gap-2 transition-colors border-t border-gray-50"
                  >
                    <Users className="w-4 h-4 text-[#00a884]" />
                    New group
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[#9CA3AF]">
            {activeTab === "unread"
              ? "No unread conversations"
              : activeTab === "direct"
                ? "No direct chats"
                : activeTab === "group"
                  ? "No group chats"
                  : "No conversations yet"}
          </div>
        ) : (
          filtered.map((c) => (
            <ConversationListItem
              key={c.id}
              conversation={c}
              active={c.id === activeConversationId}
              onClick={() => selectConversation(c.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};
